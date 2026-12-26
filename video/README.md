# 학습 동영상

시뮬레이터 사용법 한 편과 실습마다 한 편씩, 학생이 하듯 화면을 조작하며 설명하는 동영상을 만드는 도구이다.
사람이 녹화하지 않는다. 대본(`scripts/`)에 할 말과 할 일을 적으면 브라우저가 마우스와 키보드로 그대로 하고, 합성 음성이 읽는다.
화면이나 실습이 바뀌면 다시 실행하면 된다. 동영상 파일은 저장소에 넣지 않는다(`video/out/`).

## 한 편의 순서

1. 처음 화면
2. 부품: 목록에서 선택하고, 끌어서 꽂고, 속성을 맞춘다
3. 배선: 왜 거기에 연결하는지 설명하며 한 가닥씩
4. 코드: 한 줄씩 작성한다. 앞 영상에 없던 모듈, 클래스, 함수가 나오면 카드로 설명한다(카드에 머리글은 붙이지 않는다)
5. 실행
6. 디버깅: 흔한 실수를 일부러 하고, 어디를 보고 찾는지 보여 준 뒤 고친다
7. 확인: 실습을 열어 채점한다

## 만들기

Claude Code에서는 `/exercise-video ch04-2`처럼 스킬(`.claude/skills/exercise-video/`)로 대본부터 만든다. 직접 할 때는 이렇게 한다.

```bash
video/setup.sh                            # 처음 한 번: 음성과 발음 검사 모델, 파이썬을 video/.tools에
node video/circuit.mjs ch04-1             # 대본에 필요한 실습 정보: 코드, 부품의 구멍, 점퍼선
node video/text.mjs ch04-1                # 대본을 글로 읽기
node video/produce.mjs --rehearse ch04-1  # 페이지 빌드, 예행연습, 음성, 발음 검사
node video/produce.mjs ch04-1             # 녹화, 시간 재기, 유튜브 설명까지. 결과는 video/out/pack
node video/produce.mjs --resume ch04-1    # 녹화가 도중에 멈췄을 때. 이미 녹화한 영상은 건너뛴다
```

`produce.mjs`는 `check.mjs`(설명하지 않은 이름, 문체), `make.mjs`(녹화), `listen.mjs`(발음), `measure.py`(싱크),
`youtube.mjs`(설명)를 차례로 부른다. 각각 따로 실행할 수도 있다. 이때는 `web/`에서 `npx vite preview --port 4173`을 켜 둔다.

음성은 [sherpa-onnx](https://github.com/k2-fsa/sherpa-onnx)로 실행하는 Supertonic 3이고, 모델의 라이선스는 OpenRAIL-M이다.

| 환경 변수 | 뜻 |
|---|---|
| `VOICE` | 음성 모델 폴더 (없으면 `setup.sh`가 받은 것) |
| `EARS` | 발음 검사(`listen.mjs`)에 쓰는 SenseVoice 모델 폴더(2024-07-17판, 없으면 `setup.sh`가 받은 것) |
| `PYTHON` | sherpa-onnx가 있는 파이썬 |
| `OUT`, `PAGE`, `CHROMIUM` | 저장할 폴더(`produce.mjs`는 `OUT`만 따른다), 페이지 주소, 브라우저 |
| `VOICE_ONLY=1` | 음성만 만든다 |

## 대본

`say`는 말, `do`는 그동안 하는 일이다. 둘 다 끝나고 잠깐 쉰 뒤 다음으로 넘어간다. 말이 화면을 앞지르지 않도록 `do`가 있으면 `say`는 한 문장만 쓴다(`check.mjs`가 검사). 할 수 있는 일은 `studio.mjs`에 있다.
`{보이는 글|읽는 글}`로 읽는 법을 따로 적는다. 자주 나오는 말은 `words.mjs`에 있다.
LED가 켜졌는지, 콘솔에 나왔는지는 `lit()`, `printed()`로 확인한다. 말과 화면이 다르면 녹화가 멈춘다.

## 유튜브에 올리기

`OUT=<영상이 있는 폴더> node video/youtube.mjs`를 실행하면 영상마다 제목, 설명, 태그를 적은 `<실습 id>.txt`와 재생목록의
`playlist.txt`가 생긴다. 설명의 차례는 `.srt`의 시각으로 만들므로 영상을 다시 찍으면 다시 실행한다. 주소는 `youtube.mjs`의 `LINKS`에 있다.
