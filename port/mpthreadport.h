// Threads as on the rp2 port: one more, on the second core, without a global
// interpreter lock.
#ifndef SIMUPICO_MPTHREADPORT_H
#define SIMUPICO_MPTHREADPORT_H

#include <stdbool.h>
#include "cores.h"

typedef struct { bool locked; } mp_thread_mutex_t;
typedef struct { uint8_t owner, count; } mp_thread_recursive_mutex_t;   // owner: core + 1

extern void *core_state[2];

void mp_thread_init(void);
void mp_thread_deinit(void);
void mp_thread_gc_others(void);

static inline void mp_thread_set_state(struct _mp_state_thread_t *state) {
    core_state[sim_core] = state;
}

static inline struct _mp_state_thread_t *mp_thread_get_state(void) {
    return (struct _mp_state_thread_t *)core_state[sim_core];
}

#endif
