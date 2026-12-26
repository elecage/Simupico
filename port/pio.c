// The PIO blocks: state machines run instruction by instruction, each on its
// own clock, up to the moment the rest of the board has reached. Written from
// chapter 11 of the RP2350 datasheet. Not modelled: the two-cycle input
// synchroniser, and the FIFO modes that turn RX into random-access registers.

#include <math.h>
#include "py/runtime.h"
#include "simsdk.h"
#include "sim_hw.h"

#define NEVER UINT64_MAX
#define SMS (NUM_PIOS * 4)

pio_hw_t sim_pio[NUM_PIOS];

enum { AUTOPUSH = 1 << 16, AUTOPULL = 1 << 17, IN_RIGHT = 1 << 18, OUT_RIGHT = 1 << 19, JOIN_TX = 1 << 30 };
#define JOIN_RX 0x80000000u
enum { RXSTALL = 0, RXUNDER = 8, TXOVER = 16, TXSTALL = 24 };

typedef struct {
    uint32_t d[8];
    uint8_t at, n;
} fifo_t;

typedef struct {
    double start;      // ns; tick `n` is at start + n * period
    double period;
    uint64_t n;        // the next tick
    uint32_t x, y, isr, osr;
    uint8_t isr_n, osr_n;
    uint8_t pc;
    bool exec_valid;   // an instruction from SMx_INSTR, OUT EXEC or MOV EXEC waits
    bool pushing;      // IN is done, its autopush waits for room
    bool irq_wait;     // IRQ WAIT has raised its flag
    bool idle_cycle;   // a delay came before: the background refill had its turn
    uint16_t exec;
    fifo_t tx, rx;
} sm_t;

static sm_t sms[SMS];
static uint32_t enabled;     // one bit per state machine, as the next two
static uint32_t runnable;    // may do something at its next tick
static uint32_t claimed;
static uint32_t used_instr[NUM_PIOS];
static uint32_t pads_out[NUM_PIOS], pads_oe[NUM_PIOS];
static uint8_t irq_flags[NUM_PIOS];

bool sim_pio_pads_changed;
static bool watch_fifos;     // the processor waits for one to move

static void wake(uint32_t which, double now);

static inline sm_t *sm_of(PIO p, uint sm) {
    return &sms[pio_get_index(p) * 4 + sm];
}

static inline double tick(const sm_t *s) {
    return s->start + (double)s->n * s->period;
}

bool sim_pio_active(void) {
    return enabled != 0;
}

uint32_t sim_pio_out(int k) {
    return pads_out[k];
}

uint32_t sim_pio_oe(int k) {
    return pads_oe[k];
}

/* Interrupts --------------------------------------------------------------- */

static uint tx_size(uint32_t shiftctrl) {
    return (shiftctrl & JOIN_RX) ? 0 : (shiftctrl & JOIN_TX) ? 8 : 4;
}

static uint rx_size(uint32_t shiftctrl) {
    return (shiftctrl & JOIN_TX) ? 0 : (shiftctrl & JOIN_RX) ? 8 : 4;
}

static uint32_t raw_irqs(int k) {
    uint32_t r = (uint32_t)irq_flags[k] << 8;
    for (int i = 0; i < 4; ++i) {
        const sm_t *s = &sms[k * 4 + i];
        r |= (uint32_t)(s->rx.n != 0) << i;
        r |= (uint32_t)(s->tx.n < tx_size(sim_pio[k].sm[i].shiftctrl)) << (4 + i);
    }
    return r;
}

// The interrupt lines follow the state: a handler that leaves its cause is
// called again.
bool sim_pio_irq(int k) {
    pio_hw_t *p = &sim_pio[k];
    if (p->irq) {    // write 1 to clear, by the handler
        irq_flags[k] &= ~p->irq;
        p->irq = 0;
        wake(0xfff, sim_hw_time);
    }
    if (!p->inte0) {
        p->ints0 = 0;
        return false;
    }
    p->ints0 = (raw_irqs(k) | p->intf0) & p->inte0;
    return p->ints0 != 0;
}

static void check_irq(int k) {
    if (sim_pio[k].inte0 && sim_pio_irq(k)) {
        sim_irq_raise(PIO0_IRQ_0 + k);
        sim_hw_noticed = true;
    }
}

/* FIFOs -------------------------------------------------------------------- */

static void fifo_put(fifo_t *f, uint32_t v) {
    f->d[(f->at + f->n++) & 7] = v;
}

static uint32_t fifo_get(fifo_t *f) {
    uint32_t v = f->d[f->at];
    f->at = (f->at + 1) & 7;
    --f->n;
    return v;
}

// A state machine that waited looks again at its next tick.
static void wake(uint32_t which, double now) {
    which &= enabled & ~runnable;
    while (which) {
        int i = __builtin_ctz(which);
        which &= which - 1;
        sm_t *s = &sms[i];
        if (tick(s) < now) {
            uint64_t n = (uint64_t)ceil((now - s->start) / s->period);
            s->n = MAX(s->n, n);
        }
        runnable |= 1u << i;
    }
}

static void wake_now(uint32_t which) {
    wake(which, (double)sim_time_ns());
}

void sim_pio_inputs_changed(uint64_t now) {
    wake(0xfff, (double)now);
}

// Data left the TX FIFO or entered the RX FIFO: tell the DMA and whoever waits.
static void moved(int i, bool rx) {
    int k = i >> 2;
    sim_dma_request(k * 8 + (rx ? 4 : 0) + (i & 3));
    if (watch_fifos) {
        sim_hw_noticed = sim_hw_fifo_moved = true;
    }
    check_irq(k);
}

bool sim_pio_tx_room(int i) {
    return sms[i].tx.n < tx_size(sim_pio[i >> 2].sm[i & 3].shiftctrl);
}

bool sim_pio_rx_ready(int i) {
    return sms[i].rx.n != 0;
}

/* Instructions ------------------------------------------------------------- */

static inline uint32_t rotl(uint32_t v, uint n) {
    n &= 31;
    return n ? v << n | v >> (32 - n) : v;
}

static inline uint32_t rotr(uint32_t v, uint n) {
    return rotl(v, (32 - n) & 31);
}

static void set_pads(int k, uint32_t *pads, uint32_t mask, uint32_t value) {
    uint32_t now = (*pads & ~mask) | (value & mask);
    if (now != *pads) {
        *pads = now;
        sim_pio_pads_changed = sim_hw_noticed = true;
    }
}

static void write_pins(int k, uint32_t *pads, uint base, uint count, uint32_t value) {
    if (count) {
        uint32_t mask = count >= 32 ? ~0u : (1u << count) - 1;
        set_pads(k, pads, rotl(mask, base), rotl(value, base));
    }
}

static uint32_t reverse_bits(uint32_t v) {
    return __builtin_bitreverse32(v);
}

// The flag an IRQ or WAIT IRQ instruction means, as k * 8 + n.
static uint irq_index(int i, uint field) {
    uint n = field & 7, mode = field >> 3 & 3, k = i >> 2;
    switch (mode) {
        case 1:
            k = (k + NUM_PIOS - 1) % NUM_PIOS;
            break;
        case 2:
            n = (n & 4) | ((n + (i & 3)) & 3);
            break;
        case 3:
            k = (k + 1) % NUM_PIOS;
            break;
    }
    return k * 8 + n;
}

static void set_irq_flag(uint which, bool on, double now) {
    uint k = which >> 3;
    uint8_t before = irq_flags[k];
    irq_flags[k] = on ? before | 1 << (which & 7) : before & ~(1 << (which & 7));
    if (irq_flags[k] != before) {
        wake(0xfff, now);
        check_irq(k);
    }
}

static inline uint thresh(uint32_t shiftctrl, uint lsb) {
    uint n = shiftctrl >> lsb & 31;
    return n ? n : 32;
}

static bool refill(int i, sm_t *s, uint32_t shift) {
    if (!s->tx.n) {
        return false;
    }
    s->osr = fifo_get(&s->tx);
    s->osr_n = 0;
    moved(i, false);
    return true;
}

// Push the ISR; false if there is no room.
static bool push(int i, sm_t *s, uint32_t shift) {
    if (s->rx.n >= rx_size(shift)) {
        return false;
    }
    fifo_put(&s->rx, s->isr);
    s->isr = 0;
    s->isr_n = 0;
    moved(i, true);
    return true;
}

// Run one instruction of state machine `i`. Returns false if it stalls.
// `taken` tells whether the program counter was set.
static bool execute(int i, uint16_t op, double now, bool *taken) {
    int k = i >> 2;
    sm_t *s = &sms[i];
    pio_hw_t *hw = &sim_pio[k];
    uint32_t shift = hw->sm[i & 3].shiftctrl, execctrl = hw->sm[i & 3].execctrl, pinctrl = hw->sm[i & 3].pinctrl;
    uint arg = op >> 5 & 7, low = op & 31, bits = low ? low : 32;

    // Side-set happens even if the instruction then stalls.
    uint side_n = pinctrl >> 29;
    if (side_n) {
        uint field = op >> 8 & 31;
        bool en = !(execctrl & 1u << 30) || (field & 16);
        uint n = side_n - (execctrl >> 30 & 1);
        if (en) {
            uint32_t v = (field >> (5 - side_n)) & ((1u << n) - 1);
            write_pins(k, (execctrl & 1u << 29) ? &pads_oe[k] : &pads_out[k], pinctrl >> 10 & 31, n, v);
        }
    }

    switch (op >> 13) {
        case 0: {   // JMP
            bool go = true;
            switch (arg) {
                case 1:
                    go = s->x == 0;
                    break;
                case 2:
                    go = s->x-- != 0;
                    break;
                case 3:
                    go = s->y == 0;
                    break;
                case 4:
                    go = s->y-- != 0;
                    break;
                case 5:
                    go = s->x != s->y;
                    break;
                case 6:
                    go = sim_pio_in() >> (execctrl >> 24 & 31) & 1;
                    break;
                case 7:
                    go = s->osr_n < thresh(shift, 25);
                    break;
            }
            if (go) {
                s->pc = low;
                *taken = true;
            }
            return true;
        }
        case 1: {   // WAIT
            bool want = op >> 7 & 1, have;
            switch (op >> 5 & 3) {
                case 0:
                    have = sim_pio_in() >> low & 1;
                    break;
                case 1:
                    have = sim_pio_in() >> (((pinctrl >> 15 & 31) + low) & 31) & 1;
                    break;
                case 2: {
                    uint which = irq_index(i, low);
                    have = irq_flags[which >> 3] >> (which & 7) & 1;
                    if (want && have) {
                        set_irq_flag(which, false, now);
                    }
                    break;
                }
                default:
                    have = sim_pio_in() >> (((execctrl >> 24 & 31) + (low & 3)) & 31) & 1;
                    break;
            }
            return have == want;
        }
        case 2: {   // IN
            if (!s->pushing) {
                uint32_t v = 0;
                switch (arg) {
                    case 0: {
                        uint count = shift & 31;
                        v = rotr(sim_pio_in(), pinctrl >> 15 & 31);
                        v = count ? v & ((1u << count) - 1) : v;
                        break;
                    }
                    case 1:
                        v = s->x;
                        break;
                    case 2:
                        v = s->y;
                        break;
                    case 6:
                        v = s->isr;
                        break;
                    case 7:
                        v = s->osr;
                        break;
                }
                if (bits == 32) {
                    s->isr = v;
                } else if (shift & IN_RIGHT) {
                    s->isr = s->isr >> bits | v << (32 - bits);
                } else {
                    s->isr = s->isr << bits | (v & ((1u << bits) - 1));
                }
                s->isr_n = MIN(32, s->isr_n + bits);
            }
            s->pushing = false;
            if ((shift & AUTOPUSH) && s->isr_n >= thresh(shift, 20) && !push(i, s, shift)) {
                hw->fdebug |= 1u << (RXSTALL + (i & 3));
                s->pushing = true;
                return false;
            }
            return true;
        }
        case 3: {   // OUT
            if ((shift & AUTOPULL) && s->osr_n >= thresh(shift, 25)) {
                if (!refill(i, s, shift)) {
                    hw->fdebug |= 1u << (TXSTALL + (i & 3));
                    return false;
                }
                if (!s->idle_cycle) {
                    runnable |= 1u << i;
                    return false;   // the refill takes this cycle
                }
            }
            uint32_t v;
            if (bits == 32) {
                v = s->osr;
                s->osr = 0;
            } else if (shift & OUT_RIGHT) {
                v = s->osr & ((1u << bits) - 1);
                s->osr >>= bits;
            } else {
                v = s->osr >> (32 - bits);
                s->osr <<= bits;
            }
            s->osr_n = MIN(32, s->osr_n + bits);
            switch (arg) {
                case 0:
                    write_pins(k, &pads_out[k], pinctrl & 31, pinctrl >> 20 & 63, v);
                    break;
                case 1:
                    s->x = v;
                    break;
                case 2:
                    s->y = v;
                    break;
                case 4:
                    write_pins(k, &pads_oe[k], pinctrl & 31, pinctrl >> 20 & 63, v);
                    break;
                case 5:
                    s->pc = v & 31;
                    *taken = true;
                    break;
                case 6:
                    s->isr = v;
                    s->isr_n = bits;
                    break;
                case 7:
                    s->exec = v;
                    s->exec_valid = true;
                    break;
            }
            return true;
        }
        case 4: {   // PUSH, PULL
            bool cond = op >> 6 & 1, block = op >> 5 & 1;
            if (!(op & 0x80)) {
                if (op & 0x10) {
                    return true;   // MOV to the RX registers: not modelled
                }
                if (cond && s->isr_n < thresh(shift, 20)) {
                    return true;
                }
                if (push(i, s, shift)) {
                    return true;
                }
                hw->fdebug |= 1u << (RXSTALL + (i & 3));
                if (!block) {
                    s->isr = 0;
                    s->isr_n = 0;
                }
                return !block;
            }
            if (cond && s->osr_n < thresh(shift, 25)) {
                return true;
            }
            if ((shift & AUTOPULL) && s->osr_n == 0) {
                return true;   // already full
            }
            if (refill(i, s, shift)) {
                return true;
            }
            if (!block) {
                s->osr = s->x;
                s->osr_n = 0;
                return true;
            }
            hw->fdebug |= 1u << (TXSTALL + (i & 3));
            return false;
        }
        case 5: {   // MOV
            uint32_t v = 0;
            switch (op & 7) {
                case 0:
                    v = rotr(sim_pio_in(), pinctrl >> 15 & 31);
                    if (shift & 31) {
                        v &= (1u << (shift & 31)) - 1;
                    }
                    break;
                case 1:
                    v = s->x;
                    break;
                case 2:
                    v = s->y;
                    break;
                case 5: {   // STATUS
                    uint n = execctrl & 31;
                    bool all = false;
                    switch (execctrl >> 5 & 3) {
                        case 0:
                            all = s->tx.n < n;
                            break;
                        case 1:
                            all = s->rx.n < n;
                            break;
                        case 2: {
                            uint from = (k + (n >> 3 == 1 ? NUM_PIOS - 1 : n >> 3 == 2 ? 1 : 0)) % NUM_PIOS;
                            all = irq_flags[from] >> (n & 7) & 1;
                            break;
                        }
                    }
                    v = all ? ~0u : 0;
                    break;
                }
                case 6:
                    v = s->isr;
                    break;
                case 7:
                    v = s->osr;
                    break;
            }
            switch (op >> 3 & 3) {
                case 1:
                    v = ~v;
                    break;
                case 2:
                    v = reverse_bits(v);
                    break;
            }
            switch (arg) {
                case 0:
                    write_pins(k, &pads_out[k], pinctrl & 31, pinctrl >> 20 & 63, v);
                    break;
                case 1:
                    s->x = v;
                    break;
                case 2:
                    s->y = v;
                    break;
                case 3:
                    write_pins(k, &pads_oe[k], pinctrl & 31, pinctrl >> 20 & 63, v);
                    break;
                case 4:
                    s->exec = v;
                    s->exec_valid = true;
                    break;
                case 5:
                    s->pc = v & 31;
                    *taken = true;
                    break;
                case 6:
                    s->isr = v;
                    s->isr_n = 0;
                    break;
                case 7:
                    s->osr = v;
                    s->osr_n = 0;
                    break;
            }
            return true;
        }
        case 6: {   // IRQ
            uint which = irq_index(i, low);
            if (op & 0x40) {
                set_irq_flag(which, false, now);
                return true;
            }
            if (!s->irq_wait) {
                set_irq_flag(which, true, now);
                if (op & 0x20) {
                    s->irq_wait = true;
                    return false;
                }
                return true;
            }
            if (irq_flags[which >> 3] >> (which & 7) & 1) {
                return false;
            }
            s->irq_wait = false;
            return true;
        }
        default:    // SET
            switch (arg) {
                case 0:
                    write_pins(k, &pads_out[k], pinctrl >> 5 & 31, pinctrl >> 26 & 7, low);
                    break;
                case 1:
                    s->x = low;
                    break;
                case 2:
                    s->y = low;
                    break;
                case 4:
                    write_pins(k, &pads_oe[k], pinctrl >> 5 & 31, pinctrl >> 26 & 7, low);
                    break;
            }
            return true;
    }
}

// Cycles after an instruction: what side-set leaves of the delay field.
static inline uint delay_of(uint16_t op, uint32_t pinctrl) {
    return (op >> 8 & 31) & (31 >> (pinctrl >> 29));
}

// One tick of state machine `i`, which is enabled and may go on.
static void step(int i, double limit) {
    sm_t *s = &sms[i];
    pio_hw_t *hw = &sim_pio[i >> 2];
    uint32_t pinctrl = hw->sm[i & 3].pinctrl, shift = hw->sm[i & 3].shiftctrl;
    double now = tick(s);
    bool forced = s->exec_valid;
    uint16_t op = forced ? s->exec : hw->instr_mem[s->pc];

    // A counting loop of one instruction: go through its turns at once.
    if (!forced && !(pinctrl >> 29) && (op & 0xe0ff) == ((op & 0xe0) | s->pc) && ((op & 0xe0) == 0x40 || (op & 0xe0) == 0x80)) {
        uint32_t *count = (op & 0xe0) == 0x40 ? &s->x : &s->y;
        uint32_t cycles = 1 + delay_of(op, pinctrl);
        double turns = floor((limit - now) / (s->period * cycles));
        if (*count > 1 && turns > 1) {
            uint32_t skip = turns >= *count ? *count - 1 : (uint32_t)turns - 1;
            *count -= skip;
            s->n += (uint64_t)skip * cycles;
            now = tick(s);
        }
    }

    s->exec_valid = false;
    sim_hw_time = now;
    bool taken = false;
    runnable &= ~(1u << i);
    if (!execute(i, op, now, &taken)) {
        // Look again at the next tick, or when something has changed.
        if (forced) {
            s->exec = op;
            s->exec_valid = true;
        }
        s->n += 1;
        s->idle_cycle = false;
        return;
    }
    runnable |= 1u << i;
    if (!forced && !taken) {
        uint32_t execctrl = hw->sm[i & 3].execctrl;
        s->pc = s->pc == (execctrl >> 12 & 31) ? execctrl >> 7 & 31 : (s->pc + 1) & 31;
    }
    // OUT EXEC and MOV EXEC have no delay of their own.
    uint delay = s->exec_valid ? 0 : delay_of(op, pinctrl);
    s->n += 1 + delay;
    s->idle_cycle = delay > 0 || (op >> 13) != 3;
    if ((shift & AUTOPULL) && s->osr_n >= thresh(shift, 25)) {
        refill(i, s, shift);
    }
}

/* The run ------------------------------------------------------------------ */

uint64_t sim_pio_run(uint64_t limit) {
    sim_hw_noticed = false;
    double end = (double)limit;
    while (runnable) {
        int best = -1;
        double t = INFINITY, second = end;
        for (uint32_t left = runnable; left; left &= left - 1) {
            int i = __builtin_ctz(left);
            double u = tick(&sms[i]);
            if (u < t) {
                second = MIN(second, t);
                t = u;
                best = i;
            } else {
                second = MIN(second, u);
            }
        }
        if (t > end) {
            break;
        }
        uint32_t others = runnable & ~(1u << best);
        sm_t *s = &sms[best];
        do {
            step(best, second);
            if (sim_hw_noticed) {
                return (uint64_t)sim_hw_time;
            }
            t = tick(s);
        } while (runnable == (others | 1u << best) && t <= second);
    }
    return NEVER;
}

uint64_t sim_pio_next(void) {
    double t = INFINITY;
    for (uint32_t left = runnable; left; left &= left - 1) {
        t = MIN(t, tick(&sms[__builtin_ctz(left)]));
    }
    return t == INFINITY ? NEVER : (uint64_t)t;
}

// GPIOs that a running program looks at.
uint32_t sim_pio_watches(void) {
    uint32_t mask = 0;
    for (uint32_t left = enabled; left; left &= left - 1) {
        int i = __builtin_ctz(left);
        const pio_hw_t *hw = &sim_pio[i >> 2];
        uint32_t execctrl = hw->sm[i & 3].execctrl;
        uint base = hw->sm[i & 3].pinctrl >> 15 & 31, jmp = execctrl >> 24 & 31;
        for (int a = 0; a < 32; ++a) {
            if (!(used_instr[i >> 2] >> a & 1)) {
                continue;
            }
            uint16_t op = hw->instr_mem[a];
            uint low = op & 31;
            if ((op & 0xe0e0) == 0x4000) {
                mask |= rotl(low ? (1u << low) - 1 : ~0u, base);
            } else if ((op & 0xe060) == 0x2000) {
                mask |= 1u << low;
            } else if ((op & 0xe060) == 0x2020) {
                mask |= 1u << ((base + low) & 31);
            } else if ((op & 0xe060) == 0x2060 || (op & 0xe0e0) == 0x00c0) {
                mask |= 1u << jmp;
            } else if ((op & 0xe007) == 0xa000) {
                mask = ~0u;
            }
        }
    }
    return mask;
}

/* Clocks ------------------------------------------------------------------- */

static double period_of(int i) {
    uint32_t div = sim_pio[i >> 2].sm[i & 3].clkdiv >> 8;
    if (div < 256) {
        div += 65536 * 256;   // an integer part of 0 means 65536
    }
    return div / 256.0 * 1e9 / clock_get_hz(clk_sys);
}

static void set_period(int i, double now) {
    sm_t *s = &sms[i];
    double p = period_of(i);
    if (p != s->period) {
        s->start = s->period ? MAX(tick(s), now) : now;
        s->n = 0;
        s->period = p;
    }
}

void sim_pio_clock_changed(void) {
    for (int i = 0; i < SMS; ++i) {
        set_period(i, (double)sim_time_ns());
    }
}

/* The SDK ------------------------------------------------------------------ */

int pio_add_program(PIO p, const struct pio_program *prog) {
    int k = pio_get_index(p);
    uint32_t mask = prog->length >= 32 ? ~0u : (1u << prog->length) - 1;
    for (int at = 32 - prog->length; at >= 0; --at) {
        if (!(used_instr[k] & mask << at)) {
            for (uint j = 0; j < prog->length; ++j) {
                uint16_t op = prog->instructions[j];
                p->instr_mem[at + j] = (op >> 13) == 0 ? op + at : op;
            }
            used_instr[k] |= mask << at;
            return at;
        }
    }
    return -1;
}

bool pio_can_add_program(PIO p, const struct pio_program *prog) {
    int k = pio_get_index(p);
    if (prog->length > 32) {
        return false;
    }
    uint32_t mask = prog->length >= 32 ? ~0u : (1u << prog->length) - 1;
    for (int at = 32 - prog->length; at >= 0; --at) {
        if (!(used_instr[k] & mask << at)) {
            return true;
        }
    }
    return false;
}

void pio_remove_program(PIO p, const struct pio_program *prog, uint offset) {
    sim_sync();
    for (uint j = offset; j < offset + prog->length && j < 32; ++j) {
        p->instr_mem[j] = j;   // a jump to itself, as the SDK leaves behind
        used_instr[pio_get_index(p)] &= ~(1u << j);
    }
}

bool pio_sm_is_claimed(PIO p, uint sm) {
    return claimed >> (pio_get_index(p) * 4 + sm) & 1;
}

void pio_sm_claim(PIO p, uint sm) {
    claimed |= 1u << (pio_get_index(p) * 4 + sm);
}

void pio_sm_unclaim(PIO p, uint sm) {
    claimed &= ~(1u << (pio_get_index(p) * 4 + sm));
}

static void changed(void) {
    sim_hw_noticed = false;
    sim_pio_flush();
}

void pio_sm_set_enabled(PIO p, uint sm, bool on) {
    sim_sync();
    int i = pio_get_index(p) * 4 + sm;
    uint32_t bit = 1u << i;
    p->ctrl = on ? p->ctrl | 1u << sm : p->ctrl & ~(1u << sm);
    if (on && !(enabled & bit)) {
        set_period(i, (double)sim_time_ns());
        enabled |= bit;
        wake_now(bit);
    } else if (!on) {
        enabled &= ~bit;
        runnable &= ~bit;
    }
    sim_ops_due = 0;
}

void pio_sm_restart(PIO p, uint sm) {
    sim_sync();
    sm_t *s = sm_of(p, sm);
    s->isr = 0;
    s->isr_n = 0;
    s->osr_n = 32;
    s->exec_valid = s->pushing = s->irq_wait = false;
    wake_now(1u << (s - sms));
}

static void clear_fifos(sm_t *s) {
    s->tx.n = s->rx.n = 0;
}

void pio_sm_set_config(PIO p, uint sm, const pio_sm_config *c) {
    sim_sync();
    int i = pio_get_index(p) * 4 + sm;
    if ((p->sm[sm].shiftctrl ^ c->shiftctrl) & (JOIN_TX | JOIN_RX)) {
        clear_fifos(&sms[i]);
    }
    p->sm[sm].clkdiv = c->clkdiv;
    p->sm[sm].execctrl = c->execctrl;
    p->sm[sm].shiftctrl = c->shiftctrl;
    p->sm[sm].pinctrl = c->pinctrl;
    set_period(i, (double)sim_time_ns());
    wake_now(1u << i);
}

void pio_sm_init(PIO p, uint sm, uint pc, const pio_sm_config *c) {
    pio_sm_set_enabled(p, sm, false);
    if (c) {
        pio_sm_set_config(p, sm, c);
    }
    clear_fifos(sm_of(p, sm));
    p->fdebug &= ~(0x01010101u << sm);
    pio_sm_restart(p, sm);
    pio_sm_exec(p, sm, pio_encode_jmp(pc));
}

// An instruction written to SMx_INSTR runs at once, also while the state
// machine is stopped or waits. If it stalls it is kept until it can go on.
void pio_sm_exec(PIO p, uint sm, uint instr) {
    sim_sync();
    int i = pio_get_index(p) * 4 + sm;
    sm_t *s = &sms[i];
    bool taken = false;
    s->exec_valid = s->pushing = s->irq_wait = false;
    s->idle_cycle = true;
    if (!execute(i, instr, (double)sim_time_ns(), &taken)) {
        s->exec = instr;
        s->exec_valid = true;
    }
    wake_now(1u << i);
    changed();
}

void pio_sm_set_pins_with_mask(PIO p, uint sm, uint32_t values, uint32_t mask) {
    (void)sm;
    sim_sync();
    set_pads(pio_get_index(p), &pads_out[pio_get_index(p)], mask, values);
    changed();
}

void pio_sm_set_pindirs_with_mask(PIO p, uint sm, uint32_t dirs, uint32_t mask) {
    (void)sm;
    sim_sync();
    set_pads(pio_get_index(p), &pads_oe[pio_get_index(p)], mask, dirs);
    changed();
}

uint pio_sm_get_rx_fifo_level(PIO p, uint sm) {
    sim_sync();
    return sm_of(p, sm)->rx.n;
}

uint pio_sm_get_tx_fifo_level(PIO p, uint sm) {
    sim_sync();
    return sm_of(p, sm)->tx.n;
}

// StateMachine.get() and put() ask these over and over. Waiting for the FIFO
// here instead lets a sleeping processor cost nothing.
static void wait_fifo(void) {
    watch_fifos = true;
    sim_wait_until_ns(sim_time_ns() + 1000000);
    watch_fifos = false;
}

bool pio_sm_is_rx_fifo_empty(PIO p, uint sm) {
    sim_sync();
    if (!sm_of(p, sm)->rx.n) {
        wait_fifo();
    }
    return !sm_of(p, sm)->rx.n;
}

bool pio_sm_is_tx_fifo_full(PIO p, uint sm) {
    int i = pio_get_index(p) * 4 + sm;
    sim_sync();
    if (!sim_pio_tx_room(i)) {
        wait_fifo();
    }
    return !sim_pio_tx_room(i);
}

uint32_t pio_sm_get(PIO p, uint sm) {
    sim_sync();
    int i = pio_get_index(p) * 4 + sm;
    if (!sms[i].rx.n) {
        p->fdebug |= 1u << (RXUNDER + sm);
        return 0;
    }
    uint32_t v = fifo_get(&sms[i].rx);
    wake_now(1u << i);
    sim_ops_due = 0;
    return v;
}

void pio_sm_put(PIO p, uint sm, uint32_t v) {
    sim_sync();
    int i = pio_get_index(p) * 4 + sm;
    if (!sim_pio_tx_room(i)) {
        p->fdebug |= 1u << (TXOVER + sm);
        return;
    }
    fifo_put(&sms[i].tx, v);
    wake_now(1u << i);
    sim_ops_due = 0;
}

/* DMA: at the moment it is asked, without bringing the clock along ---------- */

uint32_t sim_pio_dma_get(int i) {
    if (!sms[i].rx.n) {
        return 0;
    }
    uint32_t v = fifo_get(&sms[i].rx);
    wake(1u << i, sim_hw_time);
    return v;
}

void sim_pio_dma_put(int i, uint32_t v) {
    if (sim_pio_tx_room(i)) {
        fifo_put(&sms[i].tx, v);
        wake(1u << i, sim_hw_time);
    } else {
        sim_pio[i >> 2].fdebug |= 1u << (TXOVER + (i & 3));
    }
}

/* Registers by address ------------------------------------------------------ */

uint32_t sim_pio_reg_read(int k, uint32_t off) {
    pio_hw_t *p = &sim_pio[k];
    if (off >= 0x20 && off < 0x30) {
        return sim_pio_dma_get(k * 4 + (off - 0x20) / 4);
    }
    uint32_t v = 0;
    switch (off) {
        case 0x04:
            for (int i = 0; i < 4; ++i) {
                const sm_t *s = &sms[k * 4 + i];
                uint32_t sh = p->sm[i].shiftctrl;
                v |= (uint32_t)(s->rx.n >= rx_size(sh)) << i | (uint32_t)(s->rx.n == 0) << (8 + i)
                    | (uint32_t)(s->tx.n >= tx_size(sh)) << (16 + i) | (uint32_t)(s->tx.n == 0) << (24 + i);
            }
            return v;
        case 0x0c:
            for (int i = 0; i < 4; ++i) {
                v |= (uint32_t)(sms[k * 4 + i].tx.n & 15) << (8 * i) | (uint32_t)(sms[k * 4 + i].rx.n & 15) << (8 * i + 4);
            }
            return v;
        case 0x30:
            return irq_flags[k];
        case 0x3c:
            return pads_out[k];
        case 0x40:
            return pads_oe[k];
        case 0x44:
            return 1u << 28 | 32u << 16 | 4u << 8 | 4;   // version 1, 32 instructions, 4 machines, FIFOs of 4
        case 0x16c:
            return raw_irqs(k);
        case 0x178:
            sim_pio_irq(k);
            return p->ints0;
    }
    if (off >= 0x48 && off < 0xc8) {
        return 0;   // the instruction memory is write-only
    }
    if (off >= 0xc8 && off < 0x128) {
        int i = (off - 0xc8) / 24;
        const sm_t *s = &sms[k * 4 + i];
        switch ((off - 0xc8) % 24) {
            case 4:
                return p->sm[i].execctrl | (uint32_t)s->exec_valid << 31;
            case 12:
                return s->pc;
            case 16:
                return s->exec_valid ? s->exec : p->instr_mem[s->pc];
        }
    }
    return off < sizeof(pio_hw_t) ? ((uint32_t *)p)[off / 4] : 0;
}

void sim_pio_reg_write(int k, uint32_t off, uint32_t v) {
    pio_hw_t *p = &sim_pio[k];
    if (off >= 0x10 && off < 0x20) {
        sim_pio_dma_put(k * 4 + (off - 0x10) / 4, v);
        sim_ops_due = 0;
        return;
    }
    switch (off) {
        case 0x00:
            for (int i = 0; i < 4; ++i) {
                if (v >> (4 + i) & 1) {
                    pio_sm_restart(p, i);
                }
                pio_sm_set_enabled(p, i, v >> i & 1);
            }
            return;
        case 0x08:
            p->fdebug &= ~v;
            return;
        case 0x30:
            irq_flags[k] &= ~v;
            wake_now(0xfff);
            sim_ops_due = 0;
            return;
        case 0x34:
            irq_flags[k] |= v;
            wake_now(0xfff);
            check_irq(k);
            return;
        case 0x170:
            p->inte0 = v;
            check_irq(k);
            return;
        case 0x174:
            p->intf0 = v;
            check_irq(k);
            return;
    }
    if (off >= 0x48 && off < 0xc8) {
        p->instr_mem[(off - 0x48) / 4] = v & 0xffff;
        used_instr[k] |= 1u << ((off - 0x48) / 4);
        return;
    }
    if (off >= 0xc8 && off < 0x128) {
        int i = (off - 0xc8) / 24;
        pio_sm_config c = {p->sm[i].clkdiv, p->sm[i].execctrl, p->sm[i].shiftctrl, p->sm[i].pinctrl};
        switch ((off - 0xc8) % 24) {
            case 0:
                c.clkdiv = v;
                break;
            case 4:
                c.execctrl = v;
                break;
            case 8:
                c.shiftctrl = v;
                break;
            case 16:
                pio_sm_exec(p, i, v & 0xffff);
                return;
            case 20:
                c.pinctrl = v;
                break;
        }
        pio_sm_set_config(p, i, &c);
    }
}
