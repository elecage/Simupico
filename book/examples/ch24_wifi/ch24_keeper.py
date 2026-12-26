# ch24_keeper.py — 연결이 끊기면 스스로 다시 접속하고, LED로 상태를 보여 준다
from machine import Pin
import asyncio
import wifi
from secrets import SSID, PASSWORD

LED_PIN = 15
led = Pin(LED_PIN, Pin.OUT)
keeper = wifi.WifiKeeper(SSID, PASSWORD, hostname="pico-lab",
                         on_change=lambda ok: print("연결 상태:", "연결" if ok else "끊김"))


async def status_led():
    """연결되면 3초에 한 번 짧게, 끊기면 빠르게 깜빡인다."""
    while True:
        led.on()
        await asyncio.sleep_ms(50)
        led.off()
        await asyncio.sleep_ms(3000 if keeper.connected else 200)


async def work():
    """장치가 원래 하는 일. Wi-Fi 상태와 상관없이 계속 돈다."""
    n = 0
    while True:
        n += 1
        if keeper.connected:
            rssi = keeper.wlan.status("rssi")
            print(n, "측정, 신호 {}dBm, 재접속 {}회".format(rssi, keeper.reconnects - 1))
        else:
            print(n, "측정 (오프라인: 나중에 보낼 값으로 보관)")
        await asyncio.sleep(5)


async def main():
    asyncio.create_task(keeper.run())
    asyncio.create_task(status_led())
    await work()


try:
    asyncio.run(main())
finally:
    asyncio.new_event_loop()
    led.off()
