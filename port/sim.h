// Virtual time and the seam between MicroPython and the board model.
#ifndef SIMUPICO_SIM_H
#define SIMUPICO_SIM_H

#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>

// The VM adds one per bytecode (patches/vm-ops.patch). Folding the count into
// the clock is what makes a busy loop take time.
extern uint32_t sim_ops;
// Bytecodes left before something is due; see sim_poll().
extern uint32_t sim_ops_due;
// When the other core has to go on; never while there is only one.
extern uint32_t sim_turn_due;
void sim_turn(void);

// Called from the VM at every loop iteration and return.
static inline void sim_poll(void) {
    extern void sim_service(void);
    if (sim_ops >= sim_ops_due) {
        sim_service();
    }
}

uint64_t sim_time_ns(void);
uint64_t sim_time_us(void);
// Spend time inside a C function: a transfer, a busy wait. Interrupts run.
void sim_spend_ns(uint64_t ns);
// Sleep until something happens or the time is reached.
void sim_wait_until_ns(uint64_t t);
extern uint32_t sim_wake_pins;

uint32_t sim_irq_disable(void);
void sim_irq_restore(uint32_t state);

void sim_pins_changed(void);
void sim_reset_hw(void);
bool sim_stop_requested(void);

// machine.mem8/16/32 and the registers behind them.
uint32_t sim_mem_read(uint32_t addr, unsigned size);
void sim_mem_write(uint32_t addr, unsigned size, uint32_t value);
// The same from a DMA transfer, at the moment the hardware is at.
uint32_t sim_bus_read(uint32_t addr, unsigned size);
void sim_bus_write(uint32_t addr, unsigned size, uint32_t value);

// Pin state shared with the board model, read and written directly in memory.
typedef struct {
    uint32_t out;      // driven level
    uint32_t oe;       // output enabled
    uint32_t pull_up;
    uint32_t pull_down;
    uint32_t in;       // level seen by the input buffer, written by the model
    uint32_t led;      // bit 0: the LED on the wireless chip
    uint8_t func[32];  // function select of every pin
    uint8_t drive[32]; // pad drive strength (0-3) in bits 0-1, slew in bit 2
} sim_pins_t;
extern sim_pins_t sim_pins;

#endif
