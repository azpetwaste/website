"""Puts the training video together.
    python3 docs/video/build.py SHOTS_DIR VOICE_DIR FONT.ttf OUT.mp4
One clip for each line of lines.json: the screen from clips.json (750 by 1624, from shots.py) on a black 1080 by
1920 frame with a short title on top, the wav as sound, as long as the wav plus 0.7 seconds. "card" is the title
card. customer.png is a whole frame kept from the last video (the customer truck link, which needs the live map)."""
import json, os, subprocess, sys
from PIL import Image, ImageDraw, ImageFont
HERE = os.path.dirname(os.path.abspath(__file__))
SH, VO, FONT, OUT = sys.argv[1:5]
clips = json.load(open(os.path.join(HERE, 'clips.json')))
W, H = 1080, 1920
def font(size, wght=700):
    f = ImageFont.truetype(FONT, size)
    try: f.set_variation_by_axes([wght])
    except Exception: pass
    return f
tmp = os.path.join(SH, 'clips'); os.makedirs(tmp, exist_ok=True); parts = []
for i, c in enumerate(clips):
    if c['screen'] == 'customer.png': im = Image.open(os.path.join(HERE, 'customer.png')).convert('RGB').resize((W, H))
    else:
        im = Image.new('RGB', (W, H), (0, 0, 0)); d = ImageDraw.Draw(im)
        if c['screen'] == 'card':
            d.text((130, 800), 'Arizona Pet Waste', font=font(84, 800), fill=(255, 255, 255))
            d.text((130, 900), 'Field App', font=font(84, 800), fill=(255, 255, 255))
            d.rectangle((130, 1030, 230, 1036), fill=(255, 74, 28))
            d.text((130, 1070), 'What it does' if i == 0 else 'One tool for the office, the scooper and the customer', font=font(36, 500), fill=(169, 174, 190))
        else:
            s = Image.open(os.path.join(SH, c['screen'])).convert('RGB')
            if s.size != (750, 1624): s = s.resize((750, 1624))
            f = font(52, 700); tw = d.textlength(c['title'], font=f)
            d.text(((W - tw) / 2, 78), c['title'], font=f, fill=(255, 255, 255))
            d.rectangle((W / 2 - 40, 168, W / 2 + 40, 173), fill=(255, 74, 28))
            im.paste(s, ((W - 750) // 2, 232)); d.rectangle(((W - 750) // 2 - 1, 231, (W + 750) // 2, 232 + 1624), outline=(40, 44, 56))
    png = os.path.join(tmp, 'f%02d.png' % i); im.save(png)
    wav = os.path.join(VO, 'a%02d.wav' % i); mp4 = os.path.join(tmp, 'c%02d.mp4' % i)
    dur = float(subprocess.check_output(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', wav])) + 0.7
    subprocess.check_call(['ffmpeg', '-v', 'error', '-y', '-loop', '1', '-framerate', '30', '-i', png, '-i', wav, '-t', '%.2f' % dur, '-af', 'apad', '-c:v', 'libx264', '-tune', 'stillimage', '-pix_fmt', 'yuv420p', '-r', '30', '-c:a', 'aac', '-b:a', '128k', '-ar', '44100', '-ac', '2', mp4])
    parts.append(mp4)
lst = os.path.join(tmp, 'list.txt'); open(lst, 'w').write(''.join("file '%s'\n" % p for p in parts))
subprocess.check_call(['ffmpeg', '-v', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', lst, '-af', 'loudnorm=I=-16', '-c:v', 'libx264', '-crf', '24', '-preset', 'slow', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '112k', '-movflags', '+faststart', OUT])
print('wrote', OUT)
