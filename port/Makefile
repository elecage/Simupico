# Builds MicroPython with the virtual Pico 2 W underneath, as WebAssembly.
# Needs emcc on PATH and ./fetch.sh to have been run.
TOP = upstream
BUILD ?= build
# The patches make the checkout "dirty"; the board should name the release.
export MICROPY_GIT_TAG = v1.29.0
export MICROPY_GIT_HASH = 0fd6c573
include $(TOP)/py/mkenv.mk
QSTR_DEFS = qstrdefsport.h
FROZEN_MANIFEST = manifest.py
include $(TOP)/py/py.mk
MICROPY_VFS_FAT = 1
MICROPY_VFS_LFS2 = 1
MICROPY_PY_LWIP = 1
include $(TOP)/extmod/extmod.mk

CC = emcc
LD = emcc
CROSS_COMPILE =
RP2 = $(TOP)/ports/rp2

LJ ?= -s SUPPORT_LONGJMP=wasm
OPT ?= -O3
INC += -I. -I$(TOP) -I$(BUILD) -I$(BUILD)/sdk -I$(RP2) -I$(RP2)/lwip_inc
CFLAGS += -std=gnu11 -Wall -Wno-unused-function $(INC) $(LJ) $(OPT)
CFLAGS += -DNDEBUG

SRC_C = main.c sim.c pio.c dma.c thread.c board.c wifi.c ble.c \
	shared/netutils/dhcpserver.c \
	shared/readline/readline.c \
	shared/runtime/interrupt_char.c \
	shared/runtime/mpirq.c \
	shared/runtime/pyexec.c \
	shared/runtime/stdout_helpers.c \
	shared/runtime/sys_stdio_mphal.c \
	shared/timeutils/timeutils.c \
	drivers/dht/dht.c \
	ports/rp2/machine_i2c.c \
	ports/rp2/machine_pin.c \
	ports/rp2/machine_rtc.c \
	ports/rp2/machine_spi.c \
	ports/rp2/machine_timer.c \
	ports/rp2/rp2_dma.c \
	ports/rp2/rp2_pio.c \
	ports/rp2/fatfs_port.c
SRC_QSTR += $(SRC_C) $(BUILD)/pins_board.c

# board.c has its own time_pulse_us; printf comes from the C library.
OBJ = $(filter-out %/machine_pulse.o %/libc/printf.o,$(PY_O)) $(addprefix $(BUILD)/, $(SRC_C:.c=.o)) $(BUILD)/pins_board.o

JSFLAGS = --js-library host.js -s MODULARIZE -s EXPORT_ES6 -s EXPORT_NAME=createSimupico \
	-s ENVIRONMENT=web,worker,node $(LJ) -s ASYNCIFY -s ASYNCIFY_STACK_SIZE=65536 \
	-s STACK_SIZE=262144 -s INITIAL_MEMORY=16777216 -s FILESYSTEM=0 \
	-s EXPORTED_FUNCTIONS=_sim_main,_sim_stdin,_sim_uart_rx,_sim_uart_info,_sim_flash_fs,_sim_pins,_sim_watchdog,_sim_powman,_malloc,_free \
	-s EXPORTED_RUNTIME_METHODS=HEAPU8,HEAPU32,ccall \
	--profiling-funcs

all: $(BUILD)/simupico.mjs

$(BUILD)/simupico.mjs: $(OBJ) host.js wasm-opt-spill.py
	$(ECHO) "LINK $@"
	$(Q)$(PYTHON) wasm-opt-spill.py $(BUILD)/binaryen
	$(Q)EM_BINARYEN_ROOT=$(abspath $(BUILD)/binaryen) emcc $(OPT) -o $@ $(OBJ) $(JSFLAGS)

$(BUILD)/sdk/.done: gen_sdk.py
	$(Q)$(PYTHON) gen_sdk.py $(BUILD)/sdk && touch $@

$(HEADER_BUILD)/pins.h $(BUILD)/pins_board.c: $(RP2)/boards/make-pins.py
	$(Q)mkdir -p $(HEADER_BUILD)
	$(Q)$(PYTHON) $< --board-csv $(RP2)/boards/RPI_PICO2_W/pins.csv --af-csv $(RP2)/boards/rp2350_af.csv \
		--prefix $(RP2)/boards/rp2_prefix.c --num-gpios 30 --num-ext-gpios 3 \
		--output-source $(BUILD)/pins_board.c --output-header $(HEADER_BUILD)/pins.h

$(BUILD)/pins_board.o: $(BUILD)/pins_board.c $(HEADER_BUILD)/qstrdefs.generated.h
	$(ECHO) "CC $<"
	$(Q)$(CC) $(CFLAGS) -c -o $@ $<

# It tells of new clients on a serial port that a Pico does not have.
$(BUILD)/shared/netutils/dhcpserver.o: CFLAGS += -Dprintf=sim_no_printf

$(BUILD)/ports/rp2/machine_spi.o: CFLAGS += -DSIM_NO_FREE_DMA

QSTR_GLOBAL_REQUIREMENTS += $(HEADER_BUILD)/pins.h $(BUILD)/sdk/.done
$(OBJ): | $(HEADER_BUILD)/pins.h $(BUILD)/sdk/.done

include $(TOP)/py/mkrules.mk
