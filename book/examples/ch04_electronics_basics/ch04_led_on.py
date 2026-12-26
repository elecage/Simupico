# ch04_led_on.py — GP15의 LED를 켜 둔다 (4.4절 측정용)
from machine import Pin

LED_PIN = 15

led = Pin(LED_PIN, Pin.OUT)
led.value(1)
print("LED 켜짐. 끄려면 셸에서 led.value(0)을 입력하세요.")
