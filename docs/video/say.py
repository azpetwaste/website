"""The voice for the training video: one wav for each line of lines.json.
    python3 docs/video/say.py MODEL_DIR OUT_DIR
MODEL_DIR holds kokoro-v1.0.onnx and voices-v1.0.bin (kokoro-onnx GitHub releases, tag model-files-v1.0)."""
import sys, json, os, soundfile as sf
from kokoro_onnx import Kokoro
M, OUT = sys.argv[1], sys.argv[2]
k = Kokoro(os.path.join(M, 'kokoro-v1.0.onnx'), os.path.join(M, 'voices-v1.0.bin'))
lines = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'lines.json')))
os.makedirs(OUT, exist_ok=True)
for i, t in enumerate(lines):
    a, sr = k.create(t, voice='am_michael', speed=0.98, lang='en-us')
    sf.write(os.path.join(OUT, 'a%02d.wav' % i), a, sr)
    print(i, round(len(a) / sr, 1))
