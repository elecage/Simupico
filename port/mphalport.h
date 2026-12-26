#ifndef SIMUPICO_MPHALPORT_H
#define SIMUPICO_MPHALPORT_H

#include "py/mpconfig.h"
#include "py/ringbuf.h"
#include "simsdk.h"

#define MICROPY_BEGIN_ATOMIC_SECTION() save_and_disable_interrupts()
#define MICROPY_END_ATOMIC_SECTION(state) restore_interrupts(state)

// Wait for something to happen, for at most `ms` (or without limit if < 0).
#define MICROPY_INTERNAL_WFE(ms) \
    sim_wait_until_ns((ms) < 0 ? UINT64_MAX : sim_time_ns() + (uint64_t)(ms) * 1000000)

extern int mp_interrupt_char;
extern ringbuf_t stdin_ringbuf;
void mp_hal_set_interrupt_char(int c);
void mp_hal_time_ns_set_from_rtc(void);
void mp_hal_get_random(size_t n, uint8_t *buf);

static inline void mp_hal_wake_main_task_from_isr(void) {
}

static inline void mp_hal_delay_us_fast(mp_uint_t us) {
    sim_spend_ns((uint64_t)us * 1000);
}

#define mp_hal_quiet_timing_enter() MICROPY_BEGIN_ATOMIC_SECTION()
#define mp_hal_quiet_timing_exit(irq_state) MICROPY_END_ATOMIC_SECTION(irq_state)

// Loops in C that watch the clock make progress because reading it takes time.
static inline mp_uint_t mp_hal_ticks_us(void) {
    sim_ops += 1;
    sim_poll();
    return (mp_uint_t)sim_time_us();
}

static inline mp_uint_t mp_hal_ticks_ms(void) {
    sim_ops += 1;
    sim_poll();
    return (mp_uint_t)(sim_time_us() / 1000);
}

static inline mp_uint_t mp_hal_ticks_cpu(void) {
    return mp_hal_ticks_us();
}

static inline mp_uint_t mp_hal_get_cpu_freq(void) {
    return clock_get_hz(clk_sys);
}

// C-level pin HAL, as ports/rp2/mphalport.h

#include "py/obj.h"

#define MP_HAL_PIN_FMT "%u"
#define mp_hal_pin_obj_t uint
#define MP_HAL_PIN_MODE_INPUT (GPIO_IN)
#define MP_HAL_PIN_MODE_OUTPUT (GPIO_OUT)
#define MP_HAL_PIN_PULL_NONE (0)
#define MP_HAL_PIN_PULL_UP (1)
#define MP_HAL_PIN_PULL_DOWN (2)
#define MP_HAL_PIN_TRIGGER_NONE (0)
#define MP_HAL_PIN_TRIGGER_FALL (GPIO_IRQ_EDGE_FALL)
#define MP_HAL_PIN_TRIGGER_RISE (GPIO_IRQ_EDGE_RISE)

extern uint32_t machine_pin_open_drain_mask;
#define GPIO_IS_OPEN_DRAIN(id) (machine_pin_open_drain_mask & (1U << id))
#define GPIO_ENABLE_OPEN_DRAIN(id) (machine_pin_open_drain_mask |= (1U << id))
#define GPIO_DISABLE_OPEN_DRAIN(id) (machine_pin_open_drain_mask &= ~(1U << id))

mp_hal_pin_obj_t mp_hal_get_pin_obj(mp_obj_t pin_in);
void mp_hal_pin_interrupt(mp_hal_pin_obj_t pin, mp_obj_t handler, mp_uint_t trigger, bool hard);

static inline unsigned int mp_hal_pin_name(mp_hal_pin_obj_t pin) {
    return pin;
}

static inline void mp_hal_pin_input(mp_hal_pin_obj_t pin) {
    gpio_set_dir(pin, GPIO_IN);
    GPIO_DISABLE_OPEN_DRAIN(pin);
    gpio_set_function(pin, GPIO_FUNC_SIO);
}

static inline void mp_hal_pin_output(mp_hal_pin_obj_t pin) {
    gpio_set_dir(pin, GPIO_OUT);
    GPIO_DISABLE_OPEN_DRAIN(pin);
    gpio_set_function(pin, GPIO_FUNC_SIO);
}

static inline void mp_hal_pin_open_drain_with_value(mp_hal_pin_obj_t pin, int v) {
    if (v) {
        gpio_set_dir(pin, GPIO_IN);
        gpio_put(pin, 0);
    } else {
        gpio_put(pin, 0);
        gpio_set_dir(pin, GPIO_OUT);
    }
    GPIO_ENABLE_OPEN_DRAIN(pin);
    gpio_set_function(pin, GPIO_FUNC_SIO);
}

static inline void mp_hal_pin_open_drain(mp_hal_pin_obj_t pin) {
    mp_hal_pin_open_drain_with_value(pin, 1);
}

static inline int mp_hal_pin_read(mp_hal_pin_obj_t pin) {
    return gpio_get(pin);
}

static inline void mp_hal_pin_write(mp_hal_pin_obj_t pin, int v) {
    gpio_put(pin, v);
}

static inline void mp_hal_pin_od_low(mp_hal_pin_obj_t pin) {
    gpio_set_dir(pin, GPIO_OUT);
}

static inline void mp_hal_pin_od_high(mp_hal_pin_obj_t pin) {
    gpio_set_dir(pin, GPIO_IN);
}

static inline void mp_hal_pin_low(mp_hal_pin_obj_t pin) {
    gpio_put(pin, 0);
}

static inline void mp_hal_pin_high(mp_hal_pin_obj_t pin) {
    gpio_put(pin, 1);
}

#endif
