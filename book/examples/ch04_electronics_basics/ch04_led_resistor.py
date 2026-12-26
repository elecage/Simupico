# ch04_led_resistor.py — LED 직렬 저항 계산기
E12 = (10, 12, 15, 18, 22, 27, 33, 39, 47, 56, 68, 82)


def next_e12(ohms):
    """ohms 이상인 가장 작은 E12 표준 저항값을 돌려준다."""
    multiplier = 1
    while True:
        for base in E12:
            value = base * multiplier
            if value >= ohms:
                return value
        multiplier *= 10


def led_resistor(v_supply, v_led, i_ma):
    """전원 전압, LED 순방향 전압, 목표 전류(mA)로 저항을 고른다."""
    v_r = v_supply - v_led
    r_exact = v_r / (i_ma / 1000)
    r_std = next_e12(r_exact)
    i_real = v_r / r_std * 1000
    print(f"저항 전압 {v_r:.2f} V")
    print(f"계산값 {r_exact:.0f} Ω → 표준값 {r_std} Ω")
    print(f"실제 전류 {i_real:.2f} mA")
    return r_std


led_resistor(3.3, 2.0, 4)    # 빨간 LED, GPIO 직접 구동
print()
led_resistor(5.0, 3.0, 10)   # 흰색 LED, 5V 전원
