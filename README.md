# Simupico

**[시뮬레이터 실행하기](https://elecage.github.io/Simupico/)** · [교재 「라즈베리파이 피코 2W 레이드」](https://wikidocs.net/book/21671)

라즈베리 파이 피코 2 W를 웹 브라우저에서 돌리는 시뮬레이터입니다. 부품을 연결하고 MicroPython 코드를 고쳐 가며
실습하는 것을 목표로 만들고 있습니다. 화면과 회로 엔진은 [Simucleo](https://github.com/elecage/Simucleo)에서 가져오고,
실험은 「라즈베리파이 피코 2W 레이드」를 따라갑니다.

교재의 프로그램을 선택해 열면 배선된 회로가 함께 나옵니다. 코드를 수정해 실행하고, 버튼과 가변저항을 만지고, 시리얼 콘솔로 보드와 대화합니다.
컴퓨터와 스마트폰에서 씁니다.

Wi-Fi 실습은 시뮬레이터 안의 가상 공유기에서 합니다. 피코가 띄운 웹 페이지를 가상 휴대폰으로 열고, MQTT로 홈 어시스턴트와 주고받고,
PC에서 새 버전을 보내 봅니다. 여러분의 Wi-Fi와 인터넷에는 접속하지 않습니다.

텔레그램으로 피코에게 말을 걸고 LLM이 도구를 고르게 하는 실습도 됩니다. 텔레그램 서버도 LLM도 시뮬레이터 안의 흉내이고,
LLM은 정해 둔 낱말만 알아듣습니다. 토큰이나 API 키는 필요 없습니다.

4~39장과 49·50장에는 스스로 풀어 보는 실습이 82개 있습니다. "확인하기"를 누르면 시뮬레이터가 버튼을 누르고 센서를 흔들고 공유기를 끄고 휴대폰으로 웹 페이지를 열며 채점하고,
어느 때 무엇이 달랐는지 알려 줍니다.

블루투스 실습은 가상 휴대폰의 BLE 앱으로 합니다. 피코의 광고를 스캔하고, 연결해서 값을 읽고 명령을 보냅니다.
여러분의 휴대폰에는 잡히지 않습니다.

PIO, DMA, 두 번째 코어(`_thread`)도 돕니다. PIO로 만든 UART와 엔코더, DMA로 모으는 오실로스코프, 레이더 스피드건, 미니 컨베이어까지
교재의 회로대로 실험합니다. 다음에 만들 것은 [docs/plan.md](docs/plan.md)에 있습니다.

## 어떻게 동작하나

RP2350의 기계어를 흉내 내지 않습니다. 실제 보드에 올리는 MicroPython v1.29.0의 소스를 WebAssembly로 빌드하고,
그 아래의 pico-sdk만 가상 하드웨어로 바꿉니다. 그래서 `machine` 모듈의 동작과 오류 메시지는 실물과 같은 코드에서 나오고,
휴대폰에서도 돌릴 만큼 가볍습니다. 자세한 것은 [docs/architecture.md](docs/architecture.md)에 있습니다.

## 빌드

Emscripten, Rust(wasm32-unknown-unknown), wasm-bindgen-cli 0.2.130, Python 3, Node.js 22 이상이 필요합니다.

```bash
port/fetch.sh
```

```bash
make -C port -j4
```

```bash
npm run board
```

여기까지 되면 `web/`에서 화면을 띄웁니다.

```bash
npm install
```

```bash
npm run book
```

```bash
npm run dev
```

화면 없이 프로그램 하나만 돌릴 수도 있습니다.

```bash
node tests/run.mjs 프로그램.py --seconds 5
```

교재의 예제는 `book/examples`에 있습니다. 교재 라이브러리까지 함께 올려 모두 돌려 보려면 다음 명령을 씁니다.

```bash
npm run test:book
```

## 라이선스

MIT. 교재의 예제 코드도 MIT이고, 함께 든 한글 글꼴은 SIL OFL 1.1입니다([book/README.md](book/README.md)). MicroPython은 MIT, lwIP는 BSD 라이선스이고, 저작권은 각 저작자에게 있습니다.
무선 칩 드라이버(cyw43-driver)는 라이선스 때문에 쓰지 않고 새로 만들었습니다([docs/architecture.md](docs/architecture.md#네트워크)).
