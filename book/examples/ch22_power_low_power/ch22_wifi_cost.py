# ch22_wifi_cost.py — Wi-Fi 연결에 걸리는 시간을 재고, 쓰지 않을 때는 무선 칩을 끈다
import network
import time

SSID = "my-ssid"                    # 자신의 공유기 이름과 비밀번호로 바꾼다
PASSWORD = "my-password"
TIMEOUT_MS = 15_000

wlan = network.WLAN(network.STA_IF)
for trial in range(3):
    wlan.active(True)
    wlan.config(pm=wlan.PM_POWERSAVE)       # 연결된 동안 무선 칩이 더 자주 잠든다
    t0 = time.ticks_ms()
    wlan.connect(SSID, PASSWORD)
    while not wlan.isconnected():
        if time.ticks_diff(time.ticks_ms(), t0) > TIMEOUT_MS:
            break
        time.sleep_ms(50)
    dt = time.ticks_diff(time.ticks_ms(), t0)
    print("{}회: {} {}ms".format(trial + 1, "연결" if wlan.isconnected() else "실패", dt))
    # (여기서 데이터를 보낸다: 25~26장)
    wlan.disconnect()
    wlan.active(False)                      # 무선 칩의 전원을 끈다. 잠들기 전에 꼭 끈다
    time.sleep(3)
