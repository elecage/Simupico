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
- 폭이 760px 이하이면 회로·코드·시리얼을 탭으로 나눕니다.

## 쓰레기 수집

MicroPython은 C 스택을 훑어 쓰는 객체를 찾습니다. WebAssembly에서는 포인터가 스택이 아니라 지역 변수에 있어
그대로는 찾지 못합니다. 링크할 때 `--spill-pointers`로 포인터를 스택에 복사해 둡니다. Asyncify보다 먼저 돌아야 하므로
`port/wasm-opt-spill.py`가 순서를 바꿉니다.

## 아직 없는 것

- PIO, DMA, `_thread`
- WiFi, 블루투스
- `@micropython.viper`. 정수 규칙이 파이썬과 달라서, 다른 결과를 내는 대신 오류로 남겨 둡니다.
