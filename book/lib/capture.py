# capture.py — 보드의 /lib 폴더에 저장
"""버튼을 누르면 손 제스처 한 번(2초)을 기록해 특징 38개를 돌려준다 (35장).

Capture(imu, button, show) : show(위 줄, 아래 줄)는 안내를 보여 주는 함수 (OLED 또는 print)
  wait()        : 버튼 사건을 기다린다. "short"(짧게) 또는 "long"(1초 이상)
  record()      : 지금부터 2초(200개)를 모아 특징을 계산한다
  take(name)    : 안내 → 버튼 → 기록. 길게 누르면 None (그만하기)
load_examples(path) : ch35_record.py의 CSV → (라벨 목록, 특징 목록)
"""
import time
import features
from sampler import Sampler

RATE, SIZE = 100, 200                       # 30~33장과 같은 100Hz, 2초 창


class Capture:
    def __init__(self, imu, button, show):
        self.imu, self.button, self.show = imu, button, show
        self.s = Sampler(imu.read_raw, channels=6, n=SIZE, rate=RATE)

    def wait(self):
        while True:
            e = self.button.update()
            if e:
                return e
            time.sleep_ms(10)

    def record(self):
        self.s.start()
        buf = None
        while buf is None:
            time.sleep_ms(20)
            buf = self.s.get()
        self.s.stop()
        return features.extract(features.channels(buf, SIZE, self.imu.a_lsb, self.imu.g_lsb))

    def take(self, name, note=""):
        self.show(name, note or "버튼을 누르고 동작")
        if self.wait() == "long":
            return None
        self.show(name, "기록 중 (2초)")
        feat = self.record()
        self.show(name, "완료")
        return feat


def load_examples(path):
    """ch35_record.py가 저장한 CSV → (라벨 목록, 특징 목록)"""
    labels, rows = [], []
    with open(path) as f:
        f.readline()                        # 머리글 줄
        for line in f:
            v = line.strip().split(",")
            labels.append(v[0])
            rows.append([float(x) for x in v[1:]])
    return labels, rows
