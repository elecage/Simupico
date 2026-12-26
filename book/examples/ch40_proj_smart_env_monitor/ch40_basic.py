# ch40_basic.py — 측정, 화면, MQTT 발행을 반복문 하나로 차례로 하는 기본 예제
from machine import Pin, I2C, ADC
import time
import network
import ssd1306                                  # 14장 (mip)
from hangulfont import HangulFont               # 14장
from thsensor import AHT20                      # 16장
from umqtt.simple import MQTTClient             # 26장 (mip)
from secrets import SSID, PASSWORD

BROKER = "192.168.0.50"                         # 홈 어시스턴트(Mosquitto)의 IP 주소
LIGHT_PIN, BUTTON_PIN = 27, 17
PERIOD_S = 2

i2c = I2C(0, sda=Pin(20), scl=Pin(21), freq=400_000)
oled = ssd1306.SSD1306_I2C(128, 64, i2c)
font = HangulFont("/fonts/galmuri11.hgf")
sensor = AHT20(i2c)
light = ADC(LIGHT_PIN)
btn = Pin(BUTTON_PIN, Pin.IN, Pin.PULL_UP)

wlan = network.WLAN(network.WLAN.IF_STA)
wlan.active(True)
wlan.connect(SSID, PASSWORD)
while not wlan.isconnected():
    time.sleep_ms(200)
mqtt = MQTTClient("envmon-basic", BROKER)
mqtt.connect()

page = 0
while True:
    t, rh = sensor.measure()
    lux = light.read_u16() * 100 // 65535
    if btn.value() == 0:
        page = 1 - page
    oled.fill(0)
    if page == 0:
        font.text(oled, "온도 {:.1f}C".format(t), 0, 8)
        font.text(oled, "습도 {:.0f}%".format(rh), 0, 32)
    else:
        font.text(oled, "밝기 {}%".format(lux), 0, 8)
    oled.show()
    mqtt.publish("envmon/temp", "{:.1f}".format(t))
    mqtt.publish("envmon/humidity", "{:.0f}".format(rh))
    time.sleep(PERIOD_S)
