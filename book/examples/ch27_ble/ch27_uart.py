# ch27_uart.py — 스마트폰 앱과 글자로 대화하는 BLE UART (Nordic UART Service)
# 앱: nRF Connect, nRF Toolbox(UART), Serial Bluetooth Terminal 등
from machine import Pin, ADC
import asyncio
import bluetooth
import aioble

NAME = "pico-uart"
LED_PIN = 15
NUS = bluetooth.UUID("6E400001-B5A3-F393-E0A9-E50E24DCCA9E")
NUS_RX = bluetooth.UUID("6E400002-B5A3-F393-E0A9-E50E24DCCA9E")    # 앱 → 피코 (write)
NUS_TX = bluetooth.UUID("6E400003-B5A3-F393-E0A9-E50E24DCCA9E")    # 피코 → 앱 (notify)

service = aioble.Service(NUS)
rx = aioble.Characteristic(service, NUS_RX, write=True, write_no_response=True, capture=True)
tx = aioble.Characteristic(service, NUS_TX, notify=True)
aioble.register_services(service)

led = Pin(LED_PIN, Pin.OUT)
sensor = ADC(ADC.CORE_TEMP)


def handle(cmd):
    """명령 한 줄을 처리하고 답할 글자를 돌려준다."""
    cmd = cmd.strip().lower()
    if cmd == "led on":
        led.on()
        return "LED 켜짐"
    if cmd == "led off":
        led.off()
        return "LED 꺼짐"
    if cmd == "temp":
        v = sensor.read_u16() * 3.3 / 65535
        return "온도 {:.1f}C".format(27 - (v - 0.706) / 0.001721)
    return "? led on|off, temp"                    # 20바이트 안으로


async def session(conn):
    while conn.is_connected():
        try:
            _, data = await rx.written(timeout_ms=1000)     # 앱이 쓸 때까지 기다린다
        except asyncio.TimeoutError:
            continue
        reply = handle(data.decode())
        print(">", data, "<", reply)
        tx.notify(conn, reply.encode()[:20])                # 한 번에 20바이트까지 (기본 MTU)


async def main():
    while True:
        print("광고 중:", NAME)
        conn = await aioble.advertise(250_000, name=NAME, services=[NUS])
        print("연결됨:", conn.device)
        await session(conn)
        print("연결 끊김")


asyncio.run(main())
