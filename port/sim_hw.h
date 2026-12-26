// What the parts of the simulated chip know of each other. The hardware runs
// in the order of time and never ahead of the processor; sim_sync() brings it
// up to the present.
#ifndef SIMUPICO_SIM_HW_H
#define SIMUPICO_SIM_HW_H

#include <stdbool.h>
#include <stdint.h>

// sim.c
void sim_sync(void);
extern double sim_hw_time;     // the moment the hardware is at, in ns
extern bool sim_hw_noticed;    // something the processor may have to react to
extern bool sim_hw_fifo_moved; // what pio.c's wait_fifo() waits for
void sim_irq_raise(unsigned num);
void sim_pio_flush(void);      // hand changed pads to the board model
uint16_t sim_adc_convert(unsigned channel);

// pio.c
bool sim_pio_active(void);
// Run to `limit`, or to the first thing worth a look; returns when that was.
uint64_t sim_pio_run(uint64_t limit);
uint64_t sim_pio_next(void);
extern bool sim_pio_pads_changed;
uint32_t sim_pio_out(int pio);
uint32_t sim_pio_oe(int pio);
uint32_t sim_pio_in(void);     // what the input buffers give (sim.c)
void sim_pio_inputs_changed(uint64_t now);
void sim_pio_clock_changed(void);
uint32_t sim_pio_watches(void);
bool sim_pio_irq(int pio);
bool sim_pio_tx_room(int sm);  // state machines count from 0 to 11 here
bool sim_pio_rx_ready(int sm);
uint32_t sim_pio_dma_get(int sm);
void sim_pio_dma_put(int sm, uint32_t value);
uint32_t sim_pio_reg_read(int pio, uint32_t offset);
void sim_pio_reg_write(int pio, uint32_t offset, uint32_t value);

// dma.c: the DMA and the ADC's free-running mode
void sim_dma_request(unsigned dreq);
uint64_t sim_dma_next(void);
void sim_dma_run(uint64_t now);
bool sim_dma_irq(void);
uint32_t sim_adc_reg_read(uint32_t offset);
void sim_adc_reg_write(uint32_t offset, uint32_t value);

#endif
