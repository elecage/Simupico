# Simupico

라즈베리 파이 피코 2 W 웹 시뮬레이터. MicroPython 원본을 WebAssembly로 빌드해 가상 하드웨어 위에서 돌린다.
구조는 docs/architecture.md, 할 일은 docs/plan.md.

## 빌드 순서

1. `port/fetch.sh` — MicroPython v1.29.0을 `port/upstream`에 받고 `port/patches`를 적용한다.
2. `npm run port -- -j4` — `emcc`가 PATH에 있어야 한다. qstr이나 설정을 크게 바꾼 뒤 이상하면 `port/build`를 지우고 다시 한다.
3. `npm run board` — `crates/`를 고친 뒤마다. wasm-bindgen-cli는 0.2.130이어야 한다.
4. `npm test`
5. `npm run test:book` — 교재 프로그램을 모두 돌려 `book/status.json`과 비교한다. 일부만: `node tests/book.mjs ch12`.
   결과가 좋아졌으면 `node tests/book.mjs --update`로 갱신하고 `docs/plan.md`의 표도 고친다.

화면은 `web/`에서: `npm run build`(교재 자료 생성과 타입 검사 포함), `npm test`, `npm run test:programs`(장별 회로로 프로그램 실행),
`npm run e2e -- --trace off`(`dist/`를 검사한다. 다른 브라우저를 쓰려면 `CHROMIUM`에 경로).

`port/upstream`, `port/build`, `crates/board/pkg`, `target`은 커밋하지 않는다.

## 규칙

- 화면에 보이는 한국어는 `t("…")`로 감싸고 영어를 `web/src/i18n/en/`에 넣는다. 빠지거나 남으면 `npm test`가 실패한다.
- 장의 회로는 `web/src/book/circuits.ts`에 교재 그림의 구멍 위치대로 적고, `web/test/circuits.test.ts`에 배선을 적어 둔다.

- 원본을 고쳤으면 `git -C port/upstream diff -- py extmod ports > port/patches/simulator.patch`로 패치를 갱신한다.
  고치는 곳은 되도록 적게 두고, 하드웨어 동작은 `port/sim.c`와 `crates/board`에 둔다.
- `crates/circuit`은 Simucleo의 회로 엔진이다. 핀 이름만 `GPn`으로 다르다.
- 실물과 다르게 동작하느니 "지원하지 않음" 오류를 낸다. 확인하지 않은 수치는 문서에 추정이라고 적는다.
- 네트워크는 `host/net/`에 있고 시험은 `tests/net.test.mjs`, 텔레그램과 LLM은 `tests/agent.test.mjs`다. 무선 드라이버는 직접 만든 `port/wifi.c`다.
  라이선스 때문에 cyw43-driver의 소스를 받거나 옮기지 않는다.
- 블루투스는 직접 만든 스택 `port/ble.c`와 휴대폰 앱 `host/net/ble.mjs`이고 시험은 `tests/ble.test.mjs`다.
  라이선스 때문에 BTstack의 소스를 받거나 옮기지 않는다.
- 실습은 `web/src/lessons/`의 `basics.ts`(4~10장), `devices.ts`(11~22장), `network.ts`(23~28장), `smart.ts`(29장부터)에 넣고, `web/test/`의 같은 묶음(`lessons`, `devices`, `network`, `smart.test.ts`)에 정답과 흔한 오답을 함께 적는다. 교재의 연습 문제는 옮기지 않는다.
- 문서는 한국어, 코드 주석과 커밋 메시지는 영어로 쓴다.
- `book/`은 교재 저장소의 예제 코드와 `lib`이다(저자 허락, MIT. 글꼴은 OFL). 직접 고치지 말고 `scripts/import-book.mjs`로 다시 가져온다.
  교재의 원고와 저장소는 비공개다. 원고, 설명서, 도면은 옮기지 않는다.
- 동영상 대본은 `video/scripts/<실습 id>.mjs`이다. 새로 나오는 이름은 `teaches`와 카드에 넣는다(`npm test`가 검사). 실습 제목이나 화면의 글을 바꾸면 대본도 고친다. 한국어 문체는 docs/style.md를 따른다. 만들 때는 스킬 `exercise-video`를 사용한다.
- `main`에 올리면 CI가 시험한 `web/dist`가 https://elecage.github.io/Simupico/ 에 배포된다. 사이트에 새 오픈소스를 넣으면 `web/scripts/book.mjs`의 `writeLicenses()`에도 넣는다(npm 패키지는 자동).
