# ch11_frame_test.py — 프레임 송수신 시험: UART1(센서 장치 역할) → UART0(수신 장치 역할)
from machine import UART, Pin, ADC
import struct
import time
import frame

BAUD = 115200
U0_TX, U0_RX = 0, 1
U1_TX, U1_RX = 4, 5        # 점퍼선: GP0 → GP5, GP4 → GP1
CMD_SENSOR = 0x01          # 명령 번호: 센서 값 보고
SEND_MS = 500              # 보내는 간격
CORRUPT_EVERY = 5          # 5번째 프레임마다 비트 하나를 일부러 바꿔 보냄

uart0 = UART(0, baudrate=BAUD, tx=Pin(U0_TX), rx=Pin(U0_RX))
uart1 = UART(1, baudrate=BAUD, tx=Pin(U1_TX), rx=Pin(U1_RX))
temp_adc = ADC(ADC.CORE_TEMP)
parser = frame.Parser()


def chip_temp():
    v = temp_adc.read_u16() * 3.3 / 65535
    return 27 - (v - 0.706) / 0.001721


# ---- 보내는 쪽 (센서 장치) ----
seq = 0


def send_sensor():
    global seq
    seq = (seq + 1) & 0xFF                         # 순번 0~255 반복
    temp_x100 = int(chip_temp() * 100)             # 27.38 °C → 2738 (정수로 보냄)
    data = struct.pack("<Bh", seq, temp_x100)      # 순번 1바이트 + 온도 2바이트
    pkt = bytearray(frame.build(CMD_SENSOR, data))
    if seq % CORRUPT_EVERY == 0:
        pkt[4] ^= 0x10                             # 전송 중 비트 하나가 바뀐 상황
    uart1.write(pkt)


# ---- 받는 쪽 (수신 장치) ----
last_seq = None


def on_frame(cmd, data):
    global last_seq
    if cmd != CMD_SENSOR or len(data) != 3:
        print("알 수 없는 프레임:", cmd, data)
        return
    s, t = struct.unpack("<Bh", data)
    if last_seq is not None:
        lost = (s - last_seq - 1) & 0xFF           # 순번이 건너뛴 개수
        if lost:
            print(f"  ※ 빠진 프레임 {lost}개 (#{(last_seq + 1) & 0xFF}부터)")
    last_seq = s
    print(f"수신 #{s:3d}  온도 {t / 100:.2f} °C   정상 {parser.ok}  오류 {parser.errors}")


last_send = time.ticks_ms()
while True:
    now = time.ticks_ms()
    if time.ticks_diff(now, last_send) >= SEND_MS:
        last_send = now
        send_sensor()

    n = uart0.any()
    if n:
        for b in uart0.read(n):
            result = parser.feed(b)
            if result:
                on_frame(*result)
    time.sleep_ms(5)
