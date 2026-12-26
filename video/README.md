# 학습 동영상

시뮬레이터 사용법 한 편과 실습마다 한 편씩, 학생이 하듯 화면을 조작하며 설명하는 동영상을 만드는 도구입니다.
사람이 녹화하지 않습니다. 대본(`scripts/`)에 할 말과 할 일을 적으면 브라우저가 마우스와 키보드로 그대로 하고, 합성 음성이 읽습니다.
화면이나 실습이 바뀌면 다시 돌리면 됩니다. 동영상 파일은 저장소에 넣지 않습니다(`video/out/`).

## 한 편의 순서

1. 처음 화면
2. 부품: 목록에서 선택하고, 끌어서 꽂고, 속성을 맞춘다
3. 배선: 왜 거기에 연결하는지 설명하며 한 가닥씩
4. 코드: 한 줄씩 작성한다. 앞 영상에 없던 모듈, 클래스, 함수가 나오면 카드로 설명한다(카드에 머리글은 붙이지 않는다)
5. 실행
6. 디버깅: 흔한 실수를 일부러 하고, 어디를 보고 찾는지 보여 준 뒤 고친다
7. 확인: 실습을 열어 채점한다

## 만들기

`web/`에서 `npm run build`를 하고 `npx vite preview --port 4173`을 켜 둡니다. ffmpeg와 "Noto Sans CJK KR" 글꼴도 있어야 합니다.

음성은 Supertonic 3입니다. [sherpa-onnx 릴리스](https://github.com/k2-fsa/sherpa-onnx/releases/tag/tts-models)의
`sherpa-onnx-supertonic-3-tts-int8-2026-05-11.tar.bz2`를 풀고 `pip install sherpa-onnx numpy`를 합니다. 모델의 라이선스는 OpenRAIL-M입니다.

```bash
export VOICE=<모델을 푼 폴더>
node video/check.mjs                      # 처음 나온 이름을 모두 설명했는지
REHEARSE=1 node video/make.mjs ch04-1     # 소리와 기다림 없이 끝까지 되는지
node video/make.mjs ch04-1                # video/out/ch04-1.mp4와 .srt
```

| 환경 변수 | 뜻 |
|---|---|
| `VOICE` | 음성 모델 폴더 |
| `EARS` | 발음 검사(`listen.mjs`)에 쓰는 SenseVoice 모델 폴더(2024-07-17판) |
| `PYTHON` | sherpa-onnx가 있는 파이썬 |
| `OUT`, `PAGE`, `CHROMIUM` | 저장할 폴더, 페이지 주소, 브라우저 |
| `VOICE_ONLY=1` | 음성만 만든다 |

## 대본

`say`는 말, `do`는 그동안 하는 일입니다. 둘 다 끝나고 잠깐 쉰 뒤 다음으로 넘어갑니다. 말이 화면을 앞지르지 않도록 `do`가 있으면 `say`는 한 문장만 씁니다(`check.mjs`가 검사). 할 수 있는 일은 `studio.mjs`에 있습니다.
`{보이는 글|읽는 글}`로 읽는 법을 따로 적습니다. 자주 나오는 말은 `words.mjs`에 있습니다.
LED가 켜졌는지, 콘솔에 나왔는지는 `lit()`, `printed()`로 확인합니다. 말과 화면이 다르면 녹화가 멈춥니다.

## 유튜브에 올리기

`OUT=<영상이 있는 폴더> node video/youtube.mjs`를 실행하면 영상마다 제목, 설명, 태그를 적은 `<실습 id>.txt`와 재생목록의
`playlist.txt`가 생긴다. 설명의 차례는 `.srt`의 시각으로 만들므로 영상을 다시 찍으면 다시 실행한다. 주소는 `youtube.mjs`의 `LINKS`에 있다.
