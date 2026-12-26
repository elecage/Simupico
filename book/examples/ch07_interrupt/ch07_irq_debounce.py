# ch07_irq_debounce.py — 인터럽트로 감지하고, 20ms 뒤 핀을 다시 읽어 확정한다
from machine import Pin
import time

BUTTON_PIN = 17
LED_PIN = 15
DEBOUNCE_MS = 20

button = Pin(BUTTON_PIN, Pin.IN, Pin.PULL_UP)
led = Pin(LED_PIN, Pin.OUT, value=0)

edge_at = 0
edge_seen = False


def on_edge(pin):
    """하강 엣지가 생기면 시각만 기록한다. 채터링으로 여러 번 불려도 마지막 시각이 남는다."""
    global edge_at, edge_seen
    edge_at = time.ticks_ms()
    edge_seen = True


button.irq(handler=on_edge, trigger=Pin.IRQ_FALLING)

count = 0
try:
    while True:
        if edge_seen and time.ticks_diff(time.ticks_ms(), edge_at) >= DEBOUNCE_MS:
            edge_seen = False
            if button.value() == 0:         # 20ms 뒤에도 눌려 있으면 진짜
                count += 1
                led.toggle()
                print("눌림 확정:", count)

        # 여기서 다른 일을 해도 된다 (단, 20ms보다 훨씬 오래 막지는 않게)
        time.sleep_ms(1)
finally:
    button.irq(handler=None)
    led.off()
