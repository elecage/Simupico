# ch28_provision.py — 저장된 Wi-Fi로 접속하고, 안 되면 설정 모드로 들어간다
import provision
import wifi

print("설정 모드 AP:", provision.ap_name(), provision.ap_password())   # 스티커에 적어 둘 값
wlan = provision.connect_or_setup()         # 접속되어야 이 줄을 넘어간다
print("접속:", wifi.ip(wlan))
