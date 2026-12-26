# ch24_ntp.py — 서버를 바꿔 가며 다시 시도하고, 한국 시각으로 보여 준다. 하루 한 번 다시 맞춘다
import time
import asyncio
import wifi
import clock
from secrets import SSID, PASSWORD

RESYNC_S = 24 * 3600                # 하루에 한 번 (8장: 내부 RTC는 하루 수 초씩 틀어진다)


async def ntp_task():
    while True:
        t = clock.sync_ntp()
        if t:
            print("NTP 성공:", clock.fmt())
            await asyncio.sleep(RESYNC_S)
        else:
            print("NTP 실패: 10분 뒤 다시")
            await asyncio.sleep(600)


async def show():
    while True:
        print("지금(KST):", clock.fmt() if clock.is_set() else "시각 모름")
        await asyncio.sleep(10)


async def main():
    wifi.connect(SSID, PASSWORD)
    asyncio.create_task(ntp_task())
    await show()


asyncio.run(main())
