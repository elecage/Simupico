// The simulated board's firmware: starts MicroPython like ports/rp2/main.c.

#include <stdio.h>
#include <math.h>
#include "py/compile.h"
#include "py/cstack.h"
#include "py/gc.h"
#include "py/mperrno.h"
#include "py/mphal.h"
#include "py/ringbuf.h"
#include "py/runtime.h"
#include "py/stream.h"
#include "extmod/misc.h"
#include "extmod/modbluetooth.h"
#include "extmod/modmachine.h"
#include "extmod/modnetwork.h"
#include "extmod/vfs.h"
#include "shared/readline/readline.h"
#include "shared/runtime/interrupt_char.h"
#include "shared/runtime/pyexec.h"
#include "shared/timeutils/timeutils.h"
#include "modmachine.h"
#include "modrp2.h"
#include "py/mpthread.h"
#include "simhost.h"
#include "wifi.h"

// What is left for Python on a Pico 2 W with the wireless firmware loaded.
static char heap[440 * 1024] __attribute__((aligned(16)));
#define STACK_LIMIT (40 * 1024)

extern bool sim_flash_slow;
void sim_time_zero(void);

int sim_reset_cause = SIM_RESET_PWRON;
static uint32_t random_state = 0x2350;

/* Console ------------------------------------------------------------------ */

static uint8_t stdin_buf[4097];
ringbuf_t stdin_ringbuf = {stdin_buf, sizeof(stdin_buf), 0, 0};
static uint64_t ntp_offset_ns;

void EMSCRIPTEN_KEEPALIVE sim_stdin(int c) {
    if (c == mp_interrupt_char) {
        mp_sched_keyboard_interrupt();
        sim_ops_due = 0;
        return;
    }
    ringbuf_put(&stdin_ringbuf, c);
}

int mp_hal_stdin_rx_chr(void) {
    for (;;) {
        int c = ringbuf_get(&stdin_ringbuf);
        if (c >= 0) {
            return c;
        }
        c = mp_os_dupterm_rx_chr();
        if (c >= 0) {
            return c;
        }
        mp_event_wait_indefinite();
    }
}

uintptr_t mp_hal_stdio_poll(uintptr_t poll_flags) {
    uintptr_t ret = 0;
    if ((poll_flags & MP_STREAM_POLL_RD) && ringbuf_avail(&stdin_ringbuf)) {
        ret |= MP_STREAM_POLL_RD;
    }
    if (poll_flags & MP_STREAM_POLL_WR) {
        ret |= MP_STREAM_POLL_WR;
    }
    ret |= mp_os_dupterm_poll(poll_flags);
    return ret;
}

mp_uint_t mp_hal_stdout_tx_strn(const char *str, size_t len) {
    js_stdout(str, len);
    // USB serial: a 64-byte packet is handed over in about 20 us.
    sim_spend_ns(2000 + 300 * (uint64_t)len);
    mp_os_dupterm_tx_strn(str, len);
    return len;
}

/* Time --------------------------------------------------------------------- */

void mp_hal_delay_us(mp_uint_t us) {
    sim_spend_ns((uint64_t)us * 1000);
}

void mp_hal_delay_ms(mp_uint_t ms) {
    uint64_t end = sim_time_ns() + (uint64_t)ms * 1000000;
    do {
        mp_handle_pending(MP_HANDLE_PENDING_CALLBACKS_AND_EXCEPTIONS);
        if (sim_time_ns() >= end) {
            break;
        }
        sim_wait_until_ns(end);
    } while (sim_time_ns() < end);
    mp_handle_pending(MP_HANDLE_PENDING_CALLBACKS_AND_EXCEPTIONS);
}

void mp_hal_time_ns_set_from_rtc(void) {
    struct timespec ts;
    aon_timer_get_time(&ts);
    ntp_offset_ns = (uint64_t)ts.tv_sec * 1000000000ull - sim_time_ns();
}

uint64_t mp_hal_time_ns(void) {
    return ntp_offset_ns + sim_time_ns();
}

uint32_t sim_random(void) {
    random_state ^= random_state << 13;
    random_state ^= random_state >> 17;
    random_state ^= random_state << 5;
    return random_state;
}

void mp_hal_get_random(size_t n, uint8_t *buf) {
    while (n--) {
        *buf++ = sim_random() >> 11;
    }
}

/* Garbage collection ------------------------------------------------------- */

// The build runs Binaryen's spill-pointers pass, so every pointer that lives
// across a call is on the C stack in linear memory, where it can be scanned.
void *sim_stack_top;
void *sim_core_stack_top(void);

void gc_collect(void) {
    void *here = __builtin_frame_address(0);
    gc_collect_start();
    gc_collect_root((void **)here, ((uintptr_t)sim_core_stack_top() - (uintptr_t)here) / sizeof(void *));
    mp_thread_gc_others();
    gc_collect_end();
}

/* Boot --------------------------------------------------------------------- */

EM_JS(int, js_boot_file, (int i, char *path, int path_max, uint32_t *size), {
    const f = Module.host.files[i];
    if (!f) {
        return 0;
    }
    stringToUTF8(f.path, path, path_max);
    HEAPU32[size >> 2] = f.data.length;
    const p = _malloc(f.data.length || 1);
    HEAPU8.set(f.data, p);
    return p;
});

static void write_boot_files(void) {
    char path[MICROPY_ALLOC_PATH_MAX];
    uint32_t size;
    for (int i = 0;; ++i) {
        uint8_t *data = (uint8_t *)js_boot_file(i, path, sizeof(path), &size);
        if (!data) {
            break;
        }
        nlr_buf_t nlr;
        if (nlr_push(&nlr) == 0) {
            for (char *p = strchr(path + 1, '/'); p; p = strchr(p + 1, '/')) {
                *p = 0;
                if (mp_import_stat(path) != MP_IMPORT_STAT_DIR) {
                    mp_vfs_mkdir(mp_obj_new_str_from_cstr(path));
                }
                *p = '/';
            }
            mp_obj_t args[2] = {mp_obj_new_str_from_cstr(path), MP_OBJ_NEW_QSTR(MP_QSTR_wb)};
            mp_obj_t f = mp_vfs_open(2, args, (mp_map_t *)&mp_const_empty_map);
            int err;
            mp_stream_rw(f, data, size, &err, MP_STREAM_RW_WRITE);
            mp_stream_close(f);
            nlr_pop();
        } else {
            mp_obj_print_exception(&mp_plat_print, MP_OBJ_FROM_PTR(nlr.ret_val));
        }
        free(data);
    }
}

// `program`, if not empty, runs once after boot.py in place of main.py and
// then gives way to the prompt, as when an editor runs a file on the board.
void EMSCRIPTEN_KEEPALIVE sim_main(int cause, uint32_t seed, const char *program, double clock) {
    int here;
    sim_stack_top = (void *)(((uintptr_t)&here + 63) & ~15);
    sim_reset_cause = cause;
    random_state = seed ? seed : 1;
    sim_reset_hw();

    // `clock` (Unix time) is what an editor on the PC set the board to; 0 when nobody did.
    struct timespec ts = {.tv_sec = clock > 0 ? (time_t)clock : timeutils_seconds_since_epoch(2021, 1, 1, 0, 0, 0)};
    aon_timer_start(&ts);
    mp_hal_time_ns_set_from_rtc();
    sim_wifi_init();

    for (;;) {
        mp_thread_init();
        mp_cstack_init_with_sp_here(STACK_LIMIT);
        gc_init(heap, heap + sizeof(heap));
        mp_init();
        mp_obj_list_append(mp_sys_path, MP_OBJ_NEW_QSTR(MP_QSTR__slash_lib));
        readline_init0();
        machine_pin_init();
        rp2_pio_init();
        rp2_dma_init();
        mod_network_init();

        // Formatting the simulated flash and copying the project in is not part
        // of the board's life, so it takes no time.
        pyexec_frozen_module("_boot.py", false);
        if (!sim_flash_slow) {
            write_boot_files();
            sim_flash_slow = true;
            sim_time_zero();
        }

        int ret = pyexec_file_if_exists("boot.py");
        if (*program) {
            if (!(ret & PYEXEC_FORCED_EXIT)) {
                pyexec_file_if_exists(program);
            }
            program = "";
            ret = 0;
        }
        if (!(ret & PYEXEC_FORCED_EXIT)) {
            if (pyexec_mode_kind == PYEXEC_MODE_FRIENDLY_REPL && ret != 0) {
                ret = pyexec_file_if_exists("main.py");
            }
            while (!(ret & PYEXEC_FORCED_EXIT)) {
                int done = pyexec_mode_kind == PYEXEC_MODE_RAW_REPL ? pyexec_raw_repl() : pyexec_friendly_repl();
                if (done != 0) {
                    break;
                }
            }
        }

        mp_printf(MP_PYTHON_PRINTER, "MPY: soft reboot\n");
        mp_bluetooth_deinit();
        mod_network_deinit();
        rp2_dma_deinit();
        rp2_pio_deinit();
        machine_pwm_deinit_all();
        machine_pin_deinit();
        machine_uart_deinit_all();
        mp_thread_deinit();
        gc_sweep_all();
        mp_deinit();
        // A soft reset leaves the pins as they are, as on the board.
    }
}

void nlr_jump_fail(void *val) {
    printf("FATAL: uncaught exception %p\n", val);
    abort();
}

const char rp2_help_text[] =
    "Welcome to MicroPython!\n"
    "\n"
    "For online help please visit https://micropython.org/help/.\n"
    "\n"
    "Control commands:\n"
    "  CTRL-A        -- on a blank line, enter raw REPL mode\n"
    "  CTRL-B        -- on a blank line, enter normal REPL mode\n"
    "  CTRL-C        -- interrupt a running program\n"
    "  CTRL-D        -- on a blank line, do a soft reset of the board\n"
    "  CTRL-E        -- on a blank line, enter paste mode\n"
    "\n"
    "For further help on a specific object, type help(obj)\n"
    "For a list of available modules, type help('modules')\n";
