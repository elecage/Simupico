# ch27_temp_sensor.py — 표준 "환경 감지" 서비스로 칩 온도를 알리는 BLE 주변기기
from machine import ADC
import asyncio
import struct
import bluetooth
import aioble

NAME = "pico-temp"
ENV_SENSE = bluetooth.UUID(0x181A)          # 환경 감지 서비스 (블루투스 SIG 표준)
TEMPERATURE = bluetooth.UUID(0x2A6E)        # 온도 특성: sint16, 0.01°C 단위
APPEARANCE_THERMOMETER = 768                # 기기 모양: 일반 온도계 (0x0300)
ADV_INTERVAL_US = 250_000

service = aioble.Service(ENV_SENSE)
temp_char = aioble.Characteristic(service, TEMPERATURE, read=True, notify=True)
aioble.register_services(service)
sensor = ADC(ADC.CORE_TEMP)


def chip_temp():
    v = sensor.read_u16() * 3.3 / 65535
    return 27 - (v - 0.706) / 0.001721


async def sensor_task():
    while True:
        t = chip_temp()
        temp_char.write(struct.pack("<h", int(t * 100)), send_update=True)   # 연결된 기기에 알림
        print("온도 {:.2f}".format(t))
        await asyncio.sleep(2)


async def peripheral_task():
    while True:
        print("광고 중:", NAME)
        async with await aioble.advertise(ADV_INTERVAL_US, name=NAME, services=[ENV_SENSE],
                                          appearance=APPEARANCE_THERMOMETER) as conn:
            print("연결됨:", conn.device)
            await conn.disconnected(timeout_ms=None)
            print("연결 끊김")


async def main():
    asyncio.create_task(sensor_task())
    await peripheral_task()


asyncio.run(main())
