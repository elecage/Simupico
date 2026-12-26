# desk_tools.py — 보드의 루트(/)에 저장. 36장의 예제들이 함께 쓰는 책상 장치 도구
from machine import Pin, ADC, Timer
import time
from servo import Servo
from devtools import Tools

LED_PIN, BUTTON_PIN, SERVO_PIN = 15, 17, 4      # 25장의 LED·버튼, 17장의 서보
BLIND_CLOSED, BLIND_OPEN = 20, 160              # 블라인드 0%, 100%일 때의 서보 각도
HEATER_MAX_MIN = 30                             # 전열기를 한 번에 켤 수 있는 최대 시간(분)

led = Pin(LED_PIN, Pin.OUT)
btn = Pin(BUTTON_PIN, Pin.IN, Pin.PULL_UP)
heater = Pin("LED", Pin.OUT)                    # 실습에서는 보드 LED가 전열기 릴레이를 대신한다
sv = Servo(SERVO_PIN)
temp_adc = ADC(ADC.CORE_TEMP)
state = {"blind": None, "heater_until": None}
heater_timer = Timer()


def ask_button(name, args, timeout_ms=10_000):
    """책상 조명을 깜빡이며 버튼을 기다린다. 사람이 timeout_ms 안에 누르면 True."""
    print("승인 대기: {} {} — 버튼을 누르세요".format(name, args))
    before = led.value()
    ok = False
    t0 = time.ticks_ms()
    while time.ticks_diff(time.ticks_ms(), t0) < timeout_ms:
        led.toggle()
        time.sleep_ms(100)
        if btn.value() == 0:
            ok = True
            break
    led.value(before)                       # 조명을 원래 상태로
    return ok


tools = Tools(confirm=ask_button)


@tools.tool("desk_light", "책상 조명(LED)을 켜거나 끈다. 사용자가 조명, 불, 스탠드를 말할 때 쓴다.",
            {"on": {"type": "boolean", "description": "true면 켜고 false면 끈다"}})
def desk_light(on):
    led.value(1 if on else 0)
    return {"light": "on" if led.value() else "off"}


@tools.tool("blind_set", "책상 블라인드(서보)의 열린 정도를 정한다. 0은 완전히 닫힘, 100은 완전히 열림, 50은 반쯤. "
            "같은 도구를 1초 안에 다시 부를 수 없다.",
            {"percent": {"type": "integer", "minimum": 0, "maximum": 100, "description": "열린 정도(%)"}}, rate=1)
def blind_set(percent):
    sv.angle(BLIND_CLOSED + (BLIND_OPEN - BLIND_CLOSED) * percent / 100)
    state["blind"] = percent
    return {"blind_percent": percent}


def _heater_off(t=None):
    heater.off()
    state["heater_until"] = None


@tools.tool("heater_on", "책상 아래 전열기를 정한 시간만큼 켠다. 시간이 지나면 저절로 꺼진다. "
            "안전을 위해 사용자가 장치의 버튼을 눌러 승인해야 켜진다. 승인하지 않으면 오류를 돌려준다.",
            {"minutes": {"type": "integer", "minimum": 1, "maximum": HEATER_MAX_MIN,
                         "description": "켜 둘 시간(분), 1~{}".format(HEATER_MAX_MIN)}}, confirm=True)
def heater_on(minutes):
    heater.on()
    heater_timer.init(mode=Timer.ONE_SHOT, period=minutes * 60_000, callback=_heater_off)   # 시간이 되면 끈다
    state["heater_until"] = time.time() + minutes * 60
    return {"heater": "on", "minutes": minutes}


@tools.tool("heater_off", "책상 아래 전열기를 바로 끈다. 승인 없이 언제든 쓸 수 있다.")
def heater_off():
    heater_timer.deinit()
    _heater_off()
    return {"heater": "off"}


@tools.tool("read_status", "책상 장치의 지금 상태를 읽는다: 실내 대신 쓰는 칩 온도(°C), 조명, 블라인드(%), 전열기, 버튼.")
def read_status():
    v = temp_adc.read_u16() * 3.3 / 65535
    left = None
    if state["heater_until"] is not None:
        left = max(0, state["heater_until"] - time.time()) // 60
    return {"temperature_c": round(27 - (v - 0.706) / 0.001721, 1), "light": "on" if led.value() else "off",
            "blind_percent": state["blind"], "heater": "on" if heater.value() else "off",
            "heater_minutes_left": left, "button_pressed": btn.value() == 0}
