# line/config.py — 미니 컨베이어 공정의 설정 (48.1절). 보드의 /settings.json이 바꾼 값만 덮어쓴다 (28장)
"""위치는 모두 벨트 위의 mm. 0은 부품을 올리는 곳, 벨트는 +x 쪽으로 흐른다.

  S1(입구, 길이 측정)  S2(배출 앞 확인)  배출기  S3(출구, 양품 확인)
      50mm               200mm          250mm      380mm
"""
TICK_MS = 10                    # 속도 제어 주기
CPR = 1400                      # 구동 롤러 1회전당 엔코더 카운트 (18장, 2체배)
ROLLER_D = 20.0                 # 구동 롤러 지름 [mm]

DEFAULTS = {
    "line": "line1",            # MQTT 토픽의 설비 이름
    "broker": "192.168.0.50",   # Mosquitto가 도는 PC의 IP 주소
    "speed": 80.0,              # 벨트 속도 [mm/s]
    "accel": 200.0,             # 가감속 [mm/s²]
    "mm_per_count": 3.14159265 * ROLLER_D / CPR,     # 약 0.0449mm. 48.2절에서 1m를 돌려 잰다
    "kff": 0.45,                # 앞먹임 [%/(mm/s)]: 80mm/s → 36%
    "kp": 0.6,                  # [%/(mm/s)]
    "ki": 3.0,                  # [%/(mm/s)/s]
    "x_s1": 50.0, "x_s2": 200.0, "x_push": 250.0, "x_s3": 380.0,
    "push_ms": 120,             # 팔을 내민 뒤 불량품을 밀어낼 때까지의 시간 (부록 G의 팔은 70°까지 도는 시간)
    "push_hold_ms": 150,        # 팔을 내민 채 기다리는 시간
    "push_rest": 0,             # 배출 서보의 쉼 각도 (팔이 벨트와 나란히, 부록 G)
    "push_out": 70,             # 배출 서보의 내민 각도 (팔이 벨트를 가로지른다). 거꾸로 돌면 두 값을 바꾼다
    "good_len": [25.0, 35.0],   # 양품 길이 범위 [mm]
    "match_mm": 12.0,           # 센서에서 기다리는 위치와 실제 위치의 허용 차이
    "state_hz": 5,              # 상태 발행 주기
    "speed_max": 150.0,         # 명령으로 바꿀 수 있는 최고 속도 (48.5절)
    "debug": False,             # true면 시험용 명령 {"hang": 초}를 받는다 (48.9절)
}


def mm_s_to_q8(cfg, v):
    """mm/s → law의 속도 단위(카운트/주기 × 256)."""
    return round(v / cfg["mm_per_count"] * TICK_MS / 1000 * 256)


def gains_to_int(cfg):
    from line import law
    q = mm_s_to_q8(cfg, 1.0)                        # 1mm/s가 law의 속도 몇 단위인가
    return {
        law.KFF: round(cfg["kff"] * 100 * 256 / q),     # 0.01% × 256 / (속도 단위)
        law.KP: round(cfg["kp"] * 100 * 256 / q),
        law.KI: round(cfg["ki"] * 100 * TICK_MS / 1000 * 256 * 256 / q),
        law.ACC: max(1, round(cfg["accel"] * TICK_MS / 1000 * q)),
    }
