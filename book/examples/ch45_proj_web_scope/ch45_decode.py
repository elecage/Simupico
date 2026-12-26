# ch45_decode.py — 로직 분석기로 모은 UART와 I2C를 읽어 낸다 (45.5절)
# 배선 (그림 45-2): UART0 TX(GP0) → 채널 0(GP2), I2C1 SCL(GP11) → 채널 2(GP4), SDA(GP10) → 채널 3(GP5)
import asyncio
from scope.logic import Logic
from scope.testsig import TestSignals
from scope import decode

BAUD = 115200                   # 기본 예제: 보율을 짐작해 정한다. 0: 자동 (개선 예제)
N, RATE = 16384, 1_000_000


async def main():
    asyncio.create_task(TestSignals().run())    # 9600bps "Hi\n", I2C 0x38 읽기
    la = Logic(2)
    buf = bytearray(N)
    for trig in (0, 3):                         # 채널 0(UART) 하강, 채널 3(SDA) 하강에서 시작
        la.start(buf, RATE, trig, "fall")
        while la.busy():
            await asyncio.sleep_ms(5)
        la.stop()
        if trig == 0:
            baud = BAUD or decode.auto_baud(buf, 0, RATE)
            if not baud:
                print("보율을 찾지 못함")
                continue
            got = decode.uart(buf, 0, RATE, baud)
            print("UART {}bps:".format(baud), [b for _, b in got], bytes(b for _, b in got if b is not None))
        else:
            print("I2C:", decode.text(decode.i2c(buf, 3, 2)))

asyncio.run(main())
