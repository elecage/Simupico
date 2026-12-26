// Small replacements for the files of the rp2 port that drive hardware the
// simulator models as a whole: flash, WS2812 bit streams, pulses, software SPI.

#include "py/mperrno.h"
#include "py/mphal.h"
#include "py/runtime.h"
#include "drivers/bus/spi.h"
#include "drivers/dht/dht.h"
#include "extmod/modmachine.h"
#include "extmod/vfs.h"
#include "machine_pin.h"
#include "modrp2.h"
#include "sim_hw.h"
#include "simhost.h"

/* The LED behind the wireless chip ------------------------------------------ */

void machine_pin_ext_init(void) {
}

void machine_pin_ext_set(machine_pin_obj_t *self, bool value) {
    if (value != self->last_output_value || !self->is_output) {
        uint32_t bit = 1u << self->id;
        sim_pins.led = value ? sim_pins.led | bit : sim_pins.led & ~bit;
        // One command over the chip's serial bus.
        sim_spend_ns(12000);
        sim_pins_changed();
    }
    self->last_output_value = value;
}

bool machine_pin_ext_get(machine_pin_obj_t *self) {
    return sim_pins.led >> self->id & 1;
}

void machine_pin_ext_config(machine_pin_obj_t *self, int mode, int value) {
    if (mode == MACHINE_PIN_MODE_IN) {
        self->is_output = false;
    } else if (mode == MACHINE_PIN_MODE_OUT) {
        if (!self->is_output) {
            if (value == -1) {
                value = self->last_output_value;
            }
            self->last_output_value = !self->last_output_value;
            machine_pin_ext_set(self, value);
            self->is_output = true;
        }
    } else {
        mp_raise_ValueError(MP_ERROR_TEXT("only Pin.OUT and Pin.IN are supported for this pin"));
    }
    if (value != -1) {
        if (self->is_output) {
            machine_pin_ext_set(self, value);
        } else {
            self->last_output_value = value;
        }
    }
}

/* Pulses ------------------------------------------------------------------- */

// Same result as extmod/machine_pulse.c, but sleeping until the pin changes
// instead of polling it.
mp_uint_t machine_time_pulse_us(mp_hal_pin_obj_t pin, int level, mp_uint_t timeout_us) {
    mp_uint_t start = mp_hal_ticks_us();
    for (int left = 2;;) {
        mp_uint_t t = (mp_uint_t)sim_time_us();
        if (mp_hal_pin_read(pin) == level) {
            level = 1 - level;
            if (--left == 0) {
                return t - start;
            }
            start = t;
            continue;
        }
        mp_uint_t dt = t - start;
        if (dt >= timeout_us) {
            return -left;
        }
        sim_wake_pins = 1u << pin;
        sim_wait_until_ns(sim_time_ns() + (uint64_t)(timeout_us - dt) * 1000 + 999);
        sim_wake_pins = 0;
    }
}

static mp_obj_t time_pulse_us(size_t n_args, const mp_obj_t *args) {
    mp_uint_t timeout_us = n_args > 2 ? mp_obj_get_int(args[2]) : 1000000;
    return mp_obj_new_int(machine_time_pulse_us(mp_hal_get_pin_obj(args[0]), mp_obj_is_true(args[1]), timeout_us));
}
MP_DEFINE_CONST_FUN_OBJ_VAR_BETWEEN(machine_time_pulse_us_obj, 2, 3, time_pulse_us);

/* WS2812 -------------------------------------------------------------------- */

void machine_bitstream_high_low(mp_hal_pin_obj_t pin, uint32_t *timing_ns, const uint8_t *buf, size_t len) {
    mp_hal_pin_output(pin);
    sim_sync();
    js_bitstream((double)sim_time_ns(), pin, timing_ns, buf, len);
    uint64_t ns = 0;
    for (size_t i = 0; i < len * 8; ++i) {
        int one = buf[i / 8] >> (7 - i % 8) & 1;
        ns += timing_ns[one * 2] + timing_ns[one * 2 + 1];
    }
    // Interrupts are off while the bits go out.
    uint32_t state = sim_irq_disable();
    sim_spend_ns(ns);
    sim_irq_restore(state);
}

/* Software SPI -------------------------------------------------------------- */

int mp_soft_spi_ioctl(void *self_in, uint32_t cmd) {
    mp_soft_spi_obj_t *self = self_in;
    if (cmd == MP_SPI_IOCTL_INIT) {
        mp_hal_pin_write(self->sck, self->polarity);
        mp_hal_pin_output(self->sck);
        mp_hal_pin_output(self->mosi);
        mp_hal_pin_input(self->miso);
    }
    return 0;
}

void mp_soft_spi_transfer(void *self_in, size_t len, const uint8_t *src, uint8_t *dest) {
    mp_soft_spi_obj_t *self = self_in;
    uint32_t hz = self->delay_half ? 500000 / self->delay_half : 500000;
    sim_spi_transfer(-1, self->sck, self->mosi, self->miso, hz, self->polarity << 1 | self->phase, src, dest, len);
}

const mp_spi_proto_t mp_soft_spi_proto = {
    .ioctl = mp_soft_spi_ioctl,
    .transfer = mp_soft_spi_transfer,
};

/* rp2.Flash ----------------------------------------------------------------- */

// The whole 4 MB chip; the file system takes the end of it.
uint8_t sim_flash[PICO_FLASH_SIZE_BYTES] __attribute__((aligned(16)));
#define FS_BASE (PICO_FLASH_SIZE_BYTES - MICROPY_HW_FLASH_STORAGE_BYTES)

uint8_t *EMSCRIPTEN_KEEPALIVE sim_flash_fs(void) {
    return sim_flash + FS_BASE;
}

typedef struct _rp2_flash_obj_t {
    mp_obj_base_t base;
    uint32_t flash_base;
    uint32_t flash_size;
} rp2_flash_obj_t;

static rp2_flash_obj_t rp2_flash_obj = {{&rp2_flash_type}, FS_BASE, MICROPY_HW_FLASH_STORAGE_BYTES};

static mp_obj_t rp2_flash_make_new(const mp_obj_type_t *type, size_t n_args, size_t n_kw, const mp_obj_t *all_args) {
    enum { ARG_start, ARG_len };
    static const mp_arg_t allowed_args[] = {
        { MP_QSTR_start, MP_ARG_KW_ONLY | MP_ARG_INT, {.u_int = -1} },
        { MP_QSTR_len,   MP_ARG_KW_ONLY | MP_ARG_INT, {.u_int = -1} },
    };
    mp_arg_val_t args[MP_ARRAY_SIZE(allowed_args)];
    mp_arg_parse_all_kw_array(n_args, n_kw, all_args, MP_ARRAY_SIZE(allowed_args), allowed_args, args);
    if (args[ARG_start].u_int == -1 && args[ARG_len].u_int == -1) {
        return MP_OBJ_FROM_PTR(&rp2_flash_obj);
    }
    rp2_flash_obj_t *self = mp_obj_malloc(rp2_flash_obj_t, &rp2_flash_type);
    mp_int_t start = args[ARG_start].u_int == -1 ? 0 : args[ARG_start].u_int;
    if (!(0 <= start && start < MICROPY_HW_FLASH_STORAGE_BYTES && start % FLASH_SECTOR_SIZE == 0)) {
        mp_raise_ValueError(NULL);
    }
    mp_int_t len = args[ARG_len].u_int == -1 ? MICROPY_HW_FLASH_STORAGE_BYTES - start : args[ARG_len].u_int;
    if (!(0 < len && start + len <= MICROPY_HW_FLASH_STORAGE_BYTES && len % FLASH_SECTOR_SIZE == 0)) {
        mp_raise_ValueError(NULL);
    }
    self->flash_base = FS_BASE + start;
    self->flash_size = len;
    return MP_OBJ_FROM_PTR(self);
}

// Clear while the project is copied in, which is not part of the board's life.
bool sim_flash_slow;

static void flash_erase(uint32_t at, size_t len) {
    memset(sim_flash + at, 0xff, len);
    if (!sim_flash_slow) {
        return;
    }
    sim_spend_ns((uint64_t)(len / FLASH_SECTOR_SIZE) * 45000000);    // 45 ms per sector
}

static void flash_program(uint32_t at, const uint8_t *src, size_t len) {
    // Programming can only clear bits.
    for (size_t i = 0; i < len; ++i) {
        sim_flash[at + i] &= src[i];
    }
    if (!sim_flash_slow) {
        return;
    }
    sim_spend_ns((uint64_t)((len + FLASH_PAGE_SIZE - 1) / FLASH_PAGE_SIZE) * 400000);
}

static mp_obj_t rp2_flash_readblocks(size_t n_args, const mp_obj_t *args) {
    rp2_flash_obj_t *self = MP_OBJ_TO_PTR(args[0]);
    uint32_t offset = mp_obj_get_int(args[1]) * FLASH_SECTOR_SIZE;
    mp_buffer_info_t bufinfo;
    mp_get_buffer_raise(args[2], &bufinfo, MP_BUFFER_WRITE);
    if (n_args == 4) {
        offset += mp_obj_get_int(args[3]);
    }
    memcpy(bufinfo.buf, sim_flash + self->flash_base + offset, bufinfo.len);
    return mp_const_none;
}
static MP_DEFINE_CONST_FUN_OBJ_VAR_BETWEEN(rp2_flash_readblocks_obj, 3, 4, rp2_flash_readblocks);

static mp_obj_t rp2_flash_writeblocks(size_t n_args, const mp_obj_t *args) {
    rp2_flash_obj_t *self = MP_OBJ_TO_PTR(args[0]);
    uint32_t offset = mp_obj_get_int(args[1]) * FLASH_SECTOR_SIZE;
    mp_buffer_info_t bufinfo;
    mp_get_buffer_raise(args[2], &bufinfo, MP_BUFFER_READ);
    if (n_args == 3) {
        flash_erase(self->flash_base + offset, bufinfo.len);
    } else {
        offset += mp_obj_get_int(args[3]);
    }
    flash_program(self->flash_base + offset, bufinfo.buf, bufinfo.len);
    return mp_const_none;
}
static MP_DEFINE_CONST_FUN_OBJ_VAR_BETWEEN(rp2_flash_writeblocks_obj, 3, 4, rp2_flash_writeblocks);

static mp_obj_t rp2_flash_ioctl(mp_obj_t self_in, mp_obj_t cmd_in, mp_obj_t arg_in) {
    rp2_flash_obj_t *self = MP_OBJ_TO_PTR(self_in);
    switch (mp_obj_get_int(cmd_in)) {
        case MP_BLOCKDEV_IOCTL_INIT:
        case MP_BLOCKDEV_IOCTL_DEINIT:
        case MP_BLOCKDEV_IOCTL_SYNC:
            return MP_OBJ_NEW_SMALL_INT(0);
        case MP_BLOCKDEV_IOCTL_BLOCK_COUNT:
            return MP_OBJ_NEW_SMALL_INT(self->flash_size / FLASH_SECTOR_SIZE);
        case MP_BLOCKDEV_IOCTL_BLOCK_SIZE:
            return MP_OBJ_NEW_SMALL_INT(FLASH_SECTOR_SIZE);
        case MP_BLOCKDEV_IOCTL_BLOCK_ERASE:
            flash_erase(self->flash_base + mp_obj_get_int(arg_in) * FLASH_SECTOR_SIZE, FLASH_SECTOR_SIZE);
            return MP_OBJ_NEW_SMALL_INT(0);
        default:
            return mp_const_none;
    }
}
static MP_DEFINE_CONST_FUN_OBJ_3(rp2_flash_ioctl_obj, rp2_flash_ioctl);

static const mp_rom_map_elem_t rp2_flash_locals_dict_table[] = {
    { MP_ROM_QSTR(MP_QSTR_readblocks), MP_ROM_PTR(&rp2_flash_readblocks_obj) },
    { MP_ROM_QSTR(MP_QSTR_writeblocks), MP_ROM_PTR(&rp2_flash_writeblocks_obj) },
    { MP_ROM_QSTR(MP_QSTR_ioctl), MP_ROM_PTR(&rp2_flash_ioctl_obj) },
};
static MP_DEFINE_CONST_DICT(rp2_flash_locals_dict, rp2_flash_locals_dict_table);

MP_DEFINE_CONST_OBJ_TYPE(
    rp2_flash_type,
    MP_QSTR_Flash,
    MP_TYPE_FLAG_NONE,
    make_new, rp2_flash_make_new,
    locals_dict, &rp2_flash_locals_dict
    );

/* The _rp2 module ------------------------------------------------------------ */

static mp_obj_t rp2_bootsel_button(void) {
    sim_spend_ns(9000);
    return MP_OBJ_NEW_SMALL_INT(sim_pins.in >> 31 & 1);
}
MP_DEFINE_CONST_FUN_OBJ_0(rp2_bootsel_button_obj, rp2_bootsel_button);

MP_DECLARE_CONST_FUN_OBJ_VAR_BETWEEN(mod_network_country_obj);

static const mp_rom_map_elem_t rp2_module_globals_table[] = {
    { MP_ROM_QSTR(MP_QSTR___name__), MP_ROM_QSTR(MP_QSTR_rp2) },
    { MP_ROM_QSTR(MP_QSTR_Flash), MP_ROM_PTR(&rp2_flash_type) },
    { MP_ROM_QSTR(MP_QSTR_PIO), MP_ROM_PTR(&rp2_pio_type) },
    { MP_ROM_QSTR(MP_QSTR_StateMachine), MP_ROM_PTR(&rp2_state_machine_type) },
    { MP_ROM_QSTR(MP_QSTR_DMA), MP_ROM_PTR(&rp2_dma_type) },
    { MP_ROM_QSTR(MP_QSTR_DMATimer), MP_ROM_PTR(&rp2_dma_timer_type) },
    { MP_ROM_QSTR(MP_QSTR_bootsel_button), MP_ROM_PTR(&rp2_bootsel_button_obj) },
    { MP_ROM_QSTR(MP_QSTR_country), MP_ROM_PTR(&mod_network_country_obj) },
};
static MP_DEFINE_CONST_DICT(rp2_module_globals, rp2_module_globals_table);

const mp_obj_module_t mp_module_rp2 = {
    .base = { &mp_type_module },
    .globals = (mp_obj_dict_t *)&rp2_module_globals,
};

MP_REGISTER_MODULE(MP_QSTR__rp2, mp_module_rp2);
