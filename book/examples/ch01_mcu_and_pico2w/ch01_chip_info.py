# ch01_chip_info.py
# 1.6 보드·펌웨어·칩 리비전(스테핑) 정보 출력
# 근거: RP2350 Datasheet, Appendix C. Hardware revision history
#   A2 : CHIP_ID.REVISION = 2
#   A3 : CHIP_ID.REVISION = 3, 부트롬 버전 바이트(주소 0x13) = 3
#   A4 : CHIP_ID.REVISION = 3, 부트롬 버전 바이트(주소 0x13) = 4
import machine
import os
import sys
import binascii

SYSINFO_CHIP_ID = 0x40000000          # RP2350 칩 정보 레지스터 주소
BOOTROM_VERSION = 0x00000013          # 부트롬 버전 바이트 주소


def stepping_name(revision, rom_version):
    """CHIP_ID 리비전과 부트롬 버전으로 스테핑 이름을 구한다."""
    if revision == 2:
        return "A2"
    if revision == 3:
        return {3: "A3", 4: "A4"}.get(rom_version, "A3 이후 (부트롬 %d)" % rom_version)
    return "알 수 없음"


print("보드     :", os.uname().machine)
print("펌웨어   :", sys.version)
print("CPU 클럭 :", machine.freq() // 1_000_000, "MHz")
print("고유 ID  :", binascii.hexlify(machine.unique_id()).decode())

chip_id = machine.mem32[SYSINFO_CHIP_ID] & 0xFFFFFFFF
revision = chip_id >> 28
rom_version = machine.mem8[BOOTROM_VERSION]

print("CHIP_ID  : 0x%08X" % chip_id)
print("  리비전 :", revision)
print("  제품   : 0x%04X" % ((chip_id >> 12) & 0xFFFF))
print("부트롬   :", rom_version)
print("스테핑   :", stepping_name(revision, rom_version))

if revision == 2:
    print()
    print("주의: A2 칩입니다. 정오표 RP2350-E9의 영향을 받습니다.")
    print("      버튼 입력은 내장 풀업을 사용하세요. (6.6절)")
