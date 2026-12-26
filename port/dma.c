// The DMA controller and the ADC's FIFO. Transfers paced by a FIFO happen the
// moment it has data or room; unpaced ones all at the start, though the channel
// stays busy for a clock cycle each.

#include <math.h>
#include "py/runtime.h"
#include "simsdk.h"
#include "sim_hw.h"

#define NEVER UINT64_MAX

sim_dma_hw_t sim_dma;

typedef struct {
    bool busy;
    uint32_t reload;   // TRANS_COUNT as last written
    double done_at;    // end of an unpaced transfer, or 0
    double next;       // next beat of a DMA timer
} channel_t;

static channel_t channels[NUM_DMA_CHANNELS];
static uint32_t claimed, timers_claimed;

enum { DREQ_ADC = 48, DREQ_TIMER0 = 59, DREQ_FORCE = 63 };
enum { MODE_TRIGGER_SELF = 1, MODE_ENDLESS = 15 };

static void start(uint ch);

/* Moving data -------------------------------------------------------------- */

static uint32_t treq_of(uint ch) {
    return sim_dma.ch[ch].al1_ctrl >> DMA_CH0_CTRL_TRIG_TREQ_SEL_LSB & 63;
}

static uint32_t advance(uint32_t addr, uint32_t ctrl, bool write) {
    uint size = 1u << (ctrl >> DMA_CH0_CTRL_TRIG_DATA_SIZE_LSB & 3);
    uint inc = ctrl >> (write ? DMA_CH0_CTRL_TRIG_INCR_WRITE_LSB : DMA_CH0_CTRL_TRIG_INCR_READ_LSB) & 3;
    int32_t by = inc == 1 ? (int32_t)size : inc == 3 ? -(int32_t)size : inc == 2 ? 2 * (int32_t)size : 0;
    uint32_t to = addr + by;
    uint ring = ctrl >> DMA_CH0_CTRL_TRIG_RING_SIZE_LSB & 15;
    if (ring && (ctrl >> DMA_CH0_CTRL_TRIG_RING_SEL_LSB & 1) == write) {
        uint32_t mask = (1u << ring) - 1;
        to = (addr & ~mask) | (to & mask);
    }
    return to;
}

static void move_one(uint ch) {
    dma_channel_hw_t *r = &sim_dma.ch[ch];
    uint32_t ctrl = r->al1_ctrl;
    uint size = 1u << (ctrl >> DMA_CH0_CTRL_TRIG_DATA_SIZE_LSB & 3);
    uint32_t v = sim_bus_read(r->read_addr, size);
    if (ctrl >> DMA_CH0_CTRL_TRIG_BSWAP_LSB & 1) {
        v = size == 2 ? __builtin_bswap16(v) : size == 4 ? __builtin_bswap32(v) : v;
    }
    sim_bus_write(r->write_addr, size, v);
    r->read_addr = advance(r->read_addr, ctrl, false);
    r->write_addr = advance(r->write_addr, ctrl, true);
    if (channels[ch].reload >> 28 != MODE_ENDLESS) {
        --r->transfer_count;
    }
}

static void raise(uint ch) {
    sim_dma.intr |= 1u << ch;
    if (sim_dma_irq()) {
        sim_irq_raise(DMA_IRQ_0);
    }
}

static void finish(uint ch) {
    dma_channel_hw_t *r = &sim_dma.ch[ch];
    channels[ch].busy = false;
    channels[ch].done_at = 0;
    sim_hw_noticed = true;
    if (!(r->al1_ctrl >> DMA_CH0_CTRL_TRIG_IRQ_QUIET_LSB & 1)) {
        raise(ch);
    }
    uint to = r->al1_ctrl >> DMA_CH0_CTRL_TRIG_CHAIN_TO_LSB & 15;
    if (channels[ch].reload >> 28 == MODE_TRIGGER_SELF) {
        start(ch);
    } else if (to != ch) {
        start(to);
    }
}

static bool ready(uint32_t treq) {
    if (treq < 24) {
        uint sm = treq / 8 * 4 + treq % 4;
        return treq & 4 ? sim_pio_rx_ready(sm) : sim_pio_tx_room(sm);
    }
    if (treq == DREQ_ADC) {
        uint32_t fcs = sim_adc_reg_read(0x08);
        uint32_t level = fcs >> 16 & 15, thresh = fcs >> 24 & 15;
        return (fcs & 8) && level && level >= thresh;
    }
    return false;
}

static void feed(uint ch) {
    uint32_t treq = treq_of(ch);
    while (channels[ch].busy && ready(treq)) {
        move_one(ch);
        if (sim_dma.ch[ch].transfer_count == 0) {
            finish(ch);
        }
    }
}

void sim_dma_request(uint dreq) {
    static bool inside;
    if (inside) {
        return;   // feed() is already looking
    }
    inside = true;
    for (uint ch = 0; ch < NUM_DMA_CHANNELS; ++ch) {
        if (channels[ch].busy && treq_of(ch) == dreq) {
            feed(ch);
        }
    }
    inside = false;
}

// Time between the beats of a DMA timer.
static double beat(uint32_t treq) {
    uint32_t reg = sim_dma.timer[treq - DREQ_TIMER0], x = reg >> 16, y = reg & 0xffff;
    return x ? 1e9 / clock_get_hz(clk_sys) * y / x : INFINITY;
}

static void start(uint ch) {
    dma_channel_hw_t *r = &sim_dma.ch[ch];
    channel_t *c = &channels[ch];
    if (c->busy || !(r->al1_ctrl & 1)) {
        return;
    }
    r->transfer_count = c->reload >> 28 == MODE_ENDLESS ? 1 : c->reload & 0x0fffffff;
    if (!r->transfer_count) {
        return;
    }
    c->busy = true;
    uint32_t treq = treq_of(ch);
    if (treq == DREQ_FORCE) {
        c->done_at = sim_hw_time + r->transfer_count * 1e9 / clock_get_hz(clk_sys);
        while (r->transfer_count) {
            move_one(ch);
        }
    } else if (treq >= DREQ_TIMER0) {
        c->next = sim_hw_time + beat(treq);
    } else {
        feed(ch);
    }
}

uint64_t sim_dma_next(void) {
    extern double sim_adc_next;
    double t = sim_adc_next;
    for (uint ch = 0; ch < NUM_DMA_CHANNELS; ++ch) {
        if (channels[ch].busy) {
            uint32_t treq = treq_of(ch);
            if (channels[ch].done_at) {
                t = MIN(t, channels[ch].done_at);
            } else if (treq >= DREQ_TIMER0 && treq < DREQ_FORCE) {
                t = MIN(t, channels[ch].next);
            }
        }
    }
    return t == INFINITY ? NEVER : (uint64_t)ceil(t);
}

/* The SDK ------------------------------------------------------------------ */

static void ask(void) {
    sim_sync();
    sim_ops_due = 0;
}

// Triggers from the processor. What cannot be paced here is refused rather
// than left waiting for ever.
static void trigger(uint ch) {
    uint32_t treq = treq_of(ch);
    if (sim_dma.ch[ch].al1_ctrl & 1) {
        if (treq >= 24 && treq != DREQ_ADC && treq < DREQ_TIMER0) {
            mp_raise_msg_varg(&mp_type_NotImplementedError, MP_ERROR_TEXT("simulator: DMA paced by request %u"), (uint)treq);
        }
        if (treq == DREQ_FORCE && channels[ch].reload >> 28 == MODE_ENDLESS) {
            mp_raise_NotImplementedError(MP_ERROR_TEXT("simulator: endless DMA without pacing"));
        }
    }
    start(ch);
}

int dma_claim_unused_channel(bool required) {
    (void)required;
    for (int ch = 0; ch < NUM_DMA_CHANNELS; ++ch) {
        if (!(claimed >> ch & 1)) {
            claimed |= 1u << ch;
            return ch;
        }
    }
    return -1;
}

void dma_channel_unclaim(uint ch) {
    claimed &= ~(1u << ch);
}

dma_channel_hw_t *dma_channel_hw_addr(uint ch) {
    ask();
    dma_channel_hw_t *r = &sim_dma.ch[ch];
    r->al1_ctrl = (r->al1_ctrl & ~(1u << DMA_CH0_CTRL_TRIG_BUSY_LSB)) | (uint32_t)channels[ch].busy << DMA_CH0_CTRL_TRIG_BUSY_LSB;
    r->ctrl_trig = r->al1_ctrl;
    return r;
}

void dma_channel_set_read_addr(uint ch, const volatile void *addr, bool go) {
    ask();
    sim_dma.ch[ch].read_addr = (uint32_t)(uintptr_t)addr;
    if (go) {
        trigger(ch);
    }
}

void dma_channel_set_write_addr(uint ch, volatile void *addr, bool go) {
    ask();
    sim_dma.ch[ch].write_addr = (uint32_t)(uintptr_t)addr;
    if (go) {
        trigger(ch);
    }
}

void dma_channel_set_trans_count(uint ch, uint32_t count, bool go) {
    ask();
    channels[ch].reload = count;
    if (!channels[ch].busy) {
        sim_dma.ch[ch].transfer_count = count;
    }
    if (go) {
        trigger(ch);
    }
}

void dma_channel_set_config(uint ch, const dma_channel_config *config, bool go) {
    ask();
    sim_dma.ch[ch].al1_ctrl = config->ctrl;
    if (go) {
        trigger(ch);
    }
}

void dma_channel_configure(uint ch, const dma_channel_config *config, volatile void *write, const volatile void *read, uint32_t count, bool go) {
    dma_channel_set_read_addr(ch, read, false);
    dma_channel_set_write_addr(ch, write, false);
    dma_channel_set_trans_count(ch, count, false);
    dma_channel_set_config(ch, config, go);
}

void dma_channel_start(uint ch) {
    ask();
    trigger(ch);
}

void dma_channel_abort(uint ch) {
    ask();
    channels[ch].busy = false;
    channels[ch].done_at = 0;
}

bool dma_channel_is_busy(uint ch) {
    ++sim_ops;     // programs wait by asking
    ask();
    return channels[ch].busy;
}

void dma_channel_set_irq0_enabled(uint ch, bool on) {
    sim_dma.inte0 = on ? sim_dma.inte0 | 1u << ch : sim_dma.inte0 & ~(1u << ch);
}

void dma_channel_acknowledge_irq0(uint ch) {
    sim_dma.intr &= ~(1u << ch);
    sim_dma_irq();
}

bool sim_dma_irq(void) {
    sim_dma.ints0 = sim_dma.intr & sim_dma.inte0;
    return sim_dma.ints0 != 0;
}

bool dma_timer_is_claimed(uint t) {
    return timers_claimed >> t & 1;
}

void dma_timer_claim(uint t) {
    timers_claimed |= 1u << t;
}

void dma_timer_unclaim(uint t) {
    timers_claimed &= ~(1u << t);
}

int dma_claim_unused_timer(bool required) {
    (void)required;
    for (int t = 0; t < 4; ++t) {
        if (!dma_timer_is_claimed(t)) {
            dma_timer_claim(t);
            return t;
        }
    }
    return -1;
}

void dma_timer_set_fraction(uint t, uint16_t x, uint16_t y) {
    ask();
    sim_dma.timer[t] = (uint32_t)x << DMA_TIMER0_X_LSB | (uint32_t)y << DMA_TIMER0_Y_LSB;
}

/* The ADC's registers -------------------------------------------------------- */

sim_adc_t sim_adc;
double sim_adc_next = INFINITY;    // end of the conversion under way
static uint32_t adc_fcs, adc_div, adc_result;
static uint16_t adc_fifo[8];
static uint adc_level;

enum { CS_EN = 1, CS_ONCE = 4, CS_MANY = 8, FCS_EN = 1, FCS_SHIFT = 2, FCS_UNDER = 1 << 10, FCS_OVER = 1 << 11 };
#define ADC_CONVERSION_NS 2000.0   // 96 cycles of its 48 MHz clock

static double adc_period(void) {
    double cycles = 1 + adc_div / 256.0;
    return MAX(cycles * 1e9 / 48e6, ADC_CONVERSION_NS);
}

static void adc_done(void) {
    uint channel = sim_adc.cs >> 12 & 15;
    adc_result = sim_adc_convert(channel);
    if (adc_fcs & FCS_EN) {
        if (adc_level < 8) {
            adc_fifo[adc_level++] = (adc_fcs & FCS_SHIFT) ? adc_result >> 4 : adc_result;
        } else {
            adc_fcs |= FCS_OVER;
        }
    }
    uint32_t robin = sim_adc.cs >> 16 & 0x1ff;
    if (robin) {
        do {
            channel = (channel + 1) % 9;
        } while (!(robin >> channel & 1));
        sim_adc.cs = (sim_adc.cs & ~0xf000u) | channel << 12;
    }
    sim_adc_next = (sim_adc.cs & CS_MANY) ? sim_adc_next + adc_period() : INFINITY;
    sim_dma_request(DREQ_ADC);
}

uint32_t sim_adc_reg_read(uint32_t off) {
    switch (off) {
        case 0x00:
            return sim_adc.cs | (uint32_t)(sim_adc_next == INFINITY) << 8;
        case 0x04:
            return adc_result;
        case 0x08:
            return adc_fcs | (uint32_t)(adc_level == 0) << 8 | (uint32_t)(adc_level == 8) << 9 | adc_level << 16;
        case 0x0c: {
            if (!adc_level) {
                adc_fcs |= FCS_UNDER;
                return 0;
            }
            uint32_t v = adc_fifo[0];
            memmove(adc_fifo, adc_fifo + 1, --adc_level * sizeof(adc_fifo[0]));
            return v;
        }
        case 0x10:
            return adc_div;
    }
    return 0;
}

void sim_adc_reg_write(uint32_t off, uint32_t v) {
    switch (off) {
        case 0x00: {
            bool many = v & CS_MANY, was = sim_adc.cs & CS_MANY;
            sim_adc.cs = v & 0x01fff00bu;
            if (!(v & CS_EN)) {
                sim_adc_next = INFINITY;
            } else if ((v & CS_ONCE) || (many && !was)) {
                sim_adc_next = sim_hw_time + ADC_CONVERSION_NS;
            } else if (!many && was) {
                sim_adc_next = INFINITY;
            }
            sim_ops_due = 0;
            break;
        }
        case 0x08:
            adc_fcs = (adc_fcs & ~(v & (FCS_UNDER | FCS_OVER)) & (FCS_UNDER | FCS_OVER)) | (v & 0x0f00000fu);
            break;
        case 0x10:
            adc_div = v & 0xffffff;
            break;
    }
}

/* The run ------------------------------------------------------------------ */

void sim_dma_run(uint64_t now) {
    if (sim_adc_next <= (double)now) {
        adc_done();
    }
    for (uint ch = 0; ch < NUM_DMA_CHANNELS; ++ch) {
        channel_t *c = &channels[ch];
        if (!c->busy) {
            continue;
        }
        uint32_t treq = treq_of(ch);
        if (c->done_at) {
            if (c->done_at <= (double)now) {
                finish(ch);
            }
        } else if (treq >= DREQ_TIMER0 && treq < DREQ_FORCE && c->next <= (double)now) {
            move_one(ch);
            c->next += beat(treq);
            if (sim_dma.ch[ch].transfer_count == 0) {
                finish(ch);
            }
        }
    }
}
