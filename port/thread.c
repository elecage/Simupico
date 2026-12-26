// _thread: the second core. It is a fiber: only one core executes at a time,
// and sim.c gives the turn to the one whose clock is behind.

#include <emscripten/fiber.h>
#include "py/gc.h"
#include "py/mpthread.h"
#include "py/runtime.h"
#include "py/mphal.h"

void *core_state[2];

/* Stacks ------------------------------------------------------------------- */

#define ASYNCIFY_STACK (64 * 1024)
// Frames here are larger than on the board, as main.c allows for as well.
#define STACK_SCALE 5
#define CORE1_STACK (128 * 1024)

static emscripten_fiber_t fibers[2];
static char unwound[2][ASYNCIFY_STACK] __attribute__((aligned(16)));
static char core1_stack[CORE1_STACK] __attribute__((aligned(16)));
extern void *sim_stack_top;

static void fiber_entry(void *arg) {
    ((void (*)(void))arg)();
    for (;;) {
        sim_core1_done();
    }
}

void sim_core_prepare(void (*entry)(void)) {
    if (!fibers[0].stack_base) {
        emscripten_fiber_init_from_current_context(&fibers[0], unwound[0], ASYNCIFY_STACK);
    }
    emscripten_fiber_init(&fibers[1], fiber_entry, (void *)entry, core1_stack, CORE1_STACK, unwound[1], ASYNCIFY_STACK);
}

void sim_core_swap(void) {
    // `sim_core` already names the one to go on.
    emscripten_fiber_swap(&fibers[!sim_core], &fibers[sim_core]);
}

void *sim_core_stack_top(void) {
    return sim_core ? core1_stack + CORE1_STACK : sim_stack_top;
}

/* Threads ------------------------------------------------------------------- */

static void *(*core1_entry)(void *);
static void *core1_arg;
static void *core1_heap;    // the stack takes this much of the heap on the board

void mp_thread_init(void) {
    mp_thread_set_state(&mp_state_ctx.thread);
    core1_entry = NULL;
}

void mp_thread_deinit(void) {
    sim_core1_stop();
    core1_entry = NULL;
}

void mp_thread_gc_others(void) {
    if (core1_entry) {
        gc_collect_root(&core1_heap, 1);
        gc_collect_root(&core1_arg, 1);
        // The other core stopped inside a call, so its pointers are on its stack.
        void **from = fibers[!sim_core].stack_ptr;
        void *top = sim_core ? sim_stack_top : core1_stack + CORE1_STACK;
        if (cores[1].on && from) {
            gc_collect_root(from, ((uintptr_t)top - (uintptr_t)from) / sizeof(void *));
        }
    }
}

static void core1_run(void) {
    core1_entry(core1_arg);
    core1_entry = NULL;
}

mp_uint_t mp_thread_get_id(void) {
    return sim_core + 1;
}

mp_uint_t mp_thread_create(void *(*entry)(void *), void *arg, size_t *stack_size) {
    if (core1_entry != NULL) {
        mp_raise_msg(&mp_type_OSError, MP_ERROR_TEXT("core1 in use"));
    }
    core1_entry = entry;
    core1_arg = arg;
    size_t size = *stack_size == 0 ? 4096 : MAX(*stack_size, 2048);
    core1_heap = m_malloc(size & ~3u);
    // The interpreter stops 512 bytes before the end, as on the board.
    *stack_size = MIN((size - 512) * STACK_SCALE, CORE1_STACK - 16384);
    sim_core1_start(core1_run);
    return 2;
}

void mp_thread_start(void) {
}

void mp_thread_finish(void) {
}

/* Locks --------------------------------------------------------------------- */

// Someone else holds it: let time pass. With no other core running this is the
// deadlock it would be on the board.
static void wait_for_lock(void) {
    sim_wait_until_ns(sim_time_ns() + (cores[1].on ? 2000 : 1000000));
}

void mp_thread_mutex_init(mp_thread_mutex_t *m) {
    m->locked = false;
}

int mp_thread_mutex_lock(mp_thread_mutex_t *m, int wait) {
    while (m->locked) {
        if (!wait) {
            return 0;
        }
        wait_for_lock();
    }
    m->locked = true;
    return 1;
}

void mp_thread_mutex_unlock(mp_thread_mutex_t *m) {
    m->locked = false;
}

void mp_thread_recursive_mutex_init(mp_thread_recursive_mutex_t *m) {
    m->owner = m->count = 0;
}

int mp_thread_recursive_mutex_lock(mp_thread_recursive_mutex_t *m, int wait) {
    while (m->count && m->owner != sim_core + 1) {
        if (!wait) {
            return 0;
        }
        wait_for_lock();
    }
    m->owner = sim_core + 1;
    ++m->count;
    return 1;
}

void mp_thread_recursive_mutex_unlock(mp_thread_recursive_mutex_t *m) {
    --m->count;
}
