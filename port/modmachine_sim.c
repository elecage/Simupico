// machine module: the parts of ports/rp2/modmachine.c that touch clocks and
// power, written for the simulator. Included by extmod/modmachine.c.

#include <math.h>
#include "py/mphal.h"
#include "py/mperrno.h"
#include "modmachine.h"
#include "machine_pin.h"
#include "simhost.h"

#define MICROPY_PY_MACHINE_EXTRA_GLOBALS \
    { MP_ROM_QSTR(MP_QSTR_Pin),                 MP_ROM_PTR(&machine_pin_type) }, \
    { MP_ROM_QSTR(MP_QSTR_RTC),                 MP_ROM_PTR(&machine_rtc_type) }, \
    { MP_ROM_QSTR(MP_QSTR_Timer),               MP_ROM_PTR(&machine_timer_type) }, \
    \
    { MP_ROM_QSTR(MP_QSTR_PWRON_RESET),         MP_ROM_INT(SIM_RESET_PWRON) }, \
    { MP_ROM_QSTR(MP_QSTR_WDT_RESET),           MP_ROM_INT(SIM_RESET_WDT) }, \

extern int sim_reset_cause;

static mp_obj_t mp_machine_unique_id(void) {
    static const uint8_t id[8] = {0x51, 0x4d, 0x55, 0x50, 0x49, 0x43, 0x4f, 0x32};
    return mp_obj_new_bytes(id, sizeof(id));
}

MP_NORETURN static void mp_machine_reset(void) {
    // machine.reset() goes through the watchdog on this chip.
    js_reboot(SIM_RESET_WDT, 0);
}

static mp_int_t mp_machine_reset_cause(void) {
    return sim_reset_cause;
}

MP_NORETURN void mp_machine_bootloader(size_t n_args, const mp_obj_t *args) {
    (void)n_args;
    (void)args;
    js_reboot(0, 0);
}

static mp_obj_t mp_machine_get_freq(void) {
    return MP_OBJ_NEW_SMALL_INT(mp_hal_get_cpu_freq());
}

static void mp_machine_set_freq(size_t n_args, const mp_obj_t *args) {
    mp_int_t freq = mp_obj_get_int(args[0]);
    if (!set_sys_clock_khz(freq / 1000, false)) {
        mp_raise_ValueError(MP_ERROR_TEXT("cannot change frequency"));
    }
    if (n_args > 1) {
        mp_int_t freq_peri = mp_obj_get_int(args[1]);
        if (freq_peri != (USB_CLK_KHZ * KHZ) && freq_peri != freq) {
            mp_raise_ValueError(MP_ERROR_TEXT("peripheral freq must be 48_000_000 or the same as the MCU freq"));
        }
    }
}

static void mp_machine_idle(void) {
    MICROPY_INTERNAL_WFE(1);
}

static void mp_machine_lightsleep(size_t n_args, const mp_obj_t *args) {
    if (n_args == 0) {
        MICROPY_INTERNAL_WFE(-1);
        return;
    }
    mp_int_t ms = mp_obj_get_int(args[0]);
    if (ms >= (1ULL << 32) / 1000) {
        mp_raise_ValueError(MP_ERROR_TEXT("sleep too long"));
    }
    sim_wait_until_ns(sim_time_ns() + 1);
    uint64_t end = sim_time_ns() + (uint64_t)(ms < 0 ? 0 : ms) * 1000000;
    while (sim_time_ns() < end) {
        sim_wait_until_ns(end);
    }
}

MP_NORETURN static void mp_machine_deepsleep(size_t n_args, const mp_obj_t *args) {
    // The rp2 port wakes from deep sleep through a reset.
    js_reboot(SIM_RESET_PWRON, n_args ? mp_obj_get_float_to_d(args[0]) : INFINITY);
}
