"""Puts the training video together.
    python3 docs/video/build.py SHOTS_DIR VOICE_DIR FONT.ttf OUT.mp4
One clip for each line of lines.json: a short title on top, the screen from clips.json (from shots.py, 750 by 1624,
shown 640 wide) on a black 1080 by 1920 frame, and under it the words the voice says, in big letters, so a scooper
can read along (Joe, Dec 11, 2026: "so he can read the video"). The wav is the sound, and the clip is as long as the
wav plus 0.7 seconds. "card" is a title card. customer.png is a whole frame kept from an older video (the customer
truck link, which needs the live map): it is shown inside the same frame as the other screens."""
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
ORANGE, WHITE, GREY = (255, 74, 28), (255, 255, 255), (169, 174, 190)

def font(size, wght=700):
    f = ImageFont.truetype(FONT, size)
    try: f.set_variation_by_axes([wght])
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
    im = Image.new('RGB', (W, H), (0, 0, 0)); d = ImageDraw.Draw(im)
    if c['screen'] == 'card':
        first = i == 0
        d.text((110, 640), 'New app.' if first else 'That is the app.', font=font(96, 800), fill=WHITE)
        d.text((110, 760), 'Watch this first.' if first else 'Navigate. I\'m here.', font=font(96, 800), fill=WHITE)
        if not first: d.text((110, 880), 'Boxes. Photo.', font=font(96, 800), fill=WHITE)
        d.rectangle((110, 1020, 210, 1027), fill=ORANGE)
        d.text((110, 1060), 'Arizona Pet Waste Field App', font=font(40, 600), fill=GREY)
        caption(d, lines[i], 1300, 1800)
    else:
        f = font(54, 800); tw = d.textlength(c['title'], font=f)
        d.text(((W - tw) / 2, 62), c['title'], font=f, fill=WHITE)
        d.rectangle((W / 2 - 40, 150, W / 2 + 40, 156), fill=ORANGE)
        if c['screen'] == 'customer.png':
            # An older whole frame: cut its phone screen out (it sat at 165,232, 750 by 1624) and show it like the rest.
            old = Image.open(os.path.join(HERE, 'customer.png')).convert('RGB').resize((W, H))
            s = old.crop((165, 232, 165 + 750, 232 + 1624))
        else:
            s = Image.open(os.path.join(SH, c['screen'])).convert('RGB')
        s = s.resize((SW, SHH), Image.LANCZOS)
        x = (W - SW) // 2
        im.paste(s, (x, SY)); d.rounded_rectangle((x - 2, SY - 2, x + SW + 1, SY + SHH + 1), radius=6, outline=(60, 64, 78), width=2)
        caption(d, lines[i], CAP_TOP, CAP_BOT)
    png = os.path.join(tmp, 'f%02d.png' % i); im.save(png)
    wav = os.path.join(VO, 'a%02d.wav' % i); mp4 = os.path.join(tmp, 'c%02d.mp4' % i)
    dur = float(subprocess.check_output(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', wav])) + 0.7
    subprocess.check_call(['ffmpeg', '-v', 'error', '-y', '-loop', '1', '-framerate', '30', '-i', png, '-i', wav, '-t', '%.2f' % dur, '-af', 'apad', '-c:v', 'libx264', '-tune', 'stillimage', '-pix_fmt', 'yuv420p', '-r', '30', '-c:a', 'aac', '-b:a', '128k', '-ar', '44100', '-ac', '2', mp4])
    parts.append(mp4)
lst = os.path.join(tmp, 'list.txt'); open(lst, 'w').write(''.join("file '%s'\n" % p for p in parts))
subprocess.check_call(['ffmpeg', '-v', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', lst, '-af', 'loudnorm=I=-16', '-c:v', 'libx264', '-crf', '24', '-preset', 'slow', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '112k', '-movflags', '+faststart', OUT])
print('wrote', OUT)
