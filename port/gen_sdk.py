"""Write a stub for every pico-sdk header the rp2 sources include."""
import pathlib
import sys

HEADERS = """
hardware/adc.h hardware/clocks.h hardware/dma.h hardware/flash.h hardware/gpio.h hardware/i2c.h
hardware/irq.h hardware/pio.h hardware/powman.h hardware/pwm.h hardware/regs/intctrl.h hardware/regs/uart.h
hardware/spi.h hardware/structs/iobank0.h hardware/structs/padsbank0.h hardware/sync.h
hardware/uart.h hardware/watchdog.h pico/aon_timer.h pico/mutex.h pico/time.h
pico/rand.h
""".split()

out = pathlib.Path(sys.argv[1])
for name in HEADERS:
    path = out / name
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text('#include "simsdk.h"\n')
