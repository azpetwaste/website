# How to rebuild the training video

The video is phone shaped (1080 by 1920), about four minutes, with a computer voice. It is built from screenshots of the live demo, one screen for each line of narration.

**Since Dec 3, 2026 the whole rebuild runs on any computer, a cloud session included.** It used to fail there: three screens are maps, the maps come from Google, and a cloud session cannot reach Google, so those screens came up blank and the video was left old. Now `maps_shim.js` stands in for the Google script while the screens are taken. It draws the same dots, numbers and lines on a plain navy map with a one mile street grid. It is never shipped to the site.

```
npm run build && PORT=8788 node build/serve.mjs &
pip install kokoro-onnx soundfile fonttools brotli pillow playwright
# voice model: kokoro-v1.0.onnx and voices-v1.0.bin from the kokoro-onnx GitHub releases (tag model-files-v1.0) into MODEL_DIR
# font for the words under each screen: the app's own Archivo, turned into a ttf (nothing to download):
#   python3 -c "from fontTools.ttLib import TTFont; f=TTFont('static/assets/fonts/archivo-var-v1.woff2'); f.flavor=None; f.save('WORK/archivo.ttf')"
python3 docs/video/say.py MODEL_DIR WORK/voice            # one wav for each line of lines.json, voice am_michael
python3 docs/video/shots.py WORK/s                        # one screen for each line, from the demo, 375 by 812 at 2x
# CHROME=/path/to/chrome for shots.py when the Playwright browser is another version
python3 docs/video/build.py WORK/s WORK/voice WORK/archivo.ttf WORK/out.mp4
```

- `lines.json` is what the voice says, one line for each clip. `clips.json` is the title and the screen of each clip, in the same order. Change both together.
- `shots.py` is the list of taps that gets to each screen. When a screen or a button changes, change the taps there. Look at every screen before building: `DEBUG=1` prints the buttons of each pop up.
- "What the customer sees" is the real truck link page with a made up visit (`shots.py` answers `/api/track` itself and `maps_shim.js` draws the map), so it is retaken with every rebuild. Until Dec 11, 2026 it was an old frame kept as `customer.png`.
- Since Dec 11, 2026 the video is "New app. Watch this first.": the scooper's day first, one screen for the office. The words the voice says are printed under each screen (`build.py`), and the button to tap has a blue ring (`ring` in `shots.py`).
- Publish. Copy the mp4 to `static/crew/how-it-works.mp4` and `static/staff-73d752e4/training.mp4`. Make the posters (540 by 960) from the frame at 3 seconds. Update the written steps on the training page.
- The maps in the video have no street names, since they are not Google's. The real app shows the Google street map.

Rule: keep `lines.json` true to the app. Never say the app does something it does not do.

`patch_header.py` is the old short cut from Nov 16, 2026 for a change to the top bar only. With `shots.py` the full rebuild is as fast: use that.

# The home page videos (Watch us work, and the clip in the phone)

Real video from the November 2026 shoot. Joe sends ads cut for phones (1080 by 1920, 10 to 15 seconds, 30 to 55 MB each). The site never serves those files.

- `python3 docs/video/make_reel.py /folder/with/the/originals` writes the web files into `static/assets/video/`: a 540 by 960 mp4 with no sound track (about 1 to 1.8 MB), a still of the first frame, and a December cut with the free month captions taken out. The notes at the top of that file say why each setting is what it is.
- The originals are not in the repo. Four ads went from 183 MB to 6.1 MB.
- The files have no sound. The ads carry music only, no voice, and we do not know yet if the music may be used on a website. If Joe says it may, keep the sound track (drop `-an`, add `-c:a aac -b:a 64k`) and add a sound button in `src/runtime/home.js`.
- The words on the page for each clip are `_CLIPS` in `design/generator/home.py`. The data for Google is `VIDEOS` in `build/build.mjs`.
- `visit-loop-v1.mp4` (step 3 in the phone on the home page) is 5.2 seconds cut from `header-tall-v1.mp4` at 3.72 to 5.05, 7.30 to 8.22, 8.30 to 9.55 and 10.95 to 12.70, cropped to 404 wide, x264 at crf 25, no sound. `visit-loop.webp` is its first frame.
