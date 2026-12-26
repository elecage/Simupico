# ch11_usb_command.py — LED를 깜빡이면서 USB 시리얼 명령 처리 (비차단)
import sys
import select
import time
from machine import Pin, ADC

MAX_LINE = 64               # 한 줄의 최대 길이 (넘는 글자는 버림)
MIN_BLINK_MS = 50

led = Pin("LED", Pin.OUT)
temp_adc = ADC(ADC.CORE_TEMP)

poller = select.poll()
poller.register(sys.stdin, select.POLLIN)

line = ""
blink_ms = 500
blinking = True


def read_line():
    """도착한 글자를 모으고, 줄이 완성되면 돌려준다. 완성되지 않았으면 None."""
    global line
    while poller.poll(0):                 # 읽을 글자가 있는 동안만 반복
        ch = sys.stdin.read(1)
        if ch in ("\r", "\n"):            # 줄 끝 (Enter)
            if line:
                done, line = line, ""
                return done
        elif len(line) < MAX_LINE:
            line += ch
    return None


def chip_temp():
    v = temp_adc.read_u16() * 3.3 / 65535
    return 27 - (v - 0.706) / 0.001721


def handle(cmd):
    """명령 한 줄을 처리하고 결과를 한 줄로 답한다."""
    global blink_ms, blinking
    words = cmd.strip().lower().split()
    if not words:
        return
    if words[0] == "blink" and len(words) == 2 and words[1].isdigit():
        blink_ms = max(MIN_BLINK_MS, int(words[1]))
        blinking = True
        print("OK BLINK", blink_ms)
    elif words[0] == "off":
        blinking = False
        led.off()
        print("OK OFF")
    elif words[0] == "temp":
        print(f"TEMP {chip_temp():.1f}")
    elif words[0] == "help":
        print("명령: blink <ms>, off, temp, help")
    else:
        print("ERR", cmd)


print("명령: blink <ms>, off, temp, help")
last = time.ticks_ms()
try:
    while True:
        cmd = read_line()
        if cmd:
            handle(cmd)
        now = time.ticks_ms()
        if blinking and time.ticks_diff(now, last) >= blink_ms:
            last = now
            led.toggle()
        time.sleep_ms(5)
finally:
    led.off()
