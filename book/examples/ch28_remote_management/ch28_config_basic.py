# ch28_config_basic.py — config.py에 모아 둔 설정과 비밀 정보로 접속한다
import wifi
import config

wlan = wifi.connect(config.SSID, config.PASSWORD)
print("접속:", wifi.ip(wlan))
print("브로커 {}, 측정 간격 {}초, 경보 온도 {}°C".format(
    config.BROKER, config.INTERVAL_S, config.THRESHOLD))
