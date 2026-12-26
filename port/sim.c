// Virtual time, interrupts and the virtual pico-sdk. See sim.h and simsdk.h.

#include <math.h>
#include "py/runtime.h"
#include "py/mphal.h"
#include "simsdk.h"
#include "simhost.h"
#include "sim_hw.h"
#include "cores.h"
#include "wifi.h"

// Rough cost of one bytecode on a 150 MHz Cortex-M33 running from cached flash.
// Everything a bytecode calls in C is included, so it is an average, not a
// cycle count. Calibrate against a real board with tests/calibrate.py.
#define NS_PER_OP_AT_150MHZ 110
#define NEVER UINT64_MAX
// While the PIO, the DMA or a line is busy, look at least this often whether
// they want the processor.
#define HW_SLICE_NS 5000
// With both cores computing, how far one may be ahead of the other; and how
// far when it touches the hardware, which has to see things in order.
#define CORE_SLICE_NS 100000
#define CORE_IO_SLICE_NS 10000

uint32_t sim_ops;
uint32_t sim_ops_due;
sim_pins_t sim_pins;

static uint64_t base_ns;      // time when sim_ops was last folded
static uint32_t ns_per_op = NS_PER_OP_AT_150MHZ;
static uint64_t hw_next = NEVER;   // next moment the board model has something
static uint64_t yield_at;          // next moment the host wants control
static uint64_t wdt_at = NEVER;
static uint32_t wdt_ms;
static uint32_t irq_off;      // of the core that runs, as base_ns and sim_ops
static bool in_isr;
static uint32_t sys_khz = 150000;

static uint32_t prev_in;
static irq_handler_t irq_handler[SIM_NUM_IRQS];
static bool irq_enabled[SIM_NUM_IRQS];
static uint32_t irq_pending;
static uint8_t gpio_events[32];
sim_iobank0_t sim_iobank0;

/* Clock -------------------------------------------------------------------- */

static void fold(void) {
    base_ns += (uint64_t)sim_ops * ns_per_op;
    sim_ops = 0;
}

uint64_t sim_time_ns(void) {
    return base_ns + (uint64_t)sim_ops * ns_per_op;
}

uint64_t sim_time_us(void) {
    return sim_time_ns() / 1000;
}

// The board's life starts now.
void sim_time_zero(void) {
    base_ns = 0;
    sim_ops = 0;
    sim_ops_due = 0;
    yield_at = 0;
}

/* Alarms (machine.Timer) --------------------------------------------------- */

#define MAX_ALARMS 16
static struct {
    alarm_id_t id;
    uint64_t at;
    alarm_callback_t cb;
    void *user;
} alarms[MAX_ALARMS];
static alarm_id_t alarm_next_id = 1;

struct alarm_pool *alarm_pool_get_default(void) {
    return NULL;
}

alarm_id_t alarm_pool_add_alarm_in_us(struct alarm_pool *pool, uint64_t us, alarm_callback_t cb, void *user, bool fire_if_past) {
    (void)pool;
    (void)fire_if_past;
    for (int i = 0; i < MAX_ALARMS; ++i) {
        if (alarms[i].id == 0) {
            alarms[i].id = alarm_next_id++;
            alarms[i].at = sim_time_ns() + us * 1000;
            alarms[i].cb = cb;
            alarms[i].user = user;
            sim_ops_due = 0;
            return alarms[i].id;
        }
    }
    return -1;
}

bool alarm_pool_cancel_alarm(struct alarm_pool *pool, alarm_id_t id) {
    (void)pool;
    for (int i = 0; i < MAX_ALARMS; ++i) {
        if (alarms[i].id == id) {
            alarms[i].id = 0;
            return true;
        }
    }
    return false;
}

static int next_alarm(void) {
    int best = -1;
    for (int i = 0; i < MAX_ALARMS; ++i) {
        if (alarms[i].id && (best < 0 || alarms[i].at < alarms[best].at)) {
            best = i;
        }
    }
    return best;
}

static void fire_alarm(int i) {
    alarm_id_t id = alarms[i].id;
    uint64_t at = alarms[i].at;
    // The callback may cancel or re-arm its own timer.
    in_isr = true;
    int64_t again = alarms[i].cb(id, alarms[i].user);
    in_isr = false;
    if (alarms[i].id != id) {
        return;
    }
    if (again == 0) {
        alarms[i].id = 0;
    } else if (again > 0) {
        alarms[i].at = sim_time_ns() + again * 1000;
    } else {
        alarms[i].at = at + -again * 1000;
    }
}

/* Interrupts --------------------------------------------------------------- */

void irq_add_shared_handler(uint num, irq_handler_t handler, uint8_t priority) {
    (void)priority;
    irq_handler[num] = handler;
}

void irq_set_exclusive_handler(uint num, irq_handler_t handler) {
    irq_handler[num] = handler;
}

void irq_remove_handler(uint num, irq_handler_t handler) {
    (void)handler;
    irq_handler[num] = NULL;
}

static bool irq_line(uint num);

irq_handler_t irq_get_exclusive_handler(uint num) {
    return irq_handler[num];
}

void irq_set_enabled(uint num, bool enabled) {
    irq_enabled[num] = enabled;
    if (enabled && irq_line(num)) {
        sim_irq_raise(num);
    }
}

uint32_t sim_irq_disable(void) {
    // An atomic section also keeps the other core out of its own.
    while (cores[1].on && cores[!sim_core].irq_off) {
        sim_wait_until_ns(sim_time_ns() + 1000);
    }
    return irq_off++;
}

void sim_irq_restore(uint32_t state) {
    irq_off = state;
    sim_ops_due = 0;
}

void sim_irq_raise(uint num) {
    irq_pending |= 1u << num;
    sim_ops_due = 0;
}

// Whether the source of an interrupt still asks for it.
static bool irq_line(uint num) {
    return num >= PIO0_IRQ_0 && num <= PIO2_IRQ_0 ? sim_pio_irq(num - PIO0_IRQ_0) : num == DMA_IRQ_0 && sim_dma_irq();
}

static void run_irqs(void) {
    uint32_t again = 0;
    while (irq_pending && !irq_off && !in_isr) {
        int n = __builtin_ctz(irq_pending);
        irq_pending &= ~(1u << n);
        if (n >= PIO0_IRQ_0 && !irq_line(n)) {
            continue;
        }
        if (irq_enabled[n] && irq_handler[n]) {
            in_isr = true;
            irq_handler[n]();
            in_isr = false;
            if (irq_line(n)) {
                again |= 1u << n;   // the handler did not remove the cause
                sim_ops += 20;
            }
        }
    }
    irq_pending |= again;
}

static void line_edges(uint32_t changed, uint64_t now);

static void note_edges(uint64_t now) {
    uint32_t changed = sim_pins.in ^ prev_in;
    if (!changed) {
        return;
    }
    prev_in = sim_pins.in;
    sim_pio_inputs_changed(now);
    line_edges(changed, now);
    while (changed) {
        int pin = __builtin_ctz(changed);
        changed &= changed - 1;
        uint32_t ev = (sim_pins.in >> pin & 1) ? GPIO_IRQ_EDGE_RISE : GPIO_IRQ_EDGE_FALL;
        if (gpio_events[pin] & ev) {
            sim_iobank0.intr[pin / 8] |= ev << (4 * (pin % 8));
            irq_pending |= 1u << IO_IRQ_BANK0;
            sim_ops_due = 0;
        }
    }
}

/* UART timing -------------------------------------------------------------- */

static uint64_t uart_char_ns(uart_inst_t *u) {
    uint32_t bits = 1 + u->bits + (u->parity != UART_PARITY_NONE) + u->stop;
    return 1000000000ull * bits / (u->baud ? u->baud : 115200);
}

static uint32_t uart_tx_waiting(uart_inst_t *u) {
    uint64_t now = sim_time_ns();
    if (u->tx_free_at_ns <= now) {
        return 0;
    }
    uint64_t c = uart_char_ns(u);
    return (uint32_t)((u->tx_free_at_ns - now + c - 1) / c);
}

// When the driver should be told that the transmit FIFO is getting empty.
static uint64_t uart_tx_event(uart_inst_t *u) {
    if (!u->tx_len) {
        return NEVER;
    }
    uint64_t ahead = 4 * uart_char_ns(u);
    return u->tx_free_at_ns > ahead ? u->tx_free_at_ns - ahead : 0;
}

// The receive timeout: 32 bit times of silence with bytes in the FIFO. It
// comes once, until another byte arrives.
static uint64_t uart_rx_event(uart_inst_t *u) {
    if (!u->rx_len || u->rx_last_ns == NEVER) {
        return NEVER;
    }
    return u->rx_last_ns + 32000000000ull / (u->baud ? u->baud : 115200);
}

static void uart_raise(uart_inst_t *u, uint32_t bits) {
    u->regs.mis |= bits;
    irq_pending |= 1u << (UART0_IRQ + u->id);
    sim_ops_due = 0;
}

/* Pads ----------------------------------------------------------------------- */

static uint32_t sio_out, sio_oe;
static uint32_t line_high = ~0u;   // level of the UART transmit pins
static uint32_t line_low;          // I2C pins held low

// What drives each pad: the SIO, a PIO block, or a UART or I2C line that a PIO
// program listens to. The PWM is the board model's.
static void compose_pads(void) {
    uint32_t out = sio_out, oe = sio_oe;
    for (uint pin = 0; pin < NUM_BANK0_GPIOS; ++pin) {
        uint32_t bit = 1u << pin, fn = sim_pins.func[pin];
        if (fn >= GPIO_FUNC_PIO0 && fn <= GPIO_FUNC_PIO2) {
            out = (out & ~bit) | (sim_pio_out(fn - GPIO_FUNC_PIO0) & bit);
            oe = (oe & ~bit) | (sim_pio_oe(fn - GPIO_FUNC_PIO0) & bit);
        } else if (fn == GPIO_FUNC_UART || fn == GPIO_FUNC_UART_AUX) {
            out = (out & ~bit) | (line_high & bit);
        } else if (fn == GPIO_FUNC_I2C) {
            oe &= ~bit;
        }
    }
    sim_pins.out = out & ~line_low;
    sim_pins.oe = oe | line_low;
}

// An RP2350 pin does not reach the PIO before a function has been chosen for it.
uint32_t sim_pio_in(void) {
    uint32_t dead = 0;
    static uint32_t live;
    static uint8_t seen[32];
    if (memcmp(seen, sim_pins.func, sizeof(seen))) {
        memcpy(seen, sim_pins.func, sizeof(seen));
        for (uint pin = 0; pin < NUM_BANK0_GPIOS; ++pin) {
            dead |= (uint32_t)(seen[pin] == GPIO_FUNC_NULL) << pin;
        }
        live = ~dead & ((1u << NUM_BANK0_GPIOS) - 1);
    }
    return sim_pins.in & live;
}

/* UART and I2C lines, bit by bit --------------------------------------------- */

// Transfers normally reach the board model whole. When a PIO program listens
// to the line they are drawn on it as well, and what arrives on a UART's pin as
// levels, from a PIO program or a toggled pin, is read as its receiver would.

static int uart_pin(uart_inst_t *u, int rx);
void sim_uart_rx(int id, int byte, double at_ns);

static uint64_t uart_bit_at(uart_inst_t *u, uint64_t start, uint32_t half_bits) {
    return start + 500000000ull * half_bits / (u->baud ? u->baud : 115200);
}

static void uart_draw(uart_inst_t *u, uint64_t start, uint8_t byte) {
    uint i = (u->wave_at + u->wave_n) % MP_ARRAY_SIZE(u->wave);
    uint32_t bits = (uint32_t)(byte & ((1u << u->bits) - 1)) << 1;
    uint n = 1 + u->bits;
    if (u->parity != UART_PARITY_NONE) {
        bits |= (uint32_t)((__builtin_popcount(bits) & 1) ^ (u->parity == UART_PARITY_ODD)) << n++;
    }
    bits |= ((1u << u->stop) - 1) << n;
    u->wave[i].start = start;
    u->wave[i].bits = bits;
    u->wave[i].n = n + 1;   // the first stop bit leaves the line high
    u->wave_n++;
}

static uint64_t wave_next(uart_inst_t *u) {
    return u->wave_n ? uart_bit_at(u, u->wave[u->wave_at].start, 2 * u->wave_bit) : NEVER;
}

static uint64_t listen_next(uart_inst_t *u) {
    return u->line_start ? uart_bit_at(u, u->line_start, 2 * u->line_bit + 1) : NEVER;
}

static struct {
    uint64_t start;
    uint32_t quarter_ns, step, steps, scl, sda;
    uint8_t *bytes;
    size_t len;
    uint32_t acks_high;     // bytes from here on end with a NACK
    bool stop;
} i2c_line[3];

static void i2c_draw(int id, int scl, int sda, uint32_t hz, uint8_t addr, const uint8_t *buf, size_t bytes, bool nack, int flags) {
    if (scl < 0 || sda < 0 || !hz || !(sim_pio_watches() & (js_net(scl) | js_net(sda)))) {
        return;
    }
    free(i2c_line[id].bytes);
    uint8_t *copy = malloc(bytes);
    copy[0] = addr << 1 | (flags & SIM_I2C_READ);
    memcpy(copy + 1, buf, bytes - 1);
    i2c_line[id].start = sim_time_ns();
    i2c_line[id].quarter_ns = 250000000u / hz;
    i2c_line[id].step = 0;
    i2c_line[id].steps = 1 + 27 * bytes + 4;
    i2c_line[id].scl = 1u << scl;
    i2c_line[id].sda = 1u << sda;
    i2c_line[id].bytes = copy;
    i2c_line[id].len = bytes;
    i2c_line[id].acks_high = nack ? 0 : (flags & SIM_I2C_READ) ? bytes - 1 : bytes;
    i2c_line[id].stop = !(flags & SIM_I2C_NOSTOP) || nack;
}

// Step 0 is the start condition; then each bit has three: clock low, data,
// clock high; at last the stop or what prepares a repeated start.
static uint64_t i2c_next(int id) {
    uint32_t s = i2c_line[id].step;
    if (s >= i2c_line[id].steps) {
        return NEVER;
    }
    uint32_t quarters = s == 0 ? 0 : 2 + (s - 1) / 3 * 4 + (s - 1) % 3;
    return i2c_line[id].start + (uint64_t)quarters * i2c_line[id].quarter_ns;
}

static void i2c_step(int id) {
    uint32_t s = i2c_line[id].step++, scl = i2c_line[id].scl, sda = i2c_line[id].sda;
    if (s == 0) {
        line_low = (line_low & ~scl) | sda;
        return;
    }
    uint32_t bit = (s - 1) / 3, at = bit / 9;
    switch ((s - 1) % 3) {
        case 0:
            if (at >= i2c_line[id].len && bit % 9) {
                line_low &= ~sda;   // the stop condition itself
            } else {
                line_low |= scl;
            }
            break;
        case 1: {
            bool high;
            if (at >= i2c_line[id].len) {
                high = !i2c_line[id].stop;
            } else if (bit % 9 == 8) {
                high = at >= i2c_line[id].acks_high;
            } else {
                high = i2c_line[id].bytes[at] >> (7 - bit % 9) & 1;
            }
            line_low = high ? line_low & ~sda : line_low | sda;
            break;
        }
        case 2:
            line_low &= ~scl;
            break;
    }
}

static uint64_t line_next(void) {
    uint64_t t = MIN(i2c_next(0), MIN(i2c_next(1), i2c_next(2)));
    for (int i = 0; i < 2; ++i) {
        t = MIN(t, MIN(wave_next(&sim_uart[i]), listen_next(&sim_uart[i])));
    }
    return t;
}

// Returns whether a pad changed.
static bool line_run(uint64_t now) {
    uint32_t high = line_high, low = line_low;
    for (int i = 0; i < 3; ++i) {
        if (i2c_next(i) <= now) {
            i2c_step(i);
        }
    }
    for (int i = 0; i < 2; ++i) {
        uart_inst_t *u = &sim_uart[i];
        if (listen_next(u) <= now) {
            int pin = uart_pin(u, 1);
            uint32_t level = pin >= 0 ? sim_pins.in >> pin & 1 : 1;
            uint stop = 1 + u->bits + (u->parity != UART_PARITY_NONE);
            if (u->line_bit == 0 && level) {
                u->line_start = 0;   // too short for a start bit
            } else if (u->line_bit < stop) {
                if (u->line_bit > 0 && u->line_bit <= u->bits) {
                    u->line_data |= level << (u->line_bit - 1);
                }
                u->line_bit++;
            } else {
                uint32_t bad = level ? 0 : UART_UARTDR_FE_BITS | (u->line_data ? 0 : UART_UARTDR_BE_BITS);
                u->line_start = 0;
                sim_uart_rx(i, u->line_data | bad, (double)now);
            }
        }
        if (wave_next(u) <= now) {
            int pin = uart_pin(u, 0);
            uint32_t bit = pin >= 0 ? 1u << pin : 0;
            line_high = (u->wave[u->wave_at].bits >> u->wave_bit & 1) ? line_high | bit : line_high & ~bit;
            if (++u->wave_bit == u->wave[u->wave_at].n) {
                u->wave_bit = 0;
                u->wave_at = (u->wave_at + 1) % MP_ARRAY_SIZE(u->wave);
                u->wave_n--;
            }
        }
    }
    return high != line_high || low != line_low;
}

// A falling edge on an idle receive pin is a start bit.
static void line_edges(uint32_t changed, uint64_t now) {
    for (int i = 0; i < 2; ++i) {
        uart_inst_t *u = &sim_uart[i];
        if (u->baud && !u->line_start) {
            int pin = uart_pin(u, 1);
            if (pin >= 0 && (changed >> pin & 1) && !(sim_pins.in >> pin & 1)) {
                u->line_start = MAX(now, 1);
                u->line_bit = 0;
                u->line_data = 0;
            }
        }
    }
}

/* The hardware --------------------------------------------------------------- */

double sim_hw_time;
bool sim_hw_noticed;
bool sim_hw_fifo_moved;
static bool in_hw;
uint32_t sim_wake_pins;   // GPIOs whose change ends a wait

static uint64_t from_js(double t) {
    return t >= 1.8e19 ? NEVER : (uint64_t)t;
}

// Something of the chip runs by itself and has to be followed closely. (The
// board model alone tells its next event.)
static bool hw_busy(void) {
    return sim_pio_active() || sim_dma_next() != NEVER || line_next() != NEVER;
}

static void tell_pads(void) {
    compose_pads();
    hw_next = from_js(js_pins(sim_hw_time));
    note_edges((uint64_t)sim_hw_time);
}

void sim_pio_flush(void) {
    if (sim_pio_pads_changed) {
        sim_pio_pads_changed = false;
        tell_pads();
        sim_ops_due = 0;
    }
}

// Let the board model, the PIO, the DMA and the lines run to `t`, in the order
// of time. With `wake` it stops when the processor is wanted. Returns the time
// it has reached.
static uint64_t hw_run(uint64_t t, bool wake) {
    if (in_hw || !hw_busy()) {
        return t;
    }
    in_hw = true;
    sim_hw_fifo_moved = false;
    uint32_t before = sim_pins.in;
    for (;;) {
        uint64_t due = MIN(hw_next, MIN(sim_dma_next(), line_next()));
        uint64_t p = sim_pio_run(MIN(t, due));
        if (p == NEVER) {
            if (due > t) {
                break;
            }
            sim_hw_time = MAX(sim_hw_time, (double)due);
            if (hw_next <= due) {
                hw_next = from_js(js_advance((double)due));
                note_edges(due);
            }
            if (sim_dma_next() <= due) {
                sim_dma_run(due);
            }
            if (line_next() <= due && line_run(due)) {
                tell_pads();
            }
        }
        sim_pio_flush();
        if (wake && (sim_hw_fifo_moved || ((sim_pins.in ^ before) & sim_wake_pins) || (irq_pending && !irq_off && !in_isr))) {
            t = MIN(t, (uint64_t)sim_hw_time);
            break;
        }
    }
    sim_hw_time = MAX(sim_hw_time, (double)t);
    in_hw = false;
    return t;
}

static void let_other_core_catch_up(void);

void sim_sync(void) {
    if (in_hw) {
        return;
    }
    if (cores[1].on) {
        let_other_core_catch_up();
    }
    uint64_t now = sim_time_ns();
    hw_run(now, false);
    sim_hw_time = MAX(sim_hw_time, (double)now);
}

// The present, for a call to the board model.
static double board_now(void) {
    sim_sync();
    return (double)sim_time_ns();
}

/* The event loop ----------------------------------------------------------- */

static uint64_t next_event(void) {
    uint64_t t = MIN(hw_next, yield_at);
    t = MIN(t, wdt_at);
    t = MIN(t, sim_net_next());
    int a = next_alarm();
    if (a >= 0) {
        t = MIN(t, alarms[a].at);
    }
    for (int i = 0; i < 2; ++i) {
        t = MIN(t, uart_tx_event(&sim_uart[i]));
        t = MIN(t, uart_rx_event(&sim_uart[i]));
    }
    return t;
}

static void handle_events(uint64_t now) {
    if (hw_next <= now) {
        hw_next = from_js(js_advance((double)now));
        note_edges(now);
    }
    for (int i = 0; i < 2; ++i) {
        uart_inst_t *u = &sim_uart[i];
        if (uart_tx_event(u) <= now) {
            u->tx_len = 0;
            uart_raise(u, UART_UARTMIS_TXMIS_BITS);
        }
        if (uart_rx_event(u) <= now) {
            u->rx_last_ns = NEVER;
            uart_raise(u, UART_UARTMIS_RTMIS_BITS);
        }
    }
    run_irqs();
    if (!irq_off && !in_isr) {
        sim_net_service(now);
        int a;
        while ((a = next_alarm()) >= 0 && alarms[a].at <= now) {
            fire_alarm(a);
        }
    }
    if (wdt_at <= now) {
        js_reboot(SIM_RESET_WDT, 0);
    }
    if (yield_at <= now) {
        yield_at = from_js(js_yield((double)now));
        // What a person did may have set something going in the circuit.
        hw_next = from_js(js_advance((double)now));
        note_edges(now);
        sim_net_look();
    }
}

/* Two cores ------------------------------------------------------------------ */

// Core 0 handles interrupts and everything else the board does; core 1 only
// runs its thread. Each has a clock of its own, and the one that is behind runs.

core_t cores[2];
int sim_core;

static bool irq_due(uint32_t off) {
    return irq_pending && !off && !in_isr;
}

// Turns of uneven length: with equal ones a loop would be left at the same
// bytecode every time.
static uint32_t slice_ns = CORE_SLICE_NS;

static void next_slice(void) {
    static uint32_t seed = 1;
    seed = seed * 1103515245u + 12345u;
    slice_ns = CORE_SLICE_NS / 2 + (seed >> 16) % (CORE_SLICE_NS / 2);
}

static uint64_t other_time(void) {
    const core_t *o = &cores[!sim_core];
    return o->waiting ? o->until : o->base_ns;
}

// When the other core has to run.
static uint64_t other_due(void) {
    const core_t *o = &cores[!sim_core];
    if (sim_core == 1) {
        if (irq_due(o->irq_off)) {
            return 0;
        }
        if (o->waiting) {
            return MIN(next_event(), o->until);
        }
    }
    return o->waiting ? o->until : o->base_ns + slice_ns;
}

static void switch_core(void) {
    next_slice();
    core_t *me = &cores[sim_core], *o = &cores[!sim_core];
    fold();
    me->base_ns = base_ns;
    me->irq_off = irq_off;
    sim_core = !sim_core;
    base_ns = o->base_ns;
    irq_off = o->irq_off;
    sim_ops = 0;
    sim_ops_due = 0;
    sim_turn_due = UINT32_MAX;
    sim_core_swap();
}

// Leave the processor to the other core until it reaches `t`.
static void stand_by(uint64_t t) {
    core_t *me = &cores[sim_core];
    me->waiting = true;
    me->until = t;
    switch_core();
    me->waiting = false;
}

static void let_other_core_catch_up(void) {
    uint64_t now = sim_time_ns();
    const core_t *o = &cores[!sim_core];
    if (!o->waiting && o->base_ns + CORE_IO_SLICE_NS < now) {
        stand_by(now);
    }
}

static void core1_pass(uint64_t t) {
    while (base_ns < t) {
        if (other_due() < t) {
            stand_by(t);
        } else {
            base_ns = t;
        }
    }
}

// Core 1 starts at `entry`, now.
void sim_core1_start(void (*entry)(void)) {
    fold();
    cores[1] = (core_t) {.on = true, .base_ns = base_ns};
    sim_core_prepare(entry);
    sim_ops_due = 0;
}

void sim_core1_stop(void) {
    cores[1].on = false;
}

// The end of core 1's thread: it never gets the processor again.
void sim_core1_done(void) {
    cores[1].on = false;
    switch_core();
}

/* The processor's clock ------------------------------------------------------ */

uint32_t sim_turn_due = UINT32_MAX;

static uint32_t ops_until(uint64_t t) {
    uint64_t left = t > base_ns ? (t - base_ns) / ns_per_op + 1 : 0;
    return left > 0x40000000 ? 0x40000000 : (uint32_t)left;
}

static void schedule(void) {
    fold();
    sim_turn_due = UINT32_MAX;
    if (sim_core == 0 && irq_due(irq_off)) {
        sim_ops_due = 0;
        return;
    }
    uint64_t t = sim_core == 0 ? next_event() : NEVER;
    if (hw_busy()) {
        t = MIN(t, MAX(MIN(sim_pio_next(), MIN(sim_dma_next(), line_next())), base_ns + HW_SLICE_NS));
    }
    if (irq_off || in_isr) {
        // Alarms wait until interrupts are back; do not spin on them.
        t = MAX(t, base_ns + 20000);
    }
    if (cores[1].on) {
        uint64_t turn = other_due();
        sim_turn_due = ops_until(turn);
        t = MIN(t, turn);
    }
    sim_ops_due = ops_until(t);
}

void sim_turn(void) {
    fold();
    while (cores[1].on && other_due() <= base_ns) {
        switch_core();
    }
    schedule();
}

// Move core 0's clock to `t`, handling everything on the way; with `first`,
// only up to the first thing that happens. `idle`: it does nothing meanwhile,
// so the other core may use the time.
static void run_to(uint64_t t, bool first, bool idle) {
    for (;;) {
        uint64_t e = next_event(), lim = MIN(e, t);
        if (cores[1].on && other_time() + (idle ? 0 : CORE_SLICE_NS) < lim && !irq_due(irq_off)) {
            stand_by(lim);
            continue;
        }
        uint64_t at = hw_run(lim, idle);
        bool stopped = at < lim || (idle && sim_hw_fifo_moved);
        if (at > base_ns) {
            base_ns = at;
        }
        if (!stopped && next_event() > t && !irq_due(irq_off)) {
            break;
        }
        handle_events(base_ns);
        fold();
        if (irq_off || in_isr || first) {
            return;
        }
    }
}

void sim_service(void) {
    fold();
    if (sim_core == 0) {
        run_to(base_ns, false, false);
        run_irqs();
        fold();
    } else {
        hw_run(base_ns, false);
    }
    sim_turn();
}

void sim_spend_ns(uint64_t ns) {
    fold();
    uint64_t t = base_ns + ns;
    if (sim_core == 0) {
        run_to(t, false, true);
        base_ns = MAX(base_ns, t);
    } else {
        core1_pass(t);
    }
    schedule();
}

void sim_wait_until_ns(uint64_t t) {
    fold();
    if (sim_core == 0) {
        run_to(t, true, true);
    } else {
        // Nothing wakes core 1, so it looks for itself now and then.
        core1_pass(MIN(t, MAX(base_ns, sim_time_ns()) + 1000000));
    }
    schedule();
}

/* Reset -------------------------------------------------------------------- */

void sim_reset_hw(void) {
    memset(&sim_pins, 0, sizeof(sim_pins));
    memset(sim_pins.func, GPIO_FUNC_NULL, sizeof(sim_pins.func));
    memset(sim_pins.drive, 1, sizeof(sim_pins.drive));
    sio_out = sio_oe = 0;
    // Out of reset every pad has its pull-down enabled.
    sim_pins.pull_down = (1u << NUM_BANK0_GPIOS) - 1;
    sim_pins_changed();
}

/* GPIO --------------------------------------------------------------------- */

void sim_pins_changed(void) {
    uint64_t now = sim_time_ns();
    compose_pads();
    hw_next = from_js(js_pins((double)now));
    note_edges(now);
    sim_ops_due = 0;
}

static void pwm_apply_pin(uint pin);

sim_padsbank0_t *sim_pads_bank0(void) {
    static sim_padsbank0_t pads;
    for (uint pin = 0; pin < NUM_BANK0_GPIOS; ++pin) {
        pads.io[pin] = sim_pins.func[pin] == GPIO_FUNC_NULL ? PADS_BANK0_GPIO0_ISO_BITS : 0;
    }
    return &pads;
}

void gpio_set_function(uint pin, uint fn) {
    if (sim_pins.func[pin] == fn) {
        return;
    }
    sim_sync();
    bool was_pwm = sim_pins.func[pin] == GPIO_FUNC_PWM;
    sim_pins.func[pin] = fn;
    if (was_pwm) {
        js_pwm(board_now(), pin, 0, 0);
    }
    if (fn == GPIO_FUNC_PWM) {
        pwm_apply_pin(pin);
    }
    sim_pins_changed();
}

uint gpio_get_function(uint pin) {
    return sim_pins.func[pin];
}

static void set_word(uint32_t *word, uint32_t value) {
    if (*word != value) {
        sim_sync();
        *word = value;
        sim_pins_changed();
    }
}

void gpio_set_dir(uint pin, bool out) {
    set_word(&sio_oe, out ? sio_oe | 1u << pin : sio_oe & ~(1u << pin));
}

bool gpio_is_dir_out(uint pin) {
    return sio_oe >> pin & 1;
}

void gpio_put(uint pin, bool value) {
    set_word(&sio_out, value ? sio_out | 1u << pin : sio_out & ~(1u << pin));
}

bool gpio_get(uint pin) {
    sim_sync();
    return sim_pins.in >> pin & 1;
}

void gpio_set_mask64(uint64_t mask) {
    set_word(&sio_out, sio_out | (uint32_t)mask);
}

void gpio_clr_mask64(uint64_t mask) {
    set_word(&sio_out, sio_out & ~(uint32_t)mask);
}

void gpio_xor_mask64(uint64_t mask) {
    set_word(&sio_out, sio_out ^ (uint32_t)mask);
}

void gpio_set_pulls(uint pin, bool up, bool down) {
    uint32_t u = up ? sim_pins.pull_up | 1u << pin : sim_pins.pull_up & ~(1u << pin);
    uint32_t d = down ? sim_pins.pull_down | 1u << pin : sim_pins.pull_down & ~(1u << pin);
    if (u != sim_pins.pull_up || d != sim_pins.pull_down) {
        sim_sync();
        sim_pins.pull_up = u;
        sim_pins.pull_down = d;
        sim_pins_changed();
    }
}

bool gpio_is_pulled_up(uint pin) {
    return sim_pins.pull_up >> pin & 1;
}

bool gpio_is_pulled_down(uint pin) {
    return sim_pins.pull_down >> pin & 1;
}

void gpio_set_irq_enabled(uint pin, uint32_t events, bool enabled) {
    if (enabled) {
        gpio_events[pin] |= events;
    } else {
        gpio_events[pin] &= ~events;
        sim_iobank0.intr[pin / 8] &= ~(events << (4 * (pin % 8)));
    }
}

void gpio_acknowledge_irq(uint pin, uint32_t events) {
    sim_iobank0.intr[pin / 8] &= ~(events << (4 * (pin % 8)));
}

void gpio_set_inover(uint pin, uint value) {
    (void)pin;
    (void)value;
}

void gpio_set_outover(uint pin, uint value) {
    (void)pin;
    (void)value;
}

/* Clocks, RTC, watchdog ---------------------------------------------------- */

uint32_t clock_get_hz(enum clock_index clk) {
    switch (clk) {
        case clk_sys:
            return sys_khz * 1000;
        case clk_ref:
            return 12000000;
        default:
            return 48000000;
    }
}

bool set_sys_clock_khz(uint32_t khz, bool required) {
    (void)required;
    // The PLL reaches a frequency when 12 MHz * fbdiv / (pd1 * pd2) hits it
    // exactly with the VCO between 750 and 1600 MHz.
    for (uint32_t fb = 63; fb <= 133; ++fb) {
        for (uint32_t pd1 = 1; pd1 <= 7; ++pd1) {
            for (uint32_t pd2 = 1; pd2 <= pd1; ++pd2) {
                if (12000 * fb == khz * pd1 * pd2) {
                    sim_sync();
                    fold();
                    sys_khz = khz;
                    ns_per_op = NS_PER_OP_AT_150MHZ * 150000 / khz;
                    sim_pio_clock_changed();
                    schedule();
                    return true;
                }
            }
        }
    }
    return false;
}

static int64_t rtc_offset_s;

bool aon_timer_is_running(void) {
    return true;
}

bool aon_timer_set_time(const struct timespec *ts) {
    rtc_offset_s = (int64_t)ts->tv_sec - (int64_t)(sim_time_ns() / 1000000000);
    return true;
}

bool aon_timer_start(const struct timespec *ts) {
    return aon_timer_set_time(ts);
}

bool aon_timer_get_time(struct timespec *ts) {
    uint64_t now = sim_time_ns();
    ts->tv_sec = (time_t)(rtc_offset_s + (int64_t)(now / 1000000000));
    ts->tv_nsec = (long)(now % 1000000000);
    return true;
}

sim_scratch_t sim_watchdog, sim_powman;

// The scratch registers (0: watchdog, 1: POWMAN) outlive a reset and deep
// sleep, but not a power cut: whoever starts the board again takes them along.
uint32_t *EMSCRIPTEN_KEEPALIVE sim_scratch(int which) {
    return which ? sim_powman.scratch : sim_watchdog.scratch;
}

void watchdog_enable(uint32_t ms, bool pause_on_debug) {
    (void)pause_on_debug;
    wdt_ms = ms;
    watchdog_update();
}

void watchdog_update(void) {
    if (wdt_ms) {
        wdt_at = sim_time_ns() + wdt_ms * 1000000ull;
        sim_ops_due = 0;
    }
}

/* ADC ---------------------------------------------------------------------- */

void adc_init(void) {
    sim_adc.cs |= ADC_CS_EN_BITS;
}

void adc_gpio_init(uint pin) {
    sim_sync();
    sim_pins.func[pin] = GPIO_FUNC_NULL;
    sim_pins.pull_up &= ~(1u << pin);
    sim_pins.pull_down &= ~(1u << pin);
    sio_oe &= ~(1u << pin);
    sim_pins_changed();
}

void adc_set_temp_sensor_enabled(bool on) {
    (void)on;
}

void adc_select_input(uint channel) {
    sim_adc.cs = (sim_adc.cs & ~0xf000u) | channel << 12;
}

uint16_t adc_read(void) {
    sim_spend_ns(2000);   // 96 cycles of the 48 MHz ADC clock
    return js_adc(board_now(), sim_adc.cs >> 12 & 15) & 0xfff;
}

uint16_t sim_adc_convert(uint channel) {
    return js_adc(sim_hw_time, channel) & 0xfff;
}

/* PWM ---------------------------------------------------------------------- */

sim_pwm_t sim_pwm;
static uint8_t pwm_invert[NUM_PWM_SLICES];

static void pwm_apply_pin(uint pin) {
    if (sim_pins.func[pin] != GPIO_FUNC_PWM) {
        return;
    }
    uint slice = pwm_gpio_to_slice_num(pin), chan = pwm_gpio_to_channel(pin);
    sim_pwm_slice_t *s = &sim_pwm.slice[slice];
    if (!(s->csr & 1) || s->div == 0) {
        // Stopped: the output stays at whatever the counter comparison gave.
        js_pwm(board_now(), pin, 0, 0);
        return;
    }
    double hz = (double)sys_khz * 1000.0 * 16.0 / s->div / (s->top + 1);
    uint32_t cc = s->cc >> (chan ? 16 : 0) & 0xffff;
    double duty = cc > s->top ? 1.0 : (double)cc / (s->top + 1);
    if (pwm_invert[slice] >> chan & 1) {
        duty = 1.0 - duty;
    }
    js_pwm(board_now(), pin, hz, duty);
}

static void pwm_apply(uint slice) {
    for (uint pin = 0; pin < NUM_BANK0_GPIOS; ++pin) {
        if (pwm_gpio_to_slice_num(pin) == slice) {
            pwm_apply_pin(pin);
        }
    }
    sim_pins_changed();
}

void pwm_set_chan_level(uint slice, uint chan, uint16_t level) {
    uint32_t shift = chan ? 16 : 0;
    sim_pwm.slice[slice].cc = (sim_pwm.slice[slice].cc & ~(0xffffu << shift)) | (uint32_t)level << shift;
    if (sim_pwm.slice[slice].csr & 1) {
        pwm_apply(slice);
    }
}

void pwm_set_output_polarity(uint slice, bool a, bool b) {
    pwm_invert[slice] = a | b << 1;
}

void pwm_set_enabled(uint slice, bool enabled) {
    sim_pwm.slice[slice].csr = enabled;
    pwm_apply(slice);
}

/* I2C ---------------------------------------------------------------------- */

i2c_inst_t sim_i2c[2] = {{0, 0}, {1, 0}};

uint i2c_init(i2c_inst_t *i2c, uint hz) {
    return i2c_set_baudrate(i2c, hz);
}

uint i2c_set_baudrate(i2c_inst_t *i2c, uint hz) {
    // As the SDK: whole periods of clk_sys.
    uint32_t period = (sys_khz * 1000 + hz / 2) / hz;
    i2c->hz = sys_khz * 1000 / period;
    return i2c->hz;
}

int sim_i2c_transfer(int id, int scl, int sda, uint32_t hz, uint8_t addr, uint8_t *buf, size_t len, int flags) {
    int ret = js_i2c(board_now(), id, scl, sda, hz, addr, flags, buf, len);
    // A NACK on the address ends the transfer after nine clocks.
    size_t bytes = ret < 0 ? 1 : len + 1;
    i2c_draw(id < 0 ? 2 : id, scl, sda, hz, addr, buf, bytes, ret < 0, flags);
    sim_spend_ns((uint64_t)bytes * 9 * 1000000000ull / hz + 4000);
    hw_next = 0;
    sim_ops_due = 0;
    return ret;
}

static int i2c_pins(i2c_inst_t *i2c, int scl) {
    for (int pin = i2c->id * 2 + scl; pin < NUM_BANK0_GPIOS; pin += 4) {
        if (sim_pins.func[pin] == GPIO_FUNC_I2C) {
            return pin;
        }
    }
    return -1;
}

int i2c_write_timeout_us(i2c_inst_t *i2c, uint8_t addr, const uint8_t *src, size_t len, bool nostop, uint timeout_us) {
    (void)timeout_us;
    int ret = sim_i2c_transfer(i2c->id, i2c_pins(i2c, 1), i2c_pins(i2c, 0), i2c->hz, addr, (uint8_t *)src, len, nostop ? SIM_I2C_NOSTOP : 0);
    return ret == SIM_I2C_TIMEOUT ? PICO_ERROR_TIMEOUT : ret < 0 ? PICO_ERROR_GENERIC : ret;
}

int i2c_read_timeout_us(i2c_inst_t *i2c, uint8_t addr, uint8_t *dst, size_t len, bool nostop, uint timeout_us) {
    (void)timeout_us;
    int ret = sim_i2c_transfer(i2c->id, i2c_pins(i2c, 1), i2c_pins(i2c, 0), i2c->hz, addr, dst, len, SIM_I2C_READ | (nostop ? SIM_I2C_NOSTOP : 0));
    return ret == SIM_I2C_TIMEOUT ? PICO_ERROR_TIMEOUT : ret < 0 ? PICO_ERROR_GENERIC : ret;
}

/* SPI ---------------------------------------------------------------------- */

spi_inst_t sim_spi[2] = {{.id = 0, .bits = 8}, {.id = 1, .bits = 8}};

uint spi_init(spi_inst_t *spi, uint hz) {
    return spi_set_baudrate(spi, hz);
}

uint spi_set_baudrate(spi_inst_t *spi, uint hz) {
    // The SDK's search: even prescaler, then the largest rate not above `hz`.
    uint32_t in = clock_get_hz(clk_peri), prescale, postdiv;
    for (prescale = 2; prescale < 254; prescale += 2) {
        if (in < (prescale + 2) * 256ull * hz) {
            break;
        }
    }
    for (postdiv = 256; postdiv > 1; --postdiv) {
        if (in / (prescale * (postdiv - 1)) > hz) {
            break;
        }
    }
    spi->hz = in / (prescale * postdiv);
    return spi->hz;
}

void spi_set_format(spi_inst_t *spi, uint bits, spi_cpol_t cpol, spi_cpha_t cpha, spi_order_t order) {
    (void)order;
    spi->bits = bits;
    spi->cpol = cpol;
    spi->cpha = cpha;
}

static int spi_pin(spi_inst_t *spi, int which) {
    for (int pin = which; pin < NUM_BANK0_GPIOS; pin += 4) {
        if ((pin >> 3 & 1) == spi->id && sim_pins.func[pin] == GPIO_FUNC_SPI) {
            return pin;
        }
    }
    return -1;
}

void sim_spi_transfer(int id, int sck, int mosi, int miso, uint32_t hz, int mode, const uint8_t *src, uint8_t *dst, size_t len) {
    js_spi(board_now(), id, sck, mosi, miso, hz, mode, src, dst, len);
    sim_spend_ns((uint64_t)len * 8 * 1000000000ull / (hz ? hz : 1000000) + 1000);
    hw_next = 0;
    sim_ops_due = 0;
}

int spi_write_read_blocking(spi_inst_t *spi, const uint8_t *src, uint8_t *dst, size_t len) {
    sim_spi_transfer(spi->id, spi_pin(spi, 2), spi_pin(spi, 3), spi_pin(spi, 0), spi->hz, spi->cpol << 1 | spi->cpha, src, dst, len);
    return (int)len;
}

int spi_write_blocking(spi_inst_t *spi, const uint8_t *src, size_t len) {
    return spi_write_read_blocking(spi, src, NULL, len);
}

/* UART --------------------------------------------------------------------- */

uart_inst_t sim_uart[2] = {{.id = 0, .bits = 8, .stop = 1}, {.id = 1, .bits = 8, .stop = 1}};

sim_uart_regs_t *uart_get_hw(uart_inst_t *u) {
    // Interrupt-clear writes take effect at the next look at the registers.
    u->regs.mis &= ~u->regs.icr;
    u->regs.icr = 0;
    uint32_t n = uart_tx_waiting(u);
    u->regs.fr = n ? UART_UARTFR_BUSY_BITS : UART_UARTFR_TXFE_BITS;
    return &u->regs;
}

uint uart_init(uart_inst_t *u, uint baud) {
    u->baud = baud;
    u->rx_len = 0;
    u->regs.mis = 0;
    u->wave_n = 0;
    u->line_start = 0;
    return baud;
}

void uart_deinit(uart_inst_t *u) {
    u->baud = 0;
    u->rx_len = 0;
    u->tx_len = 0;
}

void uart_set_format(uart_inst_t *u, uint bits, uint stop, uart_parity_t parity) {
    u->bits = bits;
    u->stop = stop;
    u->parity = parity;
}

static int uart_pin(uart_inst_t *u, int rx) {
    for (int pin = rx; pin < NUM_BANK0_GPIOS; pin += 2) {
        uint fn = sim_pins.func[pin];
        if (((pin + 4) >> 3 & 1) == u->id && fn == (uint)UART_FUNCSEL_NUM(u, pin)) {
            return pin;
        }
    }
    return -1;
}

void uart_set_break(uart_inst_t *u, bool on) {
    js_uart_tx((double)sim_time_ns(), u->id, uart_pin(u, 0), u->baud, on ? 0x100 : 0x200);
}

void uart_tx_wait_blocking(uart_inst_t *u) {
    uint64_t now = sim_time_ns();
    if (u->baud && u->tx_free_at_ns > now) {
        sim_spend_ns(u->tx_free_at_ns - now);
    }
}

bool uart_is_readable(uart_inst_t *u) {
    return u->rx_len > 0;
}

bool uart_is_writable(uart_inst_t *u) {
    return uart_tx_waiting(u) < 32;
}

uint16_t sim_uart_get(uart_inst_t *u) {
    uint16_t c = u->rx[0];
    memmove(&u->rx[0], &u->rx[1], --u->rx_len * sizeof(u->rx[0]));
    return c;
}

void sim_uart_put(uart_inst_t *u, uint8_t byte) {
    sim_sync();
    uint64_t now = sim_time_ns();
    uint64_t start = u->tx_free_at_ns > now ? u->tx_free_at_ns : now;
    u->tx_free_at_ns = start + uart_char_ns(u);
    u->tx_len = 1;
    int pin = uart_pin(u, 0);
    // If a PIO program listens, the byte goes over the wire bit by bit.
    bool drawn = pin >= 0 && u->wave_n < MP_ARRAY_SIZE(u->wave) && (sim_pio_watches() & js_net(pin));
    if (drawn) {
        uart_draw(u, start, byte);
    }
    double next = js_uart_tx((double)u->tx_free_at_ns, u->id, pin, u->baud, byte | (drawn ? SIM_UART_DRAWN : 0));
    hw_next = MIN(hw_next, from_js(next));
    sim_ops_due = 0;
}

// The board model delivers a received byte (called from js_advance).
void EMSCRIPTEN_KEEPALIVE sim_uart_rx(int id, int byte, double at_ns) {
    uart_inst_t *u = &sim_uart[id];
    if (!u->baud) {
        return;
    }
    if (u->rx_len < 32) {
        u->rx[u->rx_len++] = byte;
    } else {
        u->rx[31] |= UART_UARTDR_OE_BITS;
    }
    u->rx_last_ns = (uint64_t)at_ns;
    uint32_t level = (u->regs.ifls & UART_UARTIFLS_RXIFLSEL_BITS) ? 24 : 4;
    if (u->rx_len >= level) {
        uart_raise(u, UART_UARTMIS_RXMIS_BITS);
    }
}

// Which pins a UART uses, so that the model knows where to listen.
int EMSCRIPTEN_KEEPALIVE sim_uart_info(int id, int what) {
    uart_inst_t *u = &sim_uart[id];
    return what == 0 ? uart_pin(u, 0) : what == 1 ? uart_pin(u, 1) : (int)u->baud;
}

/* Registers by address (machine.mem32) -------------------------------------- */

#define PADS_BANK0 0x40038000u
#define IO_BANK0 0x40028000u
#define SIO 0xd0000000u
#define ADC 0x400a0000u
#define PIO0 0x50200000u

static uint32_t reg_read(uint32_t a) {
    if (a == 0x40000000) {
        return 0x20004927;    // SYSINFO CHIP_ID: RP2350 stepping A2
    }
    if (a >= PADS_BANK0 + 4 && a < PADS_BANK0 + 4 + 4 * NUM_BANK0_GPIOS) {
        uint pin = (a - PADS_BANK0 - 4) / 4;
        uint32_t d = sim_pins.drive[pin];
        return (d >> 2 & 1) | 1 << 1 | (sim_pins.pull_down >> pin & 1) << 2
               | (sim_pins.pull_up >> pin & 1) << 3 | (d & 3) << 4 | 1 << 6;
    }
    if (a >= IO_BANK0 && a < IO_BANK0 + 8 * NUM_BANK0_GPIOS) {
        uint pin = (a - IO_BANK0) / 8;
        return (a & 4) ? sim_pins.func[pin] : (sim_pins.in >> pin & 1) << 17;
    }
    if (a >= ADC && a < ADC + 0x14) {
        return sim_adc_reg_read(a - ADC);
    }
    if (a >= PIO0 && a < PIO0 + 0x300000 && (a & 0xfffff) < sizeof(pio_hw_t)) {
        return sim_pio_reg_read((a - PIO0) >> 20, a & 0xfffff);
    }
    switch (a) {
        case SIO + 0x004:
            return sim_pins.in;
        case SIO + 0x010:
            return sio_out;
        case SIO + 0x030:
            return sio_oe;
        case 0x400b0028:    // TIMER0 TIMERAWL
            return (uint32_t)sim_time_us();
        case 0x400b0024:
            return (uint32_t)(sim_time_us() >> 32);
    }
    return 0;
}

static void reg_write(uint32_t a, uint32_t v) {
    if (a >= 0x40000000 && a < 0x60000000) {
        // Atomic aliases: +0x1000 xor, +0x2000 set, +0x3000 clear.
        uint32_t op = a >> 12 & 3;
        a &= ~0x3000u;
        uint32_t old = op ? reg_read(a) : 0;
        v = op == 1 ? old ^ v : op == 2 ? old | v : op == 3 ? old & ~v : v;
    }
    if (a >= PADS_BANK0 + 4 && a < PADS_BANK0 + 4 + 4 * NUM_BANK0_GPIOS) {
        uint pin = (a - PADS_BANK0 - 4) / 4;
        sim_pins.drive[pin] = (v >> 4 & 3) | (v & 1) << 2;
        sim_pins.pull_down = (sim_pins.pull_down & ~(1u << pin)) | (v >> 2 & 1) << pin;
        sim_pins.pull_up = (sim_pins.pull_up & ~(1u << pin)) | (v >> 3 & 1) << pin;
        sim_pins_changed();
        return;
    }
    if (a >= IO_BANK0 && a < IO_BANK0 + 8 * NUM_BANK0_GPIOS && (a & 4)) {
        gpio_set_function((a - IO_BANK0) / 8, v & 0x1f);
        return;
    }
    if (a >= ADC && a < ADC + 0x14) {
        sim_adc_reg_write(a - ADC, v);
        return;
    }
    if (a >= PIO0 && a < PIO0 + 0x300000 && (a & 0xfffff) < sizeof(pio_hw_t)) {
        sim_pio_reg_write((a - PIO0) >> 20, a & 0xfffff, v);
        return;
    }
    switch (a) {
        case SIO + 0x010:
            set_word(&sio_out, v);
            break;
        case SIO + 0x018:
            set_word(&sio_out, sio_out | v);
            break;
        case SIO + 0x020:
            set_word(&sio_out, sio_out & ~v);
            break;
        case SIO + 0x028:
            set_word(&sio_out, sio_out ^ v);
            break;
        case SIO + 0x030:
            set_word(&sio_oe, v);
            break;
        case SIO + 0x038:
            set_word(&sio_oe, sio_oe | v);
            break;
        case SIO + 0x040:
            set_word(&sio_oe, sio_oe & ~v);
            break;
        case SIO + 0x048:
            set_word(&sio_oe, sio_oe ^ v);
            break;
    }
}

// The registers of the PIO are objects of the simulator as well: a buffer made
// from a StateMachine points there.
static uint32_t bus_address(uint32_t a) {
    uint32_t at = a - (uint32_t)(uintptr_t)sim_pio;
    return at < sizeof(sim_pio) ? PIO0 + (at / sizeof(pio_hw_t) << 20) + at % sizeof(pio_hw_t) : a;
}

uint32_t sim_bus_read(uint32_t a, unsigned size) {
    uint32_t v = 0;
    a = bus_address(a);
    if (a >= 1024 && a + size <= __builtin_wasm_memory_size(0) * 65536u) {
        memcpy(&v, (void *)(uintptr_t)a, size);    // the address of a real object
    } else if (a >= 0x10000000 && a + size <= 0x10000000 + PICO_FLASH_SIZE_BYTES) {
        memcpy(&v, sim_flash + (a - 0x10000000), size);
    } else {
        v = reg_read(a & ~3u) >> (8 * (a & 3));
    }
    return size == 4 ? v : v & ((1u << (8 * size)) - 1);
}

void sim_bus_write(uint32_t a, unsigned size, uint32_t v) {
    a = bus_address(a);
    if (a >= 1024 && a + size <= __builtin_wasm_memory_size(0) * 65536u) {
        memcpy((void *)(uintptr_t)a, &v, size);
    } else {
        // A narrow write puts its value on every lane of the bus.
        reg_write(a & ~3u, size == 1 ? v * 0x01010101u : size == 2 ? v * 0x00010001u : v);
    }
}

uint32_t sim_mem_read(uint32_t a, unsigned size) {
    sim_sync();
    return sim_bus_read(a, size);
}

void sim_mem_write(uint32_t a, unsigned size, uint32_t v) {
    sim_sync();
    sim_bus_write(a, size, v);
    sim_pio_flush();
}
