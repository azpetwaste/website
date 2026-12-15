"""Puts the training video together.
    python3 docs/video/build.py SHOTS_DIR VOICE_DIR FONT.ttf OUT.mp4
FONT.ttf is the app's font, Archivo (static/assets/fonts/archivo-var-v1.woff2 turned into a ttf, see README.md).
One clip for each line of lines.json: a short title on top, the screen from clips.json (from shots.py, 750 by 1624,
shown 640 wide) on a navy 1080 by 1920 frame (the app's Yard sign look, Dec 14, 2026), and under it the words the voice says, in big letters, so a scooper
can read along (Joe, Dec 11, 2026: "so he can read the video"). The wav is the sound, and the clip is as long as the
wav plus 0.7 seconds. "card" is a title card."""
import json, os, subprocess, sys
from PIL import Image, ImageDraw, ImageFont
HERE = os.path.dirname(os.path.abspath(__file__))
SH, VO, FONT, OUT = sys.argv[1:5]
clips = json.load(open(os.path.join(HERE, 'clips.json')))
lines = json.load(open(os.path.join(HERE, 'lines.json')))
assert len(clips) == len(lines), 'clips.json and lines.json must have the same number of entries'
W, H = 1080, 1920
SW, SHH, SY = 640, 1386, 196          # the screen: 640 wide, top at 196
CAP_TOP, CAP_BOT = SY + SHH + 34, H - 40
ORANGE, WHITE, GREY, NAVY, SAND = (255, 74, 28), (246, 244, 239), (163, 171, 203), (10, 15, 36), (245, 235, 218)

def font(size, wght=700, wdth=100):
    """The app's font at a weight, and at a width: 70 is the narrow heavy cut the app uses for titles."""
    f = ImageFont.truetype(FONT, size)
    try:
        axes = f.get_variation_axes()
        f.set_variation_by_axes([wght if 'eight' in str(a.get('name', '')) else wdth if 'idth' in str(a.get('name', '')) else a.get('default', 0) for a in axes])
    except Exception: pass
    return f

def wrap(d, text, f, width):
    out, cur = [], ''
    for w in text.split():
        t = (cur + ' ' + w).strip()
        if d.textlength(t, font=f) <= width: cur = t
        else: out.append(cur); cur = w
    if cur: out.append(cur)
    return out

def caption(d, text, top, bottom, left=60, right=W - 60, sizes=(50, 46, 42, 38, 34)):
    for size in sizes:
        f = font(size, 600); ls = wrap(d, text, f, right - left); lh = int(size * 1.28)
        if len(ls) * lh <= bottom - top: break
    y = top + ((bottom - top) - len(ls) * lh) // 2
    for l in ls:
        d.text(((W - d.textlength(l, font=f)) / 2, y), l, font=f, fill=WHITE); y += lh

tmp = os.path.join(SH, 'clips'); os.makedirs(tmp, exist_ok=True); parts = []
for i, c in enumerate(clips):
    im = Image.new('RGB', (W, H), NAVY); d = ImageDraw.Draw(im)
    if c['screen'] == 'card':
        first = i == 0
        d.text((110, 620), 'New app.' if first else 'That is the app.', font=font(128, 860, 70), fill=SAND)
        d.text((110, 760), 'Watch this first.' if first else 'Navigate. I\'m here.', font=font(128, 860, 70), fill=SAND)
        if not first: d.text((110, 900), 'Boxes. Photo.', font=font(128, 860, 70), fill=SAND)
        d.rectangle((110, 1020, 210, 1027), fill=ORANGE)
        d.text((110, 1060), 'Arizona Pet Waste Field App', font=font(40, 600), fill=GREY)
        caption(d, lines[i], 1300, 1800)
    else:
        f = font(68, 860, 70); tw = d.textlength(c['title'], font=f)
        d.text(((W - tw) / 2, 62), c['title'], font=f, fill=WHITE)
        d.rectangle((W / 2 - 40, 150, W / 2 + 40, 156), fill=ORANGE)
        s = Image.open(os.path.join(SH, c['screen'])).convert('RGB')
        s = s.resize((SW, SHH), Image.LANCZOS)
        x = (W - SW) // 2
        im.paste(s, (x, SY)); d.rounded_rectangle((x - 2, SY - 2, x + SW + 1, SY + SHH + 1), radius=6, outline=(42, 51, 88), width=2)
        caption(d, lines[i], CAP_TOP, CAP_BOT)
    png = os.path.join(tmp, 'f%02d.png' % i); im.save(png)
    wav = os.path.join(VO, 'a%02d.wav' % i); mp4 = os.path.join(tmp, 'c%02d.mp4' % i)
    dur = float(subprocess.check_output(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', wav])) + 0.7
    subprocess.check_call(['ffmpeg', '-v', 'error', '-y', '-loop', '1', '-framerate', '30', '-i', png, '-i', wav, '-t', '%.2f' % dur, '-af', 'apad', '-c:v', 'libx264', '-tune', 'stillimage', '-pix_fmt', 'yuv420p', '-r', '30', '-c:a', 'aac', '-b:a', '128k', '-ar', '44100', '-ac', '2', mp4])
    parts.append(mp4)
lst = os.path.join(tmp, 'list.txt'); open(lst, 'w').write(''.join("file '%s'\n" % p for p in parts))
subprocess.check_call(['ffmpeg', '-v', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', lst, '-af', 'loudnorm=I=-16', '-c:v', 'libx264', '-crf', '24', '-preset', 'slow', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '112k', '-movflags', '+faststart', OUT])
print('wrote', OUT)
