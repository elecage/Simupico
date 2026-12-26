# 구조

## 무엇을 흉내 내나

| 층 | 실물 | Simupico |
|---|---|---|
| 사용자 코드 | `.py` | 같은 `.py` |
| 인터프리터, 표준 모듈 | MicroPython v1.29.0 | 같은 소스를 WebAssembly로 빌드 |
| `machine` 모듈 | `ports/rp2/machine_*.c` | 같은 소스 |
| pico-sdk | 레지스터를 직접 다룸 | `port/simsdk.h`, `port/sim.c` |
| 핀 바깥 | 실제 회로 | `crates/board`와 Simucleo의 회로 엔진 `crates/circuit` |

두 WebAssembly 모듈은 `host/board-host.mjs`가 잇습니다. 함수 목록은 `port/simhost.h`에 있습니다.

원본에서 고친 곳은 `port/patches/`에 모아 둡니다. 명령 수 세기, `machine.mem32`, 소프트웨어 I2C, UART의 데이터 레지스터,
`@micropython.native`, C 안에서 도는 반복의 시간입니다.

## 시간

시간은 실제 시계가 아니라 실행한 바이트코드 수로 흐릅니다. 바이트코드 하나를 150 MHz에서 110 ns로 칩니다.
아직 실물로 맞춰 보지 않은 값이라, 실행 속도를 재는 실험의 숫자는 실물과 다를 수 있습니다.
`sleep`은 다음 사건(타이머, 핀 변화, 받은 글자)까지 시계를 한 번에 옮깁니다. I2C·SPI·UART·네오픽셀 전송과
플래시 지우기는 걸리는 만큼 시계를 돌립니다.

같은 프로그램은 언제나 같은 결과를 냅니다. 화면에서는 `js_yield`가 가상 시계를 실제 시계에 맞춰 기다립니다.
이때 C 코드를 중간에서 멈췄다 잇는 일은 Emscripten의 Asyncify가 맡습니다.

## 화면

`web/`은 Vite, React, SVG로 만든 화면입니다. 회로판(`editor/Canvas.tsx`)과 부품 그림(`parts/`)은 Simucleo에서 가져왔습니다.

- 시뮬레이션은 `sim/worker.ts`에서 돕니다. 실행할 때마다 MicroPython을 새로 만들고, 플래시 내용만 다음 실행과 리셋 뒤로 넘깁니다.
  다른 프로젝트를 열면 플래시를 지웁니다.
- 워커는 `yield`에서 가상 시계를 실제 시계에 맞춥니다. 기기가 느려 0.1초 넘게 뒤처지면 따라잡지 않고 천천히 가며, 화면에 속도를 표시합니다.
- 실행 전에 교재의 `lib`, 데이터 파일, 프로젝트의 파일을 보드에 복사합니다. `scripts/book.mjs`가 `book/`에서 이 자료를 만듭니다.
- 프로젝트는 브라우저(IndexedDB)에 저장하고, `.simupico.json` 파일로 내보내거나 엽니다.
- 주소에 `?p=ch05_blink`처럼 교재 프로그램 이름을 붙이면 그 프로그램이 열립니다.
- 폭이 760px 이하이면 회로·코드·시리얼·네트워크를 탭으로 나눕니다.

## 네트워크

`network`, `socket`, `ntptime`, `requests`, `mip`, `asyncio` 스트림은 실제 보드와 같은 소스이고, 그 아래의 TCP/IP도 같은 lwIP입니다.
다른 것은 무선 칩의 드라이버부터입니다.

| 층 | 실물 | Simupico |
|---|---|---|
| `network`, `socket` | `extmod/network_cyw43.c`, `extmod/modlwip.c` | 같은 소스 |
| TCP/IP, DHCP, mDNS | lwIP | 같은 소스 |
| 무선 칩 드라이버 | cyw43-driver | `port/wifi.c` |
| 공유기와 그 너머 | 실제 기기 | `host/net/` |

실제 cyw43-driver의 라이선스는 비상업 용도이거나 라즈베리 파이의 칩에서 돌릴 때만 쓸 수 있게 되어 있습니다. 그래서 그 소스를 쓰지 않고,
MicroPython이 부르는 함수만 `port/lib/cyw43-driver/src/cyw43.h`와 `port/wifi.c`에 새로 만들었습니다. 이더넷 프레임이 이 경계를 넘나듭니다.

`host/net/`에 있는 기기:

| 주소 | 무엇 |
|---|---|
| 192.168.0.1 | 공유기 `my-ssid`: DHCP와 DNS. 보드에는 192.168.0.23을 줍니다 |
| 192.168.0.10 | PC: 포트 8000의 웹 서버(`POST /data`, 업데이트 파일), 모든 UDP 포트 |
| 192.168.0.30 | 휴대폰: 브라우저. 보드가 켠 AP에도 접속합니다 |
| 192.168.0.50 | 홈 서버: MQTT 브로커(`pico` / `pico-password`)와 홈 어시스턴트의 자동 등록 |
| 인터넷 | NTP 서버, `api.open-meteo.com`(지어낸 날씨), `micropython.org`의 mip 목록, `test.mosquitto.org` |

브라우저 밖으로는 아무것도 나가지 않습니다. 보드가 보낸 웹 페이지는 권한을 막은 프레임에서 열고, 그 안의 `fetch`, 링크, 폼만
가상 휴대폰을 거쳐 보드로 보냅니다(`web/src/net/bridge.ts`).

네트워크는 보드가 꺼지거나 잠든 동안에도 돕니다. 그래서 전원이 끊긴 보드의 Last Will이 발행되고, 업데이트는 재시작을 거쳐 이어집니다.
딥 슬립 중에 "지금 깨우기"를 누르면 남은 시간이 지난 것으로 칩니다.

실물과 다른 점:

- TLS는 암호화하지 않습니다. 이름, 유효 기간, 루트 인증서를 검사하는 것과 쓰는 메모리, 걸리는 시간만 흉내 냅니다(`port/modules/tls.py`).
  서버 쪽 TLS와 DTLS는 지원하지 않습니다.
- 접속 시간, 검색 시간, 지연, 절전 모드의 응답 시간, TLS 악수 시간은 추정입니다. 패킷은 잃어버리지 않습니다.
- 검색 결과의 보안 번호는 WPA2를 5, WPA/WPA2 혼합을 7로 줍니다. 실물에서 확인하지 않았습니다.
- `mip`은 미리 컴파일한 `.mpy` 대신 `.py`를 받습니다. `umqtt.simple`, `umqtt.robust`, `ssd1306`, `sdcard`만 있습니다.
- `cryptolib`과 PPP는 없습니다.

## 블루투스

`bluetooth` 모듈과 `aioble`은 실제 보드와 같은 소스입니다. 다른 것은 그 아래의 스택입니다.

| 층 | 실물 | Simupico |
|---|---|---|
| `aioble` | micropython-lib | 같은 소스 |
| `bluetooth` | `extmod/modbluetooth.c` | 같은 소스 |
| BLE 스택 | BTstack | `port/ble.c` |
| 휴대폰과 수신기 | 실제 기기 | `host/net/ble.mjs` |

BTstack은 개인·비상업 용도로만 무료이고, 라즈베리 파이가 산 라이선스는 피코에서 돌릴 때만 해당합니다. 그래서 그 소스를 쓰지 않고
`modbluetooth.c`가 부르는 함수를 새로 만들었습니다. 무선 패킷은 흉내 내지 않고 "연결됨", "읽기", "쓰기", "알림" 같은 일을 주고받습니다.

실물에 맞춘 것은 BTstack과 MicroPython의 소스에서 확인한 동작입니다.

- 연결은 하나만 받습니다. 연결된 동안에는 광고가 멈추고, 끊기면 프로그램이 시키지 않아도 다시 광고합니다.
- MTU는 23에서 시작해 알림 하나에 20바이트까지 갑니다. 휴대폰이 늘려 달라고 하면 늘어납니다.
- 특성은 20바이트까지 받고 나머지는 잘립니다. `gatts_set_buffer`나 `aioble`의 `max_len`으로 늘립니다.
- 블루투스 주소는 Wi-Fi 주소보다 1 큽니다. 휴대폰의 주소는 임의 주소입니다.

실물과 다른 점:

- 연결 시간, 연결 간격(45 ms), 서비스를 찾는 시간, 신호 세기, 끊긴 것을 알아채는 시간(5초)은 추정입니다. 패킷은 잃어버리지 않습니다.
- 피코가 다른 기기에 연결하는 것, 페어링, L2CAP 채널은 지원하지 않습니다. 스캔하면 이웃의 광고 두 개가 잡힙니다.
- 휴대폰은 알림을 받을지 연결할 때마다 새로 고릅니다.
- 홈 어시스턴트는 암호화하지 않은 BTHome v2만 읽습니다.

## 쓰레기 수집

MicroPython은 C 스택을 훑어 쓰는 객체를 찾습니다. WebAssembly에서는 포인터가 스택이 아니라 지역 변수에 있어
그대로는 찾지 못합니다. 링크할 때 `--spill-pointers`로 포인터를 스택에 복사해 둡니다. Asyncify보다 먼저 돌아야 하므로
`port/wasm-opt-spill.py`가 순서를 바꿉니다.

## 아직 없는 것

- PIO, DMA, `_thread`
- `@micropython.viper`. 정수 규칙이 파이썬과 달라서, 다른 결과를 내는 대신 오류로 남겨 둡니다.
