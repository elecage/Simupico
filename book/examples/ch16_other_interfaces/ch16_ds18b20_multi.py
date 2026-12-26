# ch16_ds18b20_multi.py — 센서 여러 개를 이름으로 구분하고, 변환을 기다리는 동안 멈추지 않는다
from machine import Pin
import onewire
import ds18x20
import time

OW_PIN = 8
LED_PIN = 15
CONVERT_MS = 750
PERIOD_MS = 2000

# ch16_ow_scan.py로 확인한 ROM 코드에 이름을 붙인다. 모르는 센서는 ROM 코드로 표시
NAMES = {
    # "28ff641f6b1c3c9a": "실내",
    # "28ff7a2d6b1c3c11": "실외",
}

ow = onewire.OneWire(Pin(OW_PIN))
ds = ds18x20.DS18X20(ow)
led = Pin(LED_PIN, Pin.OUT, value=0)

roms = ds.scan()
converting = False
started = time.ticks_ms()
next_cycle = time.ticks_ms()
next_blink = time.ticks_ms()

while True:
    now = time.ticks_ms()
    if not converting and time.ticks_diff(now, next_cycle) >= 0:
        try:
            ds.convert_temp()               # 시작만 하고 바로 돌아온다
            converting = True
            started = now
        except onewire.OneWireError:
            print("응답 없음: 배선과 4.7kΩ 풀업 확인")
            roms = []
        next_cycle = time.ticks_add(now, PERIOD_MS)
    if converting and time.ticks_diff(now, started) >= CONVERT_MS:
        converting = False
        if not roms:
            roms = ds.scan()                # 센서가 다시 연결되었는지 확인
        for rom in roms:
            name = NAMES.get(rom.hex(), rom.hex())
            try:
                print(f"{name}: {ds.read_temp(rom):6.2f} °C")
            except Exception as e:          # CRC 오류, 응답 없음
                print(f"{name}: 읽기 실패 ({e})")
    if time.ticks_diff(now, next_blink) >= 0:    # 변환을 기다리는 동안에도 LED는 깜빡인다
        led.toggle()
        next_blink = time.ticks_add(next_blink, 100)
    time.sleep_ms(5)
