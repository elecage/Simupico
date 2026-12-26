# ch28_main.py — 보드에 main.py로 저장. OTA로 바꾸지 않는 시작 파일
# 평소에는 app.py를 실행하고, 정비 모드에서는 Wi-Fi와 WebREPL만 연다
# 부팅할 때 버튼: 짧게 누르면 정비 모드, 3초 넘게 누르고 있으면 Wi-Fi 설정 모드(28.2절)
from machine import Pin, Timer
import machine
import os
import sys
import time
import ota

BUTTON_PIN, LED_PIN = 17, 15
LONG_MS = 3000                      # 이보다 길게 누르면 Wi-Fi 설정 모드
MAINT_FLAG = "/maint"               # app이 만들어 두면 다음 부팅에서 정비 모드
MAINT_MIN = 10                      # 정비 모드는 10분 뒤 재시작해 평소 모드로 돌아간다
timers = []


def boot_button():
    """부팅할 때 버튼: 누르지 않음 None, 3초 안에 뗌 "short", 3초 넘게 누름 "long"."""
    btn = Pin(BUTTON_PIN, Pin.IN, Pin.PULL_UP)
    if btn.value():
        return None
    t0 = time.ticks_ms()
    while btn.value() == 0:
        if time.ticks_diff(time.ticks_ms(), t0) > LONG_MS:
            return "long"
        time.sleep_ms(20)
    return "short"


def want_maint(press):
    if press == "short":
        return "버튼"
    try:
        os.remove(MAINT_FLAG)       # 한 번 쓰고 지운다
        return "원격 요청"
    except OSError:
        return None


def maintenance(why):
    import provision
    import webrepl
    import wifi
    from settings import load_secrets
    sec = load_secrets(required=("webrepl",))
    wlan = provision.connect_or_setup()     # 접속하지 못하면 Wi-Fi 설정 모드 (28.2절)
    webrepl.start(password=sec["webrepl"])
    print("정비 모드({}): ws://{}:8266/ , {}분 뒤 재시작".format(why, wifi.ip(wlan), MAINT_MIN))
    led = Pin(LED_PIN, Pin.OUT)
    timers.append(Timer(period=200, callback=lambda t: led.toggle()))      # 빠른 깜빡임 = 정비 모드
    timers.append(Timer(mode=Timer.ONE_SHOT, period=MAINT_MIN * 60_000,
                        callback=lambda t: machine.reset()))


def run_app():
    try:
        import app
        app.main()
    except KeyboardInterrupt:
        raise                       # Thonny의 중지 단추는 그대로 멈춘다
    except Exception as e:
        sys.print_exception(e)
        print("app 오류: 5초 뒤 재시작")
        time.sleep(5)
        machine.reset()             # 시험 중인 버전이면 boot_check()가 횟수를 센다


result = ota.boot_check()           # 새 버전이 계속 죽으면 여기서 예전 버전으로 되돌린다
print("버전 {} ({})".format(ota.version(), result))
press = boot_button()
if press == "long":
    import provision
    provision.setup("버튼을 길게 눌러 설정 모드로 들어왔습니다")    # 돌아오지 않는다
why = want_maint(press)
if why:
    maintenance(why)                # main.py가 끝나면 REPL이 WebREPL 접속을 기다린다
else:
    run_app()
