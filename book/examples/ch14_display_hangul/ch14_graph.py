# ch14_graph.py — 가변저항 값을 실시간 그래프로 그린다
from machine import I2C, Pin, ADC
import framebuf
import time
import ssd1306

GW, GH = 128, 48                                  # 그래프 영역 크기

i2c = I2C(0, scl=Pin(21), sda=Pin(20), freq=400_000)
oled = ssd1306.SSD1306_I2C(128, 64, i2c)
pot = ADC(26)

graph = framebuf.FrameBuffer(bytearray(GW * GH // 8), GW, GH, framebuf.MONO_VLSB)
prev_y = GH - 1

while True:
    value = pot.read_u16()
    y = GH - 1 - value * (GH - 1) // 65535       # 값이 클수록 위쪽 (y가 작음)

    graph.scroll(-1, 0)                       # 왼쪽으로 한 칸
    graph.vline(GW - 1, 0, GH, 0)               # 비워진 오른쪽 끝 줄을 지운다
    graph.line(GW - 2, prev_y, GW - 1, y, 1)    # 이전 점과 새 점을 잇는다
    prev_y = y

    oled.fill(0)
    oled.text(f"POT {value * 100 // 65535:3d}%", 0, 0)
    oled.hline(0, 12, 128, 1)
    oled.blit(graph, 0, 16)                   # 그래프 영역을 화면 아래쪽에
    oled.show()
    time.sleep_ms(50)
