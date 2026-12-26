# 교재의 예제 코드

「라즈베리파이 피코 2W 레이드」의 예제(`examples/`)와 라이브러리(`lib/`) 가운데 보드에서 도는 파일입니다.
저자의 허락을 받아 교재 저장소에서 그대로 옮겼습니다. 가져온 커밋은 `SOURCE`에 있습니다.

여기서 고치지 않습니다. 교재 저장소에서 고친 뒤 다시 가져옵니다.

```bash
node scripts/import-book.mjs ../pico2w-micropython-book
```

교재의 원고, 설명서, 도면, 컴퓨터와 Colab에서 도는 프로그램은 들어 있지 않습니다.

## 라이선스

- 코드: MIT. 저작권 표시는 [LICENSE](LICENSE)에 있습니다.
- `examples/ch14_display_hangul/fonts/`: 원본 글꼴의 비트맵을 바꾼 파일이고 SIL Open Font License 1.1을 따릅니다. MIT가 아닙니다.
  - `galmuri*.hgf`: 갈무리, Copyright © 2019–2025 Lee Minseo, https://github.com/quiple/galmuri (`OFL-Galmuri.txt`)
  - `jamo844.bin`: Neo둥근모, Copyright © 2017–2021 Eunbin Jeong (Dalgona.), https://github.com/neodgm/neodgm (`OFL-NeoDunggeunmo.txt`)
