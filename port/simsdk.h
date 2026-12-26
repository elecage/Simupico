// The virtual pico-sdk.
//
// MicroPython's own rp2 sources (Pin, PWM, ADC, I2C, SPI, UART, Timer, RTC, WDT)
// are compiled unchanged against this header, so constants, error messages and
// repr()s are those of the real board. Only what lies below them is simulated:
// each function here updates the pin state and tells the board model about it.
//
// Every "hardware/*.h" and "pico/*.h" the sources include is a stub that
// includes this file (see gen_sdk.py).
#ifndef SIMUPICO_SIMSDK_H
#define SIMUPICO_SIMSDK_H

#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>
#include <stdlib.h>
#include <string.h>
#include <time.h>
#include "sim.h"

typedef unsigned int uint;

#define PICO_RP2350 1
#define PICO_RP2040 0
#define PICO_ARM 1
#define PICO_RISCV 0
#define NUM_BANK0_GPIOS 30
#define PICO_FLASH_SIZE_BYTES (4 * 1024 * 1024)
#define FLASH_SECTOR_SIZE 4096
#define FLASH_PAGE_SIZE 256
#define KHZ 1000
#define USB_CLK_KHZ 48000
#define PICO_ERROR_TIMEOUT (-1)
#define PICO_ERROR_GENERIC (-2)

// Defaults of the pico2_w board header.
#define PICO_DEFAULT_I2C 0
#define PICO_DEFAULT_I2C_SDA_PIN 4
#define PICO_DEFAULT_I2C_SCL_PIN 5
#define PICO_DEFAULT_SPI 0
#define PICO_DEFAULT_SPI_SCK_PIN 18
#define PICO_DEFAULT_SPI_TX_PIN 19
#define PICO_DEFAULT_SPI_RX_PIN 16

#define __time_critical_func(x) x
#define __not_in_flash_func(x) x
#define __no_inline_not_in_flash_func(x) x
#define __unused __attribute__((unused))
#define __dsb() ((void)0)

static inline void hw_set_bits(volatile uint32_t *r, uint32_t m) {
    *r |= m;
}
static inline void hw_clear_bits(volatile uint32_t *r, uint32_t m) {
    *r &= ~m;
}
static inline void hw_write_masked(volatile uint32_t *r, uint32_t v, uint32_t m) {
    *r = (*r & ~m) | (v & m);
}

// Interrupts --------------------------------------------------------------
typedef void (*irq_handler_t)(void);
enum { IO_IRQ_BANK0, UART0_IRQ, UART1_IRQ, SIM_NUM_IRQS };
#define PICO_SHARED_IRQ_HANDLER_DEFAULT_ORDER_PRIORITY 0x80
void irq_add_shared_handler(uint num, irq_handler_t handler, uint8_t priority);
void irq_set_exclusive_handler(uint num, irq_handler_t handler);
void irq_remove_handler(uint num, irq_handler_t handler);
void irq_set_enabled(uint num, bool enabled);
#define save_and_disable_interrupts() sim_irq_disable()
#define restore_interrupts(s) sim_irq_restore(s)

typedef struct { int unused; } mutex_t;
#define auto_init_mutex(m)
static inline bool mutex_enter_timeout_ms(mutex_t *m, uint32_t ms) {
    (void)m;
    (void)ms;
    return true;
}
static inline void mutex_exit(mutex_t *m) {
    (void)m;
}

// GPIO --------------------------------------------------------------------
enum { GPIO_IN = 0, GPIO_OUT = 1 };
enum gpio_function {
    GPIO_FUNC_HSTX = 0, GPIO_FUNC_SPI = 1, GPIO_FUNC_UART = 2, GPIO_FUNC_I2C = 3,
    GPIO_FUNC_PWM = 4, GPIO_FUNC_SIO = 5, GPIO_FUNC_PIO0 = 6, GPIO_FUNC_PIO1 = 7,
    GPIO_FUNC_PIO2 = 8, GPIO_FUNC_GPCK = 9, GPIO_FUNC_XIP_CS1 = 9,
    GPIO_FUNC_CORESIGHT_TRACE = 9, GPIO_FUNC_USB = 10, GPIO_FUNC_UART_AUX = 11,
    GPIO_FUNC_NULL = 0x1f,
};
#define NUM_PIOS 3
enum {
    GPIO_IRQ_LEVEL_LOW = 1, GPIO_IRQ_LEVEL_HIGH = 2,
    GPIO_IRQ_EDGE_FALL = 4, GPIO_IRQ_EDGE_RISE = 8,
};
enum { GPIO_OVERRIDE_NORMAL, GPIO_OVERRIDE_INVERT, GPIO_OVERRIDE_LOW, GPIO_OVERRIDE_HIGH };

typedef struct { uint32_t intr[4]; } sim_iobank0_t;
extern sim_iobank0_t sim_iobank0;
#define iobank0_hw (&sim_iobank0)

void gpio_set_function(uint pin, uint fn);
uint gpio_get_function(uint pin);
void gpio_set_dir(uint pin, bool out);
bool gpio_is_dir_out(uint pin);
void gpio_put(uint pin, bool value);
bool gpio_get(uint pin);
void gpio_set_mask64(uint64_t mask);
void gpio_clr_mask64(uint64_t mask);
void gpio_xor_mask64(uint64_t mask);
void gpio_set_pulls(uint pin, bool up, bool down);
bool gpio_is_pulled_up(uint pin);
bool gpio_is_pulled_down(uint pin);
void gpio_set_irq_enabled(uint pin, uint32_t events, bool enabled);
void gpio_acknowledge_irq(uint pin, uint32_t events);
void gpio_set_inover(uint pin, uint value);
void gpio_set_outover(uint pin, uint value);

// Clocks ------------------------------------------------------------------
enum clock_index { clk_ref, clk_sys, clk_peri, clk_usb, clk_adc };
uint32_t clock_get_hz(enum clock_index clk);
bool set_sys_clock_khz(uint32_t khz, bool required);

// Time --------------------------------------------------------------------
// Reading the clock takes time, so that loops watching it make progress.
static inline uint64_t time_us_64(void) {
    ++sim_ops;
    sim_poll();
    return sim_time_us();
}
static inline uint32_t time_us_32(void) {
    return (uint32_t)time_us_64();
}
struct alarm_pool;
typedef int32_t alarm_id_t;
typedef int64_t (*alarm_callback_t)(alarm_id_t id, void *user_data);
struct alarm_pool *alarm_pool_get_default(void);
alarm_id_t alarm_pool_add_alarm_in_us(struct alarm_pool *pool, uint64_t us, alarm_callback_t cb, void *user, bool fire_if_past);
bool alarm_pool_cancel_alarm(struct alarm_pool *pool, alarm_id_t id);

bool aon_timer_is_running(void);
bool aon_timer_start(const struct timespec *ts);
bool aon_timer_get_time(struct timespec *ts);
bool aon_timer_set_time(const struct timespec *ts);

// Watchdog, unique id ------------------------------------------------------
typedef struct { uint32_t scratch[8]; } sim_scratch_t;
extern sim_scratch_t sim_watchdog, sim_powman;
#define watchdog_hw (&sim_watchdog)
#define powman_hw (&sim_powman)
void watchdog_enable(uint32_t ms, bool pause_on_debug);
void watchdog_update(void);

// ADC ---------------------------------------------------------------------
#define ADC_BASE_PIN 26
#define NUM_ADC_CHANNELS 5
#define ADC_TEMPERATURE_CHANNEL_NUM 4
#define ADC_CS_EN_BITS 1u
typedef struct { uint32_t cs; } sim_adc_t;
extern sim_adc_t sim_adc;
#define adc_hw (&sim_adc)
void adc_init(void);
void adc_gpio_init(uint pin);
void adc_set_temp_sensor_enabled(bool on);
void adc_select_input(uint channel);
uint16_t adc_read(void);

// PWM ---------------------------------------------------------------------
#define NUM_PWM_SLICES 12
enum { PWM_CHAN_A, PWM_CHAN_B };
#define PWM_CH0_CC_A_LSB 0
#define PWM_CH0_CC_B_LSB 16
typedef struct { uint32_t csr, div, ctr, cc, top; } sim_pwm_slice_t;
typedef struct { sim_pwm_slice_t slice[NUM_PWM_SLICES]; } sim_pwm_t;
extern sim_pwm_t sim_pwm;
#define pwm_hw (&sim_pwm)
static inline uint pwm_gpio_to_slice_num(uint pin) {
    return pin < 32 ? (pin >> 1) & 7 : 8 + ((pin >> 1) & 3);
}
static inline uint pwm_gpio_to_channel(uint pin) {
    return pin & 1;
}
void pwm_set_chan_level(uint slice, uint chan, uint16_t level);
void pwm_set_output_polarity(uint slice, bool a, bool b);
void pwm_set_enabled(uint slice, bool enabled);

// I2C ---------------------------------------------------------------------
typedef struct { uint8_t id; uint32_t hz; } i2c_inst_t;
extern i2c_inst_t sim_i2c[2];
#define i2c0 (&sim_i2c[0])
#define i2c1 (&sim_i2c[1])
uint i2c_init(i2c_inst_t *i2c, uint hz);
uint i2c_set_baudrate(i2c_inst_t *i2c, uint hz);
int i2c_write_timeout_us(i2c_inst_t *i2c, uint8_t addr, const uint8_t *src, size_t len, bool nostop, uint timeout_us);
int i2c_read_timeout_us(i2c_inst_t *i2c, uint8_t addr, uint8_t *dst, size_t len, bool nostop, uint timeout_us);

// SPI ---------------------------------------------------------------------
#define SPI_SSPRIS_RORRIS_BITS 1u
#define SPI_SSPICR_RORIC_BITS 1u
typedef struct { uint32_t dr, ris, icr; } sim_spi_regs_t;
typedef struct { uint8_t id, bits, cpol, cpha; uint32_t hz; sim_spi_regs_t regs; } spi_inst_t;
extern spi_inst_t sim_spi[2];
#define spi0 (&sim_spi[0])
#define spi1 (&sim_spi[1])
#define spi_get_index(s) ((s)->id)
#define spi_get_hw(s) (&(s)->regs)
#define spi_get_const_hw(s) (&(s)->regs)
typedef enum { SPI_CPOL_0, SPI_CPOL_1 } spi_cpol_t;
typedef enum { SPI_CPHA_0, SPI_CPHA_1 } spi_cpha_t;
typedef enum { SPI_LSB_FIRST, SPI_MSB_FIRST } spi_order_t;
uint spi_init(spi_inst_t *spi, uint hz);
uint spi_set_baudrate(spi_inst_t *spi, uint hz);
void spi_set_format(spi_inst_t *spi, uint bits, spi_cpol_t cpol, spi_cpha_t cpha, spi_order_t order);
int spi_write_blocking(spi_inst_t *spi, const uint8_t *src, size_t len);
int spi_write_read_blocking(spi_inst_t *spi, const uint8_t *src, uint8_t *dst, size_t len);
static inline bool spi_is_readable(spi_inst_t *spi) {
    (void)spi;
    return false;
}
static inline bool spi_is_busy(spi_inst_t *spi) {
    (void)spi;
    return false;
}

// DMA: machine.SPI asks for channels and falls back to the blocking path when
// none is free, which is what the model implements.
typedef struct { int unused; } dma_channel_config;
#define DMA_SIZE_8 0
#define DREQ_SPI0_TX 0
#define DREQ_SPI1_TX 0
#define DREQ_SPI0_RX 0
#define DREQ_SPI1_RX 0
#define dma_claim_unused_channel(required) (-1)
#define dma_channel_unclaim(c) ((void)(c))
static inline dma_channel_config dma_channel_get_default_config(uint c) {
    (void)c;
    return (dma_channel_config) {0};
}
#define channel_config_set_transfer_data_size(c, s) ((void)(c))
#define channel_config_set_dreq(c, d) ((void)(c))
#define channel_config_set_read_increment(c, d) ((void)(c))
#define channel_config_set_write_increment(c, d) ((void)(c))
#define dma_channel_configure(c, cfg, w, r, n, t) ((void)(c), (void)(cfg))
#define dma_start_channel_mask(m) ((void)(m))
#define dma_channel_wait_for_finish_blocking(c) ((void)(c))
#define dma_channel_abort(c) ((void)(c))
#define dma_channel_is_busy(c) (false)

// UART --------------------------------------------------------------------
#define UART_UARTDR_OE_BITS 0x800u
#define UART_UARTDR_BE_BITS 0x400u
#define UART_UARTDR_PE_BITS 0x200u
#define UART_UARTDR_FE_BITS 0x100u
#define UART_UARTFR_TXFE_BITS 0x80u
#define UART_UARTFR_BUSY_BITS 0x08u
#define UART_UARTMIS_RXMIS_BITS 0x10u
#define UART_UARTMIS_TXMIS_BITS 0x20u
#define UART_UARTMIS_RTMIS_BITS 0x40u
#define UART_UARTMIS_BEMIS_BITS 0x200u
#define UART_UARTIMSC_BEIM_BITS 0x200u
#define UART_UARTICR_BITS 0x7ffu
#define UART_UARTICR_RXIC_BITS 0x10u
#define UART_UARTICR_TXIC_BITS 0x20u
#define UART_UARTICR_RTIC_BITS 0x40u
#define UART_UARTICR_BEIC_BITS 0x200u
#define UART_UARTIFLS_RXIFLSEL_LSB 3
#define UART_UARTIFLS_RXIFLSEL_BITS 0x38u
typedef enum { UART_PARITY_NONE, UART_PARITY_EVEN, UART_PARITY_ODD } uart_parity_t;
typedef struct { uint32_t fr, imsc, ifls, mis, icr; } sim_uart_regs_t;
typedef struct {
    uint8_t id, bits, stop, parity;
    uint32_t baud;
    sim_uart_regs_t regs;
    uint16_t rx[32];
    uint8_t rx_len;
    uint8_t tx_len;          // bytes still in the FIFO or on the wire
    uint64_t tx_free_at_ns;  // when the last queued byte leaves the wire
    uint64_t rx_last_ns;
} uart_inst_t;
extern uart_inst_t sim_uart[2];
#define uart0 (&sim_uart[0])
#define uart1 (&sim_uart[1])
sim_uart_regs_t *uart_get_hw(uart_inst_t *u);
#define UART_FUNCSEL_NUM(u, pin) (((pin) & 2) ? GPIO_FUNC_UART_AUX : GPIO_FUNC_UART)
uint uart_init(uart_inst_t *u, uint baud);
void uart_deinit(uart_inst_t *u);
void uart_set_format(uart_inst_t *u, uint bits, uint stop, uart_parity_t parity);
#define uart_set_fifo_enabled(u, on) ((void)(u))
#define uart_set_hw_flow(u, cts, rts) ((void)(u))
#define uart_set_irq_enables(u, rx, tx) ((void)(u))
void uart_set_break(uart_inst_t *u, bool on);
void uart_tx_wait_blocking(uart_inst_t *u);
bool uart_is_readable(uart_inst_t *u);
bool uart_is_writable(uart_inst_t *u);
uint16_t sim_uart_get(uart_inst_t *u);
void sim_uart_put(uart_inst_t *u, uint8_t byte);

#define get_rand_32() sim_random()

#endif
