#!/usr/bin/env bash
# Installs what the videos need into video/.tools: the voice, the ears that check
# it, and a Python for both. ffmpeg and the Korean font come from the system (apt).
set -euo pipefail
cd "$(dirname "$0")"
mkdir -p .tools
need=()
command -v ffmpeg >/dev/null || need+=(ffmpeg)
fc-list 2>/dev/null | grep -q "Noto Sans CJK" || need+=(fontconfig fonts-noto-cjk)
if [ ${#need[@]} -gt 0 ]; then
  if [ "$(id -u)" = 0 ]; then apt-get update -qq && apt-get install -y -qq --no-install-recommends "${need[@]}"
  else echo "install these first: ${need[*]}"; exit 1; fi
fi
model() { # folder, address, checksum
  [ -f ".tools/$1/done" ] && return
  rm -rf ".tools/$1" && mkdir -p ".tools/$1"
  curl -sSL --retry 3 -o ".tools/$1.tar.bz2" "https://github.com/k2-fsa/sherpa-onnx/releases/download/$2"
  echo "$3  .tools/$1.tar.bz2" | sha256sum -c --quiet
  python3 -c 'import sys, tarfile; tarfile.open(sys.argv[1]).extractall(sys.argv[2], filter="data")' ".tools/$1.tar.bz2" ".tools/$1"
  rm ".tools/$1.tar.bz2" && touch ".tools/$1/done"
}
model voice tts-models/sherpa-onnx-supertonic-3-tts-int8-2026-05-11.tar.bz2 82fa96f91c4ef8abaae3a14a3f4153facf88bed821d1f7331cec2700f432c427 &
v=$!
model ears asr-models/sherpa-onnx-sense-voice-zh-en-ja-ko-yue-int8-2024-07-17.tar.bz2 7d1efa2138a65b0b488df37f8b89e3d91a60676e416f515b952358d83dfd347e &
e=$!
if [ ! -x .tools/python/bin/python ]; then
  python3 -m venv .tools/python
  .tools/python/bin/pip install -q "sherpa-onnx==2.0.4" "numpy>=2"
fi
wait $v; wait $e
echo "ready"
