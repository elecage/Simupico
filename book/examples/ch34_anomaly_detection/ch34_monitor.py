# ch34_monitor.py — 모터 속도를 바꿔 가며 운전하면서, k-평균 모델로 진동 이상을 감시한다
from machine import Pin, I2C
from array import array
import time
from mpu6050 import MPU6050
from motor import Motor
from encoder import SpeedMeter
from encoder_pio import EncoderPIO
from vibration import Vibration, N, features
import anomaly

PWMA, AIN2, AIN1, STBY = 6, 7, 8, 9
ENC_A, ENC_B = 18, 19
COUNTS_PER_REV = 1400
SCHEDULE = ((0.5, 8), (0.9, 8), (0.7, 8))   # (듀티, 초)를 되풀이한다
STEADY = None           # 34.4 개선: 0.05 (앞 창과 속도 차이가 5% 안이어야 판정)
ALARM = (1, 1)          # 최근 n개 창 중 k개가 이상이면 경보 (34.5 개선: (3, 5))

i2c = I2C(0, scl=Pin(21), sda=Pin(20), freq=400_000)
imu = MPU6050(i2c, accel_g=4)
vib = Vibration(imu)
m = Motor(PWMA, AIN1, AIN2, STBY)
meter = SpeedMeter(EncoderPIO(ENC_A, ENC_B), COUNTS_PER_REV)
led = Pin("LED", Pin.OUT)
model = anomaly.load("/vib_kmeans.json")
alarm = anomaly.Alarm(*ALARM)
buf = array("h", bytes(2 * 3 * N))

step = 0
m.speed(SCHEDULE[0][0])
changed = time.ticks_ms()                   # 마지막으로 속도를 바꾼 시각
last = 0.0                                  # 앞 창의 속도 (rpm)
try:
    while True:
        if time.ticks_diff(time.ticks_ms(), changed) >= SCHEDULE[step][1] * 1000:
            step = (step + 1) % len(SCHEDULE)
            m.speed(SCHEDULE[step][0])
            changed = time.ticks_ms()
        meter.update()
        vib.read(buf, N)
        rpm = meter.update()                # 이 창을 모으는 동안의 평균 속도
        steady = abs(rpm - last) <= STEADY * max(abs(last), 1) if STEADY else True
        last = rpm
        head = "듀티 {:.1f}  {:5.1f}rpm".format(SCHEDULE[step][0], rpm)
        if not steady:
            print(head, " 판정 보류 (속도가 바뀌는 중)")
            continue
        score, k = model.score(features(buf, N, vib.lsb))
        bad = score > model.threshold
        on = alarm.update(bad)
        led.value(on)
        print(head, " 군집 {}  점수 {:5.2f}  {}{}".format(k, score, "이상" if bad else "정상", "  ← 경보" if on else ""))
finally:
    m.deinit()
    led.off()
