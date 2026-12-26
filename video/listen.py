"""Hears what voice.py wrote and names the sentences that do not sound like their text."""
import difflib, glob, json, os, re, sys, wave
import numpy as np
import sherpa_onnx as so

m = glob.glob(os.path.join(os.environ["EARS"], "model*.onnx"))[0].rsplit("/", 1)[0]
ears = so.OfflineRecognizer.from_sense_voice(model=glob.glob(f"{m}/model*.onnx")[0], tokens=f"{m}/tokens.txt", language="ko", use_itn=False, num_threads=2)
bare = lambda s: re.sub(r"[^가-힣]", "", s)
bad = 0
for job in json.load(sys.stdin):
    w = wave.open(job["file"])
    a = np.frombuffer(w.readframes(w.getnframes()), "<i2").astype("f4") / 32768
    s = ears.create_stream()
    s.accept_waveform(w.getframerate(), a)
    ears.decode_stream(s)
    like = difflib.SequenceMatcher(None, bare(job["text"]), bare(s.result.text)).ratio()
    if like < float(os.environ.get("LIKE", 0.8)):
        bad += 1
        print(f"{like:.2f}\n  {job['text']}\n  {s.result.text}")
print(f"{bad} sentences to listen to")
