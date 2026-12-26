# ch22_battery_life.py — 깨어 있는 시간과 잠든 시간의 전류로 평균 전류와 배터리 수명을 계산한다
# 피코에서도, PC의 파이썬에서도 실행된다. 아래 값은 직접 잰 값으로 바꾼다

CAPACITY_MAH = 2000                 # AA 알칼라인 3개 직렬 (용량은 1개와 같다)
USABLE = 0.8                        # 끝까지 쓸 수 없는 몫, 자가 방전, 온도를 고려한 비율
I_ACTIVE_MA = 25.0                  # 깨어서 측정하는 동안의 전류 (가정값: 직접 잰다)
T_ACTIVE_S = 0.3                    # 한 번 깨어 있는 시간
I_SLEEP_MA = 1.5                    # 잠든 동안의 전류 (가정값: 직접 잰다)
I_ALWAYS_MA = 0.0225                # 늘 흐르는 전류: 배터리 분압 저항 4.5V ÷ 200kΩ


def average_ma(interval_s):
    t_sleep = interval_s - T_ACTIVE_S
    q = I_ACTIVE_MA * T_ACTIVE_S + I_SLEEP_MA * t_sleep     # 한 주기의 전하 (mA·s)
    return q / interval_s + I_ALWAYS_MA


def life_days(i_ma):
    return CAPACITY_MAH * USABLE / i_ma / 24


print("주기      평균 전류    수명")
for interval in (1, 10, 60, 600):
    i = average_ma(interval)
    print("{:>4}초  {:>8.3f}mA  {:>6.1f}일".format(interval, i, life_days(i)))
print("늘 깨어 있을 때: {:.1f}일".format(life_days(I_ACTIVE_MA + I_ALWAYS_MA)))
