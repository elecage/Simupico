"""Do the captions, the voice and the pauses of a finished video keep time? <folder>/<name> without the ending."""
import subprocess, sys
import numpy as np

wrong = 0
for f in sys.argv[1:]:
    run = lambda *a: subprocess.run(["ffmpeg", "-loglevel", "error", "-i", f + ".mp4", *a, "-"], capture_output=True, check=True).stdout
    # The caption's bar, frame by frame: where it changes, a caption was put up.
    v = np.frombuffer(run("-vf", "crop=1200:100:400:975,scale=320:24,format=gray", "-f", "rawvideo"), "u1").reshape(-1, 320 * 24).astype(int)
    cuts = [(i + 1) / 30 for i in np.flatnonzero(np.abs(np.diff(v, axis=0)).mean(1) > 2)]
    a = np.frombuffer(run("-ac", "1", "-ar", "16000", "-f", "f32le"), "f4")
    sec = lambda x: sum(float(p) * k for p, k in zip(x.replace(",", ".").split(":"), (3600, 60, 1)))
    cues = [(sec(b.split("\n")[1][:12]), sec(b.split("\n")[1][17:]), b.split("\n")[2]) for b in open(f + ".srt").read().strip().split("\n\n")]
    seen, heard = [], []
    for s, e, _ in cues:
        near = [c for c in cuts if abs(c - s) < 0.6]
        loud = np.flatnonzero(abs(a[max(0, int((s - 0.1) * 16000)):int((s + 1) * 16000)]) > 0.02)
        if near: seen.append(abs(min(near, key=lambda c: abs(c - s)) - s))
        if len(loud): heard.append(abs(loud[0] / 16000 - 0.1))
    pace = sum(sum("가" <= c <= "힣" for c in t) for *_, t in cues) / sum(e - s for s, e, _ in cues)
    pause = np.median([b[0] - a[1] for a, b in zip(cues, cues[1:])])
    ok = np.median(seen) < 0.15 and np.median(heard) < 0.15 and pause > 0.8 and pace < 6.2
    wrong += not ok
    print(f"{f.rsplit('/', 1)[-1]}: caption {np.median(seen):.2f} s and voice {np.median(heard):.2f} s from their time, pause {pause:.2f} s, {pace:.1f} syllables a second{'' if ok else '  <-- NOT IN TIME'}")
sys.exit(bool(wrong))
