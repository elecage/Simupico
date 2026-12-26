# config.py — 이 장치에 맞춰 바꾸는 값만 모은다
LED_PIN = 15
BUTTON_PIN = 17
ALARM_HIGH = 30.0           # 경보를 켜는 온도(°C)
ALARM_BAND = 1.0            # 이만큼 내려가야 끈다(°C)
AVERAGE_N = 8               # 이동 평균 개수
READ_MS = 1000              # 온도를 읽는 간격
MUTE_MS = 60_000            # 버튼을 짧게 누르면 소리를 끄는 시간
