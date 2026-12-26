"""Reads sentences aloud: a JSON list of {text, file, sid, speed} on standard input, WAV files out."""
import glob, json, os, sys, wave
import numpy as np
import sherpa_onnx as so

m = glob.glob(os.path.join(os.environ["VOICE"], "duration_predictor*.onnx"))[0].rsplit("/", 1)[0]
part = lambda n: glob.glob(f"{m}/{n}*")[0]
tts = so.OfflineTts(so.OfflineTtsConfig(model=so.OfflineTtsModelConfig(
    supertonic=so.OfflineTtsSupertonicModelConfig(part("duration_predictor"), part("text_encoder"), part("vector_estimator"),
                                                  part("vocoder"), part("tts.json"), part("unicode_indexer"), part("voice.bin")),
    num_threads=1)))
for job in json.load(sys.stdin):
    g = so.GenerationConfig()
    g.sid, g.speed, g.num_steps, g.extra = job["sid"], job["speed"], 12, {"lang": "ko"}
    s = np.array(tts.generate(job["text"], g).samples)
    loud = np.flatnonzero(abs(s) > 0.01)
    s = s[max(0, loud[0] - 2000):loud[-1] + 5000]
    s = s * (0.1 / np.sqrt(np.mean(s ** 2)))
    with wave.open(job["file"], "wb") as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(tts.sample_rate)
        w.writeframes((s.clip(-0.98, 0.98) * 32767).astype("<i2").tobytes())
