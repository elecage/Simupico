# ch27_bthome.py — 연결 없이 광고에 온도를 실어 보내는 BLE 비콘 (BTHome v2 형식)
# 홈 어시스턴트의 BTHome 통합이 블루투스로 직접 받아 센서로 등록한다
from machine import ADC
import bluetooth
import struct
import time

NAME = b"pico-bthome"
INTERVAL_S = 10                     # 값을 바꾸는 간격
ADV_INTERVAL_US = 1_000_000         # 광고 간격 1초 (짧을수록 잘 잡히지만 전류가 는다)
BTHOME_UUID = 0xFCD2                # BTHome 서비스 데이터 UUID
DEVICE_INFO = 0x40                  # BTHome v2, 암호화 없음, 정기 전송
OBJ_PACKET, OBJ_TEMP = 0x00, 0x02   # 패킷 번호(uint8), 온도(sint16, 0.01°C) — 번호 순서대로 넣는다

ble = bluetooth.BLE()
ble.active(True)
sensor = ADC(ADC.CORE_TEMP)


def ad(ad_type, data):
    """광고 데이터 한 덩어리: [길이][종류][데이터]."""
    return bytes((len(data) + 1, ad_type)) + data


def payload(packet_id, temp_c):
    service_data = struct.pack("<HBBBBh", BTHOME_UUID, DEVICE_INFO,
                               OBJ_PACKET, packet_id, OBJ_TEMP, int(temp_c * 100))
    return (ad(0x01, b"\x06")              # 플래그: 일반 검색 가능, 클래식 블루투스 없음
            + ad(0x16, service_data)       # 16비트 UUID 서비스 데이터
            + ad(0x09, NAME))              # 기기 이름


def chip_temp():
    v = sensor.read_u16() * 3.3 / 65535
    return 27 - (v - 0.706) / 0.001721


n = 0
while True:
    t = chip_temp()
    adv = payload(n, t)
    ble.gap_advertise(ADV_INTERVAL_US, adv_data=adv, connectable=False)
    print("광고 {}바이트: 패킷 {} 온도 {:.2f}".format(len(adv), n, t))
    n = (n + 1) & 0xFF                 # 받는 쪽은 번호가 바뀌어야 새 값으로 본다
    time.sleep(INTERVAL_S)
