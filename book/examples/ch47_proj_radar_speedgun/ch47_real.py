# ch47_real.py — 기본 예제: I 채널 하나로 도플러 주파수를 재 속도로 바꾼다 (47.2절)
# 배선 (그림 47-2): K-MC1의 I_AC → 1kΩ → GP26, Q_AC → 1kΩ → GP27, 각 ADC 핀 ↔ 10nF ↔ GND
# 레이더 앞에서 손이나 공을 움직이면 0.3초마다 가장 센 움직임의 속도를 출력한다
import array
import time
from speed.iqadc import IqAdc
from speed.doppler import Doppler

RATE, PAIRS, NFFT = 64000, 2048, 2048          # 64ms 전체를 FFT 하나로: 칸 0.1m/s (손의 느린 움직임용)
adc = IqAdc()
buf = array.array("H", bytes(4 * PAIRS))
d = Doppler(NFFT, RATE // 2, vmin=0.3)
print("칸 하나 = {:.2f}m/s".format(d.mps))
while True:
    adc.start(buf, RATE)
    while adc.busy():
        pass
    adc.stop()
    t0 = time.ticks_ms()
    peaks = d.frame_real(buf, 0)                # I만: 양수 쪽에서 가장 센 봉우리
    if peaks:
        v, snr = peaks[0]
        print("{:6.2f}m/s ({:5.1f}km/h), 신호 대 잡음비 {:4.1f}dB, 처리 {}ms".format(
            v, v * 3.6, snr, time.ticks_diff(time.ticks_ms(), t0)))
    time.sleep_ms(300)
