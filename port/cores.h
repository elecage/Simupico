// The two processor cores (sim.c keeps their clocks, thread.c their stacks).
#ifndef SIMUPICO_CORES_H
#define SIMUPICO_CORES_H

#include <stdbool.h>
#include <stdint.h>

typedef struct {
    bool on;            // core 1 only: it runs a thread
    bool waiting;       // it does nothing until `until`
    uint64_t until;
    uint64_t base_ns;   // its clock, when the other core runs
    uint32_t irq_off;
} core_t;

extern core_t cores[2];
extern int sim_core;    // the one that runs

void sim_core1_start(void (*entry)(void));
void sim_core1_stop(void);
void sim_core1_done(void);

// thread.c
void sim_core_prepare(void (*entry)(void));
void sim_core_swap(void);

#endif
