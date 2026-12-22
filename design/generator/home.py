"""The home page, redesigned on December 22, 2026 (Joe: "a complete redesign of Arizona Pet Waste... just the homepage",
"The site needs to be interactive", "Show that we close the gate", "just show that we're around, like we're part of the
community", "keep something Christmasy").

One idea: you try the visit before you book it. The film shows us at work, the quote is right beside it, the phone shows
the four things you get, and then the visitor cleans a yard and shuts a gate with one finger.

What is in here: the markup of every new piece and HOME_CSS. The page itself is main.tpl.html, the taps and drags are in
src/runtime/home.js. parts.py hands every string on to the template.

Orange means "you can move this" on every slider. Anything with the class xm is a Christmas piece: it is hidden here and
only XMAS_CSS in build/build.mjs shows it, so it all goes away by itself as December 31, 2026 ends."""
from look import _min
from scene import BLOB_LOGO_DARK, BLOB_MARK, TRUCK_LOGO, agave, barrel, n, saguaro
import truemap

XRED, XGREEN, XGOLD, XBLUE = '#FF3B30', '#34C759', '#FFC83D', '#4AA8FF'
_XC = (XRED, XGOLD, XGREEN, XBLUE)


# ---------- Christmas pieces ----------
def hat(x, y, k=1.0, turn=0):
    """A Santa hat. x, y is the middle of the white brim. At k 1 the brim is 34 wide."""
    return ('<g class="xm" transform="translate(%s %s) rotate(%s) scale(%s)">'
            '<path d="M-14-2C-13-16-4-25 6-22 15-19 20-11 21 0 17-5 13-7 9-7 10-5 11-3 11 0Z" fill="#D6273A"></path>'
            '<path d="M6-22C15-19 20-11 21 0 17-5 13-7 9-7 12-12 10-18 6-22Z" fill="#AE1B2D"></path>'
            '<rect x="-17" y="-4" width="34" height="9" rx="4.500" fill="#FFFFFF"></rect>'
            '<circle cx="21" cy="2" r="4.800" fill="#FFFFFF"></circle></g>' % (n(x), n(y), n(turn), n(k)))


def bulbs(pts, r=2.2):
    """Two groups of lights that take turns."""
    a = ''.join('<circle cx="%s" cy="%s" r="%s" fill="%s"></circle>' % (n(x), n(y), n(r), _XC[i % 4]) for i, (x, y) in enumerate(pts) if i % 2 == 0)
    b = ''.join('<circle cx="%s" cy="%s" r="%s" fill="%s"></circle>' % (n(x), n(y), n(r), _XC[i % 4]) for i, (x, y) in enumerate(pts) if i % 2)
    return '<g class="xt">%s</g><g class="xt xt2">%s</g>' % (a, b)


def lit(x, y, h, k=1.0, flip=False, r=None):
    """A saguaro with a string of lights wound around it. Same numbers as saguaro()."""
    w = 7 * k
    step = max(7 * k, 5)
    r = r or max(1.1 * k, 1.1)
    d, pts, yy, i = '', [], y - h + 5 * k, 0
    while yy < y - 5 * k:
        d += 'M%s %sL%s %s' % (n(x - w / 2), n(yy), n(x + w / 2), n(yy + step * .5))
        pts += [(x - w / 2 + (0.8 if i % 2 else w * .55), yy + (0.4 if i % 2 else step * .3))]
        yy += step
        i += 1
    s = -1 if flip else 1
    pts += [(x - s * 9 * k, y - h * .42 - 11 * k), (x + s * 8 * k, y - h * .6 - 8 * k), (x - s * 9 * k, y - h * .42 - 3 * k)]
    return saguaro(x, y, h, k, flip) + '<g class="xm"><path d="%s" stroke="#2F4A2A" stroke-width="%s" fill="none"></path>%s</g>' % (d, n(max(.5 * k, .5)), bulbs(pts, r))


# ---------- the dogs on the quote card: one dog for each dog you pick, up to six ----------
# fur, ears, muzzle, ear shape
_DOGS = (('#C98A45', '#8A5526', '#F6E3C8', 'flop'), ('#4A4F63', '#2B2F40', '#E9E4DA', 'up'), ('#E2C18F', '#B98C4F', '#FFF3DF', 'flop'),
         ('#7A4B2A', '#54301A', '#E8CDA8', 'flop'), ('#D9702F', '#9C4715', '#FFE9D2', 'up'), ('#9A9DAA', '#6C7080', '#F4F1EA', 'flop'))


def _dog(fur, ear, muz, kind):
    ears = ('<ellipse cx="13.500" cy="39" rx="6.500" ry="13" fill="%s" transform="rotate(16 13.500 39)"></ellipse><ellipse cx="46.500" cy="39" rx="6.500" ry="13" fill="%s" transform="rotate(-16 46.500 39)"></ellipse>' % (ear, ear)
            if kind == 'flop' else
            '<path d="M13 38L12 19Q13 16 16 18L28 28Z" fill="%s"></path><path d="M47 38L48 19Q47 16 44 18L32 28Z" fill="%s"></path>' % (ear, ear))
    return ('<svg class="hm-dog" viewBox="0 0 60 64" aria-hidden="true">'
            + (ears if kind == 'up' else '') +
            '<path d="M13.500 60V41.500a16.500 17 0 0 1 33 0V60Z" fill="%s"></path>' % fur
            + (ears if kind == 'flop' else '') +
            '<ellipse cx="30" cy="53" rx="10.500" ry="8.500" fill="%s"></ellipse>'
            '<path d="M30 50v3.500M25.500 54.200q4.500 3.600 9 0" stroke="#1A1414" stroke-width="1.500" fill="none" stroke-linecap="round"></path>'
            '<ellipse cx="30" cy="48" rx="4" ry="2.800" fill="#1A1414"></ellipse>'
            '<circle cx="23" cy="41.500" r="2.300" fill="#1A1414"></circle><circle cx="37" cy="41.500" r="2.300" fill="#1A1414"></circle>'
            '<circle cx="23.800" cy="40.700" r=".7" fill="#FFFFFF"></circle><circle cx="37.800" cy="40.700" r=".7" fill="#FFFFFF"></circle>'
            '<rect x="7.500" y="54.500" width="12" height="9.500" rx="4.700" fill="%s"></rect><rect x="40.500" y="54.500" width="12" height="9.500" rx="4.700" fill="%s"></rect>'
            '<path d="M11.700 60v3M15.300 60v3M44.700 60v3M48.300 60v3" stroke="%s" stroke-width="1.200" stroke-linecap="round"></path>'
            % (muz, fur, fur, ear) + hat(29.5, 27, .98, -7) + '</svg>')


DOGS = '<div class="hm-dogs" aria-hidden="true">' + ''.join(_dog(*d) for d in _DOGS) + '</div>'


# ---------- one slider for the whole page ----------
# The box takes the finger or the mouse (home.js), the range input takes the keyboard and the screen reader.
_ARROWS = '<svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 9l-7 7 7 7M20 9l7 7-7 7"></path></svg>'
_NEXT = '<svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="3.400" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 16h16M17 8.500l7.500 7.500-7.500 7.500"></path></svg>'
_PLAY = '<path d="M8 5v14l11-7z" fill="currentColor"></path>'
_PAUSE = '<path d="M7 5h4v14H7zM13 5h4v14h-4z" fill="currentColor"></path>'


def _rng(label, value, text, cls=''):
    return '<input type="range" class="hm-rng%s" min="0" max="100" step="1" value="%d" aria-label="%s" aria-valuetext="%s">' % (' ' + cls if cls else '', value, label, text)


# ---------- the phone ----------
_BARS = ('<span class="ph-ic" aria-hidden="true"><svg viewBox="0 0 66 14" fill="currentColor"><rect x="0" y="8.500" width="3.200" height="4.500" rx="1"></rect><rect x="4.700" y="6" width="3.200" height="7" rx="1"></rect><rect x="9.400" y="3.500" width="3.200" height="9.500" rx="1"></rect><rect x="14.100" y="1" width="3.200" height="12" rx="1"></rect>'
         '<path d="M30.500 13l2.300-2.800a3.600 3.600 0 0 0-4.600 0ZM30.500 6.300c2 0 3.800.8 5.100 2.100l1.500-1.800a9.500 9.500 0 0 0-13.200 0l1.500 1.800a7.300 7.300 0 0 1 5.100-2.100ZM30.500 2.300c3 0 5.800 1.200 7.900 3.100L40 3.600a14 14 0 0 0-19 0l1.600 1.800a11.700 11.700 0 0 1 7.900-3.100Z"></path>'
         '<rect x="44.600" y="1.600" width="18" height="10.800" rx="3.200" fill="none" stroke="currentColor" stroke-opacity=".5" stroke-width="1.100"></rect><rect x="46.300" y="3.300" width="13" height="7.400" rx="1.900"></rect><path d="M64 5v4c.9-.3 1.500-1.100 1.500-2S64.900 5.300 64 5Z" opacity=".5"></path></svg></span>')


def _status(t):
    return '<div class="ph-st" aria-hidden="true"><b>%s</b>%s</div>' % (t, _BARS)


# 1. The lock screen the night before, with the words of the real text (worker.js). Wallpaper: a desert evening.
_WALL = ('<svg class="ph-wall" viewBox="0 0 252 546" preserveAspectRatio="xMidYMid slice" aria-hidden="true">'
         '<defs><linearGradient id="hmw" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0B1030"></stop><stop offset=".42" stop-color="#2C2A66"></stop><stop offset=".68" stop-color="#A2476B"></stop><stop offset=".84" stop-color="#FF7A45"></stop><stop offset="1" stop-color="#FFB36B"></stop></linearGradient></defs>'
         '<rect width="252" height="546" fill="url(#hmw)"></rect>'
         '<g fill="#FFFFFF">' + ''.join('<circle cx="%d" cy="%d" r="%s"></circle>' % p for p in (
             (22, 62, '.9'), (58, 118, '.7'), (92, 34, '.8'), (131, 78, '.6'), (176, 48, '.9'), (214, 96, '.7'), (236, 30, '.7'), (38, 176, '.6'), (196, 164, '.6'), (118, 150, '.5'), (78, 206, '.5'), (228, 210, '.5'))) + '</g>'
         '<path d="M0 446L34 424 60 434 96 404 128 424 160 398 198 426 226 412 252 428V546H0Z" fill="#5B2C5E"></path>'
         '<path d="M0 474L46 456 92 470 140 450 190 468 252 452V546H0Z" fill="#331C48"></path>'
         '<rect x="0" y="498" width="252" height="48" fill="#160F2C"></rect>'
         + lit(46, 502, 96, 1.9, r=2.1).replace('#5E8B4A', '#1B2B2A').replace('#79A35F', '#2A413C')
         + lit(206, 504, 76, 1.5, True, r=1.8).replace('#5E8B4A', '#1B2B2A').replace('#79A35F', '#2A413C')
         + '</svg>')
_SCR1 = ('<div class="ph-s ph-s1" aria-hidden="true">' + _WALL + _status('5:30') +
         '<p class="lk-d">Monday</p><p class="lk-t">5:30</p>'
         '<div class="lk-n"><img src="' + BLOB_MARK + '" alt="" width="40" height="40" loading="lazy"><div><p class="lk-h"><b>Arizona Pet Waste</b><span>now</span></p>'
         '<p class="lk-b">We will be there tomorrow (Tuesday) between 8 AM and 12 PM. We text you when we are on our way. Please unlock the gate and keep your dogs inside.</p></div></div>'
         '<i class="ph-hm"></i></div>')

# 2. The truck link, drawn like the real one (static/t/index.html). The truck moves on the road when you drag it.
_ROAD = 'M222 92V120Q222 128 214 128H150Q142 128 142 136V186Q142 194 134 194H70Q62 194 62 202V222'
_grid = ''.join('<path d="M%d 0V262"></path>' % x for x in (22, 62, 102, 142, 182, 222)) + ''.join('<path d="M0 %dH252"></path>' % y for y in (29, 62, 95, 128, 161, 194, 227))
_SCR2 = ('<div class="ph-s ph-s2">' + _status('10:03') +
         '<svg class="tk-map" viewBox="0 0 252 262" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><rect width="252" height="262" fill="#0B1230"></rect><g stroke="#1D2650" stroke-width="1.200">' + _grid + '</g>'
         '<path d="M0 161H252M142 0V262" stroke="#27326A" stroke-width="5"></path>'
         '<path d="' + _ROAD + '" fill="none" stroke="#FF4A1C" stroke-opacity=".22" stroke-width="13" stroke-linecap="round" stroke-linejoin="round"></path>'
         '<path data-tk-road d="' + _ROAD + '" fill="none" stroke="#FF4A1C" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"></path>'
         '<g transform="translate(62 230)"><path d="M-13 14V-3L0-15 13-3V14Z" fill="#F6E9D8" stroke="#0B1230" stroke-width="2.500" stroke-linejoin="round"></path><rect x="-3.500" y="4" width="7" height="10" fill="#0B1230"></rect></g>'
         '<g class="tk-t" data-tk-truck transform="translate(222 92)"><circle r="32" fill="#FF4A1C" opacity="0"></circle><circle class="tk-p" r="22" fill="#FF4A1C" opacity=".25"></circle><circle r="15.500" fill="#FF4A1C" stroke="#FFFFFF" stroke-width="2.400"></circle>'
         '<g transform="translate(-9.500 -7) scale(.8)"><path d="M0 2.500h13v11H0zM14.500 5.500h5l3.500 4.500v3.500h-8.500z" fill="#FFFFFF"></path><circle cx="5" cy="14.500" r="2.600" fill="#0E1430" stroke="#FFFFFF" stroke-width="1.200"></circle><circle cx="18" cy="14.500" r="2.600" fill="#0E1430" stroke="#FFFFFF" stroke-width="1.200"></circle></g></g></svg>'
         '<img class="ph-logo" src="' + BLOB_LOGO_DARK + '" alt="" width="120" height="36" loading="lazy"><span class="tk-chip" aria-hidden="true">Sample</span>'
         '<div class="tk-c"><p class="tk-w"><i aria-hidden="true">J</i><b data-tk-who>Juan is on the way</b></p>'
         '<p class="tk-m"><b data-tk-min>8</b> <span data-tk-unit>min away</span></p>'
         '<div class="tk-r" data-drag="truck" style="--v: 0;"><span class="tk-l"></span><span class="hm-k tk-k" aria-hidden="true">' + _NEXT + '</span>'
         + _rng('Move the truck to your house', 0, '8 minutes away') + '</div>'
         '<div class="tk-g" aria-hidden="true"><div><span>Arrives about</span><b>10:11 AM</b></div><div><span>Miles</span><b data-tk-mi>2.4</b></div></div><p class="tk-b" aria-hidden="true"><i></i><i></i><i></i><i></i></p></div>'
         '<i class="ph-hm" aria-hidden="true"></i></div>')

# 3. Us at work: a five second loop cut from the header film, with no words burned in (docs/video/README.md).
_SCR3 = ('<div class="ph-s ph-s3" aria-hidden="true">'
         '<img class="wk-i" src="/assets/video/visit-loop.webp" width="404" height="864" alt="" loading="lazy" decoding="async">'
         '<div class="wk-v" data-loop="/assets/video/visit-loop-v1.mp4"></div>' + _status('10:12') +
         '<p class="wk-c">Every pile. Every visit.</p><i class="ph-hm"></i></div>')

# 4. The page behind the last text: your yard is done, and the gate photo.
_GATE_SET = '/assets/img/gate-latched-close-480.webp 480w, /assets/img/gate-latched-close-720.webp 720w, /assets/img/gate-latched-close-1000.webp 1000w'
_SCR4 = ('<div class="ph-s ph-s4" aria-hidden="true">' + _status('10:19') +
         '<img class="ph-logo" src="' + BLOB_LOGO_DARK + '" alt="" width="120" height="36" loading="lazy">'
         '<p class="dn-h">Your yard is done.</p><p class="dn-s">Finished at 10:19 AM. Here is your latched gate.</p>'
         '<div class="dn-f"><img src="/_blob/5eaa35b6f87df2e6c7c19d16e9370468" srcset="' + _GATE_SET + '" sizes="170px" width="1000" height="1000" alt="" loading="lazy" decoding="async">'
         '<span class="stamp"><span>Gate latched</span></span></div>'
         '<p class="dn-n">Missed a pile? Reply and we come back within 24 hours.</p><i class="ph-hm"></i></div>')

PHONE = ('<div class="phn"><i class="ph-b ph-b1"></i><i class="ph-b ph-b2"></i><i class="ph-b ph-b3"></i><i class="ph-b ph-b4"></i>'
         '<div class="ph-scr">' + _SCR1 + _SCR2 + _SCR3 + _SCR4 + '<i class="ph-isl" aria-hidden="true"></i><i class="ph-gl" aria-hidden="true"></i></div></div>')

# The desert morning behind the phone.
STAGE = ('<svg class="hm-des" viewBox="0 0 560 720" preserveAspectRatio="xMidYMax slice" aria-hidden="true">'
         '<rect width="560" height="720" fill="#FCE6CC"></rect><circle cx="418" cy="372" r="92" fill="#FF8A5C"></circle><circle cx="418" cy="372" r="68" fill="#FF4A1C"></circle>'
         '<path d="M-10 520L60 452 104 474 176 398 236 446 292 410 356 468 430 420 498 470 580 436V720H-10Z" fill="#E9B48C"></path>'
         '<path d="M-10 572L70 534 150 560 236 524 330 562 420 530 500 558 580 540V720H-10Z" fill="#CF8F6B"></path>'
         '<rect x="-10" y="612" width="580" height="108" fill="#F0D7AE"></rect><path d="M-10 640Q140 622 290 642T580 634V720H-10Z" fill="#E6C795"></path>'
         + lit(78, 640, 214, 3.5, r=3.6) + hat(78, 428, 1.02, -8) + lit(500, 632, 150, 2.6, True, r=2.9) + agave(134, 660, 2.4) + barrel(452, 668, 2.4) + barrel(30, 676, 1.8) + agave(536, 676, 2) +
         '</svg>')

_STEPS = (
    ('We text you the night before', 'You get an arrival window for your visit.'),
    ('You watch our truck come to your house', 'On visit day you see our truck on a map. Go on, drag the truck. <a href="/t/DEMO01">See a sample</a>'),
    ('We pick up every pile and haul it away', 'We rake rock yards. We spray deodorizer for free.'),
    ('You get a photo of your shut gate, or that visit is free', 'We latch the gate and pull on it to be sure. <a href="/our-promise/">Read our promise</a>'),
)
_TABS = ('Text', 'Truck', 'Scoop', 'Photo')
VISIT = ('<div class="hm-vs" data-visit data-s="1">\n'
         '  <div class="hm-tabs" role="group" aria-label="The four steps">' + ''.join(
             '<button type="button" data-go="%d" aria-pressed="%s"><b>%d</b>%s</button>' % (i + 1, 'true' if i == 0 else 'false', i + 1, t) for i, t in enumerate(_TABS)) + '</div>\n'
         '  <div class="hm-stage">' + STAGE + PHONE +
         '<button type="button" class="hm-pp" data-visit-pp aria-label="Pause the phone"><svg class="i1" viewBox="0 0 24 24" aria-hidden="true">' + _PAUSE + '</svg><svg class="i2" viewBox="0 0 24 24" aria-hidden="true">' + _PLAY + '</svg></button></div>\n'
         '  <ol class="hm-steps">\n' + ''.join(
             '    <li data-go="%d"><h3>%s</h3><p>%s</p><i class="hm-bar" aria-hidden="true"></i></li>\n' % (i + 1, h, p) for i, (h, p) in enumerate(_STEPS)) +
         '  </ol>\n</div>')


# ---------- you try it: clean the yard ----------
# Joe's own two photos of one rock yard, before and after one cleanup (Dec 15, 2026). The after photo was lined up on the
# before photo by the fence, the wall and the sprinkler, so the yard stays still while the slider moves.
def _yard(which, alt):
    p = '/assets/img/photos/yard-slide-' + which
    return ('<img src="%s.jpg" srcset="%s" sizes="(min-width: 1240px) 570px, (min-width: 760px) 46vw, 92vw" width="1080" height="1080" loading="lazy" decoding="async" draggable="false" alt="%s">' % (
        p, ', '.join('%s-%d.webp %dw' % (p, w, w) for w in (480, 720, 1080)), alt))


YARD_SLIDE = ('<div class="hm-ba" data-drag="yard" style="--v: 26;">'
              + _yard('before', 'Before: a rock yard with dog poop all over it')
              + '<div class="hm-ba-a">' + _yard('after', 'After: the same rock yard with every pile picked up') + '</div>'
              '<span class="hm-tag hm-tag-a" aria-hidden="true">After</span><span class="hm-tag hm-tag-b" aria-hidden="true">Before</span>'
              '<span class="hm-ba-l" aria-hidden="true"></span><span class="hm-k hm-ba-k" aria-hidden="true">' + _ARROWS + '</span>'
              + _rng('Clean the yard', 26, '26 percent clean') + '</div>')

# ---------- you try it: shut the gate ----------
# A drawing of the same kind of gate as our sample photo. Shut it, and the sample photo drops in, the way a real one does after a visit.
_SL = ('#D9A268', '#CF9558', '#DDA970', '#D39A5E', '#DAA56B', '#CC9154', '#D8A167')


def _slats():
    out = ''
    for i, c in enumerate(_SL):
        x = 16 + i * 50
        out += '<rect x="%d" y="16" width="46" height="456" fill="%s"></rect><path d="M%d 20V468M%d 60V418" stroke="#B57D42" stroke-width="1.500" opacity=".45"></path>' % (x, c, x + 14, x + 31)
        out += ''.join('<circle cx="%d" cy="%d" r="3" fill="#EFE7DA" stroke="#8D6A40" stroke-width="1"></circle>' % (x + 23, y) for y in (46, 243, 440))
    return out


def _wreath(cx, cy, r):
    import math
    out = '<circle cx="%d" cy="%d" r="%d" fill="none" stroke="#2C6B3F" stroke-width="24"></circle>' % (cx, cy, r)
    for i in range(22):
        a = i / 22 * 2 * math.pi
        rr = r + (8 if i % 2 else -8)
        out += '<circle cx="%s" cy="%s" r="10" fill="%s"></circle>' % (n(cx + rr * math.cos(a)), n(cy + rr * math.sin(a)), '#3A8350' if i % 2 else '#24593A')
    out += bulbs([(cx + r * math.cos(i / 9 * 2 * math.pi + .3), cy + r * math.sin(i / 9 * 2 * math.pi + .3)) for i in range(9)], 5)
    out += ('<path d="M%d %dl-32-15q-7 15 0 31zM%d %dl32-15q7 15 0 31z" fill="#D6273A"></path><path d="M%d %dl-15 40 13-5 6 11 5-42zM%d %dl15 40-13-5-6 11-5-42z" fill="#B81E30"></path><circle cx="%d" cy="%d" r="9" fill="#EF4256"></circle>'
            % (cx, cy + r, cx, cy + r, cx - 2, cy + r + 4, cx + 2, cy + r + 4, cx, cy + r + 2))
    return '<g class="xm">' + out + '</g>'


_GATE = ('<svg viewBox="0 0 382 488" aria-hidden="true"><rect x="8" y="8" width="366" height="472" fill="#0E1430"></rect>' + _slats() +
         '<path d="M6 6H376V482H6Z" fill="none" stroke="#15181F" stroke-width="12"></path><path d="M6 243H376" stroke="#15181F" stroke-width="7"></path>'
         '<rect x="346" y="214" width="34" height="58" rx="4" fill="#15181F"></rect><circle cx="360" cy="230" r="4" fill="#8A93B8"></circle>' + _wreath(191, 126, 54) + '</svg>')


def _blocks(x, y, w, h, rows, c, line):
    s = h / rows
    return '<rect x="%d" y="%d" width="%d" height="%d" fill="%s"></rect>' % (x, y, w, h, c) + '<path d="' + ''.join('M%d %sH%d' % (x, n(y + s * i), x + w) for i in range(1, rows)) + '" stroke="%s" stroke-width="3"></path>' % line


# The dog that has to stay in the yard: front view, sitting.
_SIT = ('<g class="hm-sit"><path class="hm-tail" d="M476 640q42-8 40-48" fill="none" stroke="#C98A45" stroke-width="17" stroke-linecap="round"></path>'
        '<path d="M352 668C348 604 366 552 420 552S492 604 488 668Q486 682 470 682H370Q354 682 352 668Z" fill="#C98A45"></path>'
        '<path d="M392 582q28 26 56 0l-6 74h-44z" fill="#F6E3C8"></path>'
        '<path d="M386 600V672M454 600V672" stroke="#A96F33" stroke-width="3" stroke-linecap="round" opacity=".6"></path>'
        '<rect x="372" y="660" width="42" height="26" rx="13" fill="#D99A55"></rect><rect x="426" y="660" width="42" height="26" rx="13" fill="#D99A55"></rect>'
        '<rect x="381" y="556" width="78" height="15" rx="7.500" fill="#FF4A1C"></rect><circle cx="420" cy="577" r="9" fill="#FFC83D" stroke="#0E1430" stroke-width="2"></circle>'
        '<g transform="translate(330 402) scale(3)"><path d="M13.500 41.500a16.500 17 0 0 1 33 0Q46.500 56 30 56 13.500 56 13.500 41.500Z" fill="#C98A45"></path>'
        '<ellipse cx="13.500" cy="39" rx="6.500" ry="13" fill="#8A5526" transform="rotate(16 13.500 39)"></ellipse><ellipse cx="46.500" cy="39" rx="6.500" ry="13" fill="#8A5526" transform="rotate(-16 46.500 39)"></ellipse>'
        '<ellipse cx="30" cy="49" rx="9.500" ry="7" fill="#F6E3C8"></ellipse><path d="M30 47v3M26 50.300q4 3.200 8 0" stroke="#1A1414" stroke-width="1.200" fill="none" stroke-linecap="round"></path><ellipse cx="30" cy="45" rx="3.400" ry="2.400" fill="#1A1414"></ellipse>'
        '<circle cx="23" cy="39.500" r="2.100" fill="#1A1414"></circle><circle cx="37" cy="39.500" r="2.100" fill="#1A1414"></circle><circle cx="23.700" cy="38.800" r=".7" fill="#FFFFFF"></circle><circle cx="37.700" cy="38.800" r=".7" fill="#FFFFFF"></circle>'
        + hat(29.5, 26.5, .98, -7) + '</g></g>')
_SCENE = ('<svg class="hm-gs" viewBox="0 0 800 800" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><rect width="800" height="800" fill="#CFE7F5"></rect>'
          '<path d="M180 420L260 360 330 396 420 330 520 392 600 352 700 410V470H180Z" fill="#D9B49C"></path>'
          + _blocks(150, 430, 520, 130, 3, '#B7A08D', '#A08975')
          + lit(560, 480, 230, 3.8, r=4) +
          '<rect x="150" y="548" width="520" height="190" fill="#7DB268"></rect><path d="M150 548H670V566H150Z" fill="#6AA257"></path>' + _SIT +
          '<path d="M-10-10H190V720H-10Z" fill="#EDE3D4"></path><path d="M190-10V720" stroke="#D8CBB8" stroke-width="6"></path><rect x="46" y="150" width="88" height="128" rx="4" fill="#9FC4DA" stroke="#FFFFFF" stroke-width="10"></rect>'
          + _blocks(120, 214, 96, 516, 7, '#8B7568', '#6F5C51') + '<rect x="110" y="200" width="116" height="22" rx="3" fill="#9A8476"></rect>'
          + _blocks(620, 214, 96, 516, 7, '#8B7568', '#6F5C51') + '<rect x="610" y="200" width="116" height="22" rx="3" fill="#9A8476"></rect>'
          + _blocks(716, 262, 94, 468, 7, '#9A8476', '#7E6A5D') +
          '<rect x="216" y="222" width="12" height="508" fill="#15181F"></rect><rect x="608" y="222" width="12" height="508" fill="#15181F"></rect>'
          '<path d="M-10 716H810V810H-10Z" fill="#DCC49C"></path><g fill="#C5AA7E">' + ''.join('<ellipse cx="%d" cy="%d" rx="%d" ry="%d"></ellipse>' % p for p in (
              (40, 744, 13, 7), (96, 772, 10, 6), (168, 748, 9, 5), (232, 782, 14, 7), (306, 752, 11, 6), (372, 778, 9, 5), (440, 750, 13, 7), (512, 780, 11, 6), (584, 752, 9, 5), (650, 776, 14, 7), (716, 748, 10, 6), (768, 780, 11, 6))) + '</g>'
          '<g class="xm"><path d="M120 236Q168 262 216 236M620 236Q668 262 716 236" fill="none" stroke="#2F4A2A" stroke-width="3"></path>'
          + bulbs([(128, 243), (152, 250), (178, 250), (204, 243), (628, 243), (652, 250), (678, 250), (704, 243)], 6) + '</g></svg>')

GATE_SLIDE = ('<div class="hm-gt" data-gate>'
              '<div class="hm-gt-s">' + _SCENE + '<div class="hm-gt-p"><div class="hm-gt-g">' + _GATE + '</div></div>'
              '<div class="hm-gt-f"><div class="print"><img src="/_blob/5eaa35b6f87df2e6c7c19d16e9370468" srcset="' + _GATE_SET + '" sizes="(min-width: 760px) 360px, 45vw" width="1000" height="1000" loading="lazy" decoding="async" alt="A sample gate photo: a wood and black steel side gate shut between two block posts, with the latch closed">'
              '<span class="stamp" aria-hidden="true"><span>Gate latched <i>10:19 AM</i></span></span><p class="print-c" aria-hidden="true"><b>Tue 10:19 AM</b><span>Sample photo</span></p></div></div></div>'
              '<div class="hm-sl" data-drag="gate" style="--v: 0;"><span class="hm-sl-t" aria-hidden="true">Slide to shut the gate</span><span class="hm-k hm-sl-k" aria-hidden="true">' + _NEXT + '</span>'
              + _rng('Shut the gate', 0, 'Open') + '</div>'
              '<button type="button" class="hm-re" data-gate-open>Open it and try again</button></div>')

# ---------- the videos ----------
def _still(n):
    p = '/assets/img/photos/%s-tall' % n
    return '<img src="%s.jpg" srcset="%s-480.webp 480w, %s-720.webp 720w, %s-1000.webp 1000w" width="1000" height="1250"' % (p, p, p, p)


# (video, heading, words, still picture, what the still shows). The still shows the job the video is about
_CLIPS = (('dog-poop-pickup', 'We pick it up', 'Every pile, every visit.', '<img src="/assets/video/gate-photo.jpg" srcset="/assets/video/gate-photo-360.webp 360w, /assets/video/gate-photo-540.webp 540w" width="540" height="960"', 'Our scooper picks up dog poop on a turf yard with a rake and a lined bin'),
          ('gate-photo', 'We shut your gate', 'You get a photo of it.', _still('latch-gate'), 'Our scooper shuts a wood side gate with a gloved hand'),
          ('free-spray', 'We spray for free', 'Your yard smells better.', _still('spray-turf'), 'Our scooper sprays deodorizer on a turf yard'))
CLIPS = ('<ul class="hm-clips" data-clips>\n' + ''.join(
    '    <li><a class="hm-clip" href="/assets/video/%s-v1.mp4" aria-label="Play the video: %s">%s sizes="(min-width: 1024px) 270px, (min-width: 760px) 30vw, 68vw" loading="lazy" decoding="async" alt="%s">'
    '<span class="hm-play" aria-hidden="true"><svg viewBox="0 0 24 24">%s</svg></span></a><h3>%s</h3><p>%s</p></li>\n' % (f, h, im, alt, _PLAY, h, p)
    for f, h, p, im, alt in _CLIPS) + '  </ul>')

# ---------- the town buttons under the map ----------
_TOWNS = (('mB', 'Buckeye'), ('mG', 'Goodyear'), ('mL', 'Litchfield Park'), ('mC', 'Citrus Park'), ('mW', 'Waddell'))
TOWN_PICK = ('<div class="mchips" role="group" aria-label="Light up your town on the map">' + ''.join(
    '<button type="button" class="mchip" aria-pressed="{{ %s.on }}" onClick="{{ %s.pick }}">%s</button>' % (k, k, t) for k, t in _TOWNS) + '</div>'
    '<div class="hm-yes" aria-live="polite"><sc-if value="{{ areaOn }}" hint-placeholder-val="{{ false }}"><p><b>Yes, we come to {{ areaName }}.</b> <span>{{ areaMeta }}</span></p></sc-if></div>')


# ---------- the last call: our street at night ----------
def _night():
    ridge = ('<path d="M0 214L60 176 120 196 190 150 260 184 340 138 420 180 500 152 590 192 680 144 770 186 850 156 940 194 1030 148 1110 188 1200 160V320H0Z" fill="#141C40"></path>'
             '<path d="M0 244L90 222 180 240 280 214 390 238 500 218 620 242 740 216 860 240 980 220 1090 240 1200 224V320H0Z" fill="#1D2750"></path>')

    def house(x, w, h, c, roof, lights):
        y = 276 - h
        out = '<rect x="%d" y="%d" width="%d" height="%d" fill="%s"></rect><path d="M%d %dL%d %dH%dL%d %dZ" fill="%s"></path>' % (x, y, w, h, c, x - 12, y, x + 16, y - 30, x + w - 16, x + w + 12, y, roof)
        out += '<rect x="%d" y="%d" width="24" height="22" rx="2" fill="#FFD98A"></rect><rect x="%d" y="%d" width="24" height="22" rx="2" fill="#FFD98A"></rect>' % (x + 16, y + 16, x + w - 40, y + 16)
        out += '<rect x="%d" y="%d" width="20" height="34" rx="2" fill="#0E1430"></rect>' % (x + w // 2 - 10, 242)
        k = (w + 24) / lights
        return out + '<g class="xm">' + bulbs([(x - 12 + k * (i + .5), y + 3) for i in range(lights)], 2.6) + '</g>'

    truck = ('<g transform="translate(560 -14) scale(1.42)">'
             '<g class="xm" transform="translate(4 176)"><path d="M2 0L50-11 48-3 50 4 4 0Z" fill="#2C6B3F"></path><path d="M10-1L42-9M12 1L44 1" stroke="#3F8F57" stroke-width="2"></path><rect x="-3" y="-2.500" width="7" height="4" fill="#7A4B2A"></rect>' + bulbs([(14, -2), (22, 0), (30, -4), (38, -1), (45, -5)], 1.5) + '</g>'
             '<rect x="0" y="176" width="52" height="22" rx="2.500" fill="#FFFFFF" stroke="#0A0F24" stroke-width="1"></rect><rect x=".5" y="194" width="51" height="2.400" fill="#FF4A1C"></rect>'
             '<path d="M52 198V178Q52 172 58 172H74Q78 172 80.500 176L87 185 91 186Q93 187 93 190V198Z" fill="#FFFFFF" stroke="#0A0F24" stroke-width="1"></path><path d="M58 175H73.500L78.500 184H58Z" fill="#1A2552"></path>' + TRUCK_LOGO +
             '<path d="M92 190L150 182V200Z" fill="#FFE7A8" opacity=".2"></path><circle cx="15" cy="199.500" r="7" fill="#0A0F24"></circle><circle cx="15" cy="199.500" r="3" fill="#C9C3B6"></circle><circle cx="76" cy="199.500" r="7" fill="#0A0F24"></circle><circle cx="76" cy="199.500" r="3" fill="#C9C3B6"></circle></g>')
    stars = ''.join('<circle cx="%d" cy="%d" r="%s"></circle>' % s for s in (
        (40, 60, '1.4'), (130, 24, '1'), (210, 82, '1.2'), (300, 36, '1.5'), (396, 74, '1'), (470, 22, '1.3'), (560, 96, '1'), (650, 40, '1.5'), (742, 78, '1.1'), (830, 26, '1.3'), (918, 88, '1'), (1006, 48, '1.5'), (1090, 20, '1'), (1160, 78, '1.3')))
    return ('<svg viewBox="0 0 1200 320" preserveAspectRatio="xMidYMax slice" aria-hidden="true"><g fill="#D5DAF0">' + stars + '</g>' + ridge
            + house(148, 150, 74, '#3A3F6B', '#262B54', 14) + house(884, 160, 80, '#403B66', '#2A264E', 15) + house(392, 120, 62, '#343A66', '#23284F', 11)
            + '<rect x="0" y="272" width="1200" height="48" fill="#0D1330"></rect><path d="M0 298H1200" stroke="#FFC83D" stroke-width="2.500" stroke-dasharray="26 22" opacity=".5"></path>'
            + lit(330, 280, 128, 2.2, r=2.6) + lit(800, 280, 146, 2.5, True, r=2.8) + hat(800, 136, .74, -8) + lit(70, 280, 100, 1.8, True, r=2.4) + lit(1128, 280, 118, 2, r=2.5)
            + agave(368, 284, 1.6) + agave(1084, 284, 1.5) + barrel(748, 284, 1.6) + truck + '</svg>')


NIGHT = _night()


# ---------- the look ----------
# The light version of the map lives in truemap.py next to ".dark X" rules. This page is dark with light sections in it, so the light rules are written once more for .hm-day.
def _day_map():
    import re
    css, out = truemap.MAP_CSS, ''
    for sel in re.findall(r'\.dark (\.[a-z0-9]+)\{', css):
        m = re.search(r'(?:^|\}|\n)' + re.escape(sel) + r'\{([^}]*)\}', css)
        if m:
            keep = ';'.join(d for d in m.group(1).split(';') if d.split(':')[0].strip() in ('fill', 'stroke'))
            out += '.apw .hm-day %s{%s}' % (sel, keep)
    return out


HOME_CSS = _min(r"""
/* light sections on the dark page: the light colors of .apw, set again */
.apw .hm-day{--bg:#F6F4EF;--bg2:#FFFFFF;--bg3:#E4EEF8;--card:#FFFFFF;--ink:#0E1430;--ink2:#3E4668;--mute:#4A5272;--line:#DAD3C4;--line2:#A9AEC4;--field:#8A91B0;--accent-text:#B02A08;--accent-soft:#FFE1D6;--shadow:0 14px 34px rgba(10,15,36,.14)}
.apw .hm-sec{padding-top:44px;padding-bottom:44px}
.apw .hm-day+.hm-day{padding-top:0}
.apw .hm-sec .btn{text-decoration:none}
/* Christmas pieces: hidden here, shown by the build until December 31, 2026 */
.apw .xm{display:none}

/* 1. the first screen: solid navy, the quote, and the film in full color beside it */
.apw .hm-hero{position:relative;background:#0A0F24;color:#F6F4EF}
.apw .hm-h{padding:18px 20px 22px}
.apw .hm-h1{font-size:clamp(42px,13.2vw,62px);line-height:.9;color:#F6F4EF}
.apw .hm-h1 .h1-a{display:block}
.apw .hm-h1 .h1-b{display:block;margin-top:.62em;font-family:var(--f-text);font-stretch:100%;font-weight:600;font-size:16px;letter-spacing:0;line-height:1.3;color:#E3E7F6;text-wrap:balance}
.apw .hm-u{display:grid;justify-items:start;gap:0;margin-top:10px}
.apw .hm-u .grs,.apw .hm-u .hero-call{justify-content:flex-start;margin:0;color:#F6F4EF}
.apw .hm-u .hero-call a,.apw .hm-u .hero-call b{color:#F6F4EF}
.apw .hm-u .grv{width:100%;margin:6px 0 4px}
.apw .hm-lic{margin:8px 0 0;font-size:16px;font-weight:600;line-height:1.45;color:#F6F4EF}
.apw .hm-lic span{display:block;font-weight:400;color:#D5DAF0}
.apw .hm-film{position:relative;height:min(94vw,440px);overflow:hidden;background:#141D3D}
.apw .hm-film picture{display:contents}
.apw .hm-film .hv-po,.apw .hm-film video{position:absolute;inset:0;display:block;width:100%;height:100%;object-fit:cover;object-position:50% 30%}
.apw .hm-film video{opacity:0}
.apw .hm-film.is-live video{opacity:1}
.apw .hm-film::after{content:"";position:absolute;left:0;right:0;bottom:0;height:62%;background:linear-gradient(to top,rgba(7,11,27,.92) 8%,rgba(7,11,27,.66) 46%,rgba(7,11,27,0));pointer-events:none}
.apw .hm-say{position:absolute;z-index:2;left:20px;right:78px;bottom:18px;margin:0;font-size:18px;font-weight:500;line-height:1.4;color:#F6F4EF}
.apw .hm-pp,.apw .hv-pp{position:absolute;z-index:3;right:16px;bottom:18px;display:grid;place-items:center;width:46px;height:46px;padding:0;border:0;border-radius:50%;background:rgba(7,11,27,.72);color:#F6F4EF;cursor:pointer;-webkit-tap-highlight-color:transparent}
.apw .hv-pp[hidden]{display:none}
.apw .hm-pp svg{width:22px;height:22px}
.apw .hv-pp .hv-i2,.apw .hv-pp.is-paused .hv-i1,.apw .hm-pp .i2,.apw .hm-pp.is-paused .i1{display:none}
.apw .hv-pp.is-paused .hv-i2,.apw .hm-pp.is-paused .i2{display:block}
.apw .hm-pp:focus-visible,.apw .hv-pp:focus-visible{outline:3px solid #F6F4EF;outline-offset:2px}

/* the quote card */
.apw .qz{position:relative;margin-top:50px;padding:16px;border-radius:18px;background:#F6F4EF;color:#0E1430;box-shadow:0 24px 44px -20px rgba(0,0,0,.7);scroll-margin-top:124px}
.apw .qz [hidden]{display:none!important}
.apw .qz-t{margin:0;font-family:var(--f-head);font-stretch:68%;font-weight:900;font-size:36px;letter-spacing:-.006em;line-height:.95;color:#0E1430}
.apw .qz-s{margin:6px 0 0;font-size:16px;line-height:1.4;color:#3E4668}
.apw .qz-q{margin:14px 0 0;font-family:var(--f-head);font-stretch:86%;font-weight:800;font-size:20px;line-height:1.2;color:#0E1430}
.apw .qz-dogs{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px;margin-top:8px}
.apw .qz-dogs3{grid-template-columns:repeat(3,minmax(0,1fr))}
.apw .qz-d{display:flex;align-items:center;justify-content:center;min-height:56px;padding:0 4px;border:2px solid rgba(14,20,48,.5);border-radius:12px;background:#FFFFFF;color:#0E1430;font-family:var(--f-head);font-stretch:80%;font-weight:850;font-size:28px;line-height:1;cursor:pointer;-webkit-tap-highlight-color:transparent}
.apw .qz-dw{min-height:52px;font-size:19px;font-stretch:86%;font-weight:800}
@media (hover:hover){.apw .qz-d:hover,.apw .qz-p:hover{border-color:#0E1430}}
.apw .qz-d[aria-pressed="true"]{border-color:#FF4A1C;background:#FF4A1C}
.apw .qz-d:focus-visible,.apw .qz-p:focus-visible{outline:3px solid #0E1430;outline-offset:2px}
/* How often: one choice on each row, the name on the left and its price on the right, like the plan pickers people know from their phone */
.apw .qz-plans{display:grid;grid-template-columns:minmax(0,1fr);gap:8px;margin-top:8px}
.apw .qz-p{position:relative;display:grid;grid-template-columns:20px minmax(0,1fr) auto;align-items:center;column-gap:10px;min-height:48px;padding:4px 12px;border:2px solid rgba(14,20,48,.5);border-radius:12px;background:#FFFFFF;color:#0E1430;font:inherit;text-align:left;cursor:pointer;-webkit-tap-highlight-color:transparent}
.apw .qz-p::before{content:"";box-sizing:border-box;width:20px;height:20px;border:2px solid rgba(14,20,48,.5);border-radius:50%;background:#FFFFFF}
.apw .qz-p b{font-family:var(--f-head);font-stretch:86%;font-weight:800;font-size:18px;line-height:1.1}
.apw .qz-p span{font-size:16px;font-weight:600;line-height:1.2;color:#3E4668;white-space:nowrap}
.apw .qz-p i{position:absolute;right:10px;top:-13px;padding:4px 8px 3px;border-radius:6px;background:#FF4A1C;color:#0E1430;font-family:var(--f-head);font-style:normal;font-stretch:84%;font-weight:800;font-size:15px;line-height:1.1}
.apw .qz-rec{margin-top:6px}
.apw .qz-p[aria-pressed="true"]{border-color:#FF4A1C;background:#FFF0EA;box-shadow:inset 0 0 0 1px #FF4A1C}
.apw .qz-p[aria-pressed="true"]::before{border:6px solid #FF4A1C;background:#0E1430}
.apw .qz-p[aria-pressed="true"] span{color:#0E1430}
/* Your price: the one navy block on the card, with the one orange button in it */
.apw .qz-tot{margin-top:14px;padding:14px;border-radius:12px;background:#0E1430;color:#F6F4EF}
.apw .qz-yp{margin:0;font-size:16px;font-weight:700;line-height:1.2;color:#AEB5D8}
.apw .qz-price{display:flex;align-items:baseline;gap:8px;margin:5px 0 0}
.apw .qz-price b{font-family:var(--f-head);font-stretch:66%;font-weight:900;font-size:64px;letter-spacing:-.01em;line-height:.86;color:#F6F4EF}
.apw .qz-price span{font-size:18px;line-height:1.1;color:#E3E7F6}
.apw .qz-what{margin:7px 0 0;font-size:16px;line-height:1.4;color:#E3E7F6}
.apw .qz .btn-dot{margin-top:12px;text-decoration:none}
.apw .qz .btn-dot:focus-visible{outline-color:#F6F4EF}
/* no hidden fees, no travel fees, no contract, cancel anytime: on the card from the start, two by two */
.apw .qz-yes{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:7px 10px;margin:14px 2px 0;padding:0;list-style:none}
.apw .qz-yes li{display:flex;align-items:center;gap:6px;font-family:var(--f-head);font-stretch:86%;font-weight:750;font-size:16px;line-height:1.2;color:#0E1430;white-space:nowrap}
.apw .qz-yes li::marker{content:none}
.apw .qz-yes svg{flex:0 0 auto;color:#1E7A52}
.apw .qz-fine{margin:10px 0 0;font-size:15px;line-height:1.45;color:#3E4668}
.apw .qz-fine a{display:inline-flex;align-items:center;min-height:44px;color:#0E1430;font-weight:700}
/* the dogs look over the top edge of the card. Two wait there, then there is one for each dog you pick */
.apw .hm-dogs{position:absolute;right:12px;top:0;display:flex;justify-content:flex-end;height:0;pointer-events:none}
.apw .hm-dog{position:relative;top:-49px;display:block;width:50px;height:53.300px;margin-left:-3px;overflow:visible}
.apw .hm-dog:nth-child(n+3){display:none}
.apw .qz[data-qz-n="1"] .hm-dog:nth-child(n+2){display:none}
.apw .qz[data-qz-n="3"] .hm-dog:nth-child(-n+3),.apw .qz[data-qz-n="4"] .hm-dog:nth-child(-n+4),.apw .qz[data-qz-n="5"] .hm-dog:nth-child(-n+5),.apw .qz[data-qz-n="6"] .hm-dog{display:block}
@media (max-width:399px){
.apw .qz-q{margin-top:12px}
.apw .qz-d{min-height:54px}
.apw .qz-plans{gap:6px}
.apw .qz-p{min-height:46px;column-gap:8px;padding:3px 10px}
.apw .qz-p b{font-stretch:80%}
.apw .qz-p span{font-size:15px}
.apw .qz-tot{margin-top:12px;padding:12px}
.apw .qz-price b{font-size:58px}
}
@media (max-width:359px){
.apw .qz{margin-top:40px;padding:14px 12px}
.apw .qz-t{font-size:32px}
.apw .qz-p{padding:3px 9px}
.apw .qz-p b{font-size:17px}
.apw .qz-dw{font-size:17px}
.apw .qz-yes{column-gap:6px}
.apw .qz-yes li{gap:4px;font-size:15px;font-stretch:80%}
.apw .hm-dog{top:-42px;width:43px;height:45.900px;margin-left:-4px}
}

/* the round orange handle: every one of them can be moved */
.apw .hm-k{display:grid;place-items:center;width:56px;height:56px;border-radius:50%;background:#FF4A1C;color:#0E1430;box-shadow:0 6px 18px rgba(10,15,36,.35);pointer-events:none}
.apw .hm-k svg{display:block;width:30px;height:30px}
.apw [data-drag]{position:relative;touch-action:pan-y;cursor:grab;-webkit-user-select:none;user-select:none;-webkit-tap-highlight-color:transparent}
.apw [data-drag].is-drag{cursor:grabbing}
.apw .hm-rng{position:absolute;inset:0;z-index:4;width:100%;height:100%;margin:0;opacity:0;pointer-events:none}
.apw [data-drag]:has(.hm-rng:focus-visible){outline:3px solid #FF6B42;outline-offset:3px}

/* 3. how it works: one phone, four steps */
.apw .hm-hd{max-width:760px}
.apw .hm-vs{margin-top:22px}
.apw .hm-tabs{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:6px}
.apw .hm-tabs button{display:flex;align-items:center;justify-content:center;gap:7px;min-height:52px;padding:0 4px;border:2px solid var(--line2);border-radius:12px;background:#FFFFFF;color:#0E1430;font-family:var(--f-head);font-stretch:84%;font-weight:800;font-size:18px;line-height:1;cursor:pointer;-webkit-tap-highlight-color:transparent}
.apw .hm-tabs b{font-stretch:66%;font-weight:900;font-size:22px;color:#B02A08}
.apw .hm-tabs button[aria-pressed="true"]{border-color:#0E1430;background:#0E1430;color:#F6F4EF}
.apw .hm-tabs button[aria-pressed="true"] b{color:#FF6B42}
.apw .hm-stage{position:relative;display:grid;place-items:center;margin-top:8px;padding:12px 0 14px;border-radius:20px;overflow:hidden;background:#FCE6CC;isolation:isolate;touch-action:pan-y;-webkit-user-select:none;user-select:none;-webkit-touch-callout:none}
.apw .hm-des{position:absolute;inset:0;z-index:-1;display:block;width:100%;height:100%}
.apw .hm-stage .hm-pp{right:12px;bottom:12px;background:#0E1430}
.apw .hm-steps{position:relative;margin:18px 0 0;padding:0;list-style:none}
.apw .hm-steps li{position:relative;margin:0;padding:0}
.apw .hm-steps h3{margin:0;font-family:var(--f-head);font-stretch:74%;font-weight:850;font-size:26px;letter-spacing:-.002em;line-height:1.02;color:var(--ink);text-wrap:balance}
.apw .hm-steps p{margin:8px 0 0;font-size:17px;line-height:1.5;color:var(--ink2)}
.apw .hm-steps p a{white-space:nowrap}
@media (max-width:1023px){
/* one step at a time under the phone. All four are in the page, stacked in one place, so nothing jumps */
.apw .hm-vs.is-js .hm-steps{display:grid}
.apw .hm-vs.is-js .hm-steps li{grid-area:1/1;visibility:hidden}
.apw .hm-vs.is-js[data-s="1"] .hm-steps li:nth-child(1),.apw .hm-vs.is-js[data-s="2"] .hm-steps li:nth-child(2),.apw .hm-vs.is-js[data-s="3"] .hm-steps li:nth-child(3),.apw .hm-vs.is-js[data-s="4"] .hm-steps li:nth-child(4){visibility:visible}
.apw .hm-vs:not(.is-js) .hm-steps li{padding:14px 0}
}
.apw .hm-go{display:flex;flex-direction:column;gap:6px;margin-top:18px}
.apw .hm-go .tl{justify-content:center}

/* the phone. Every size in it is in em, so font-size on .phn makes the whole phone bigger or smaller */
.apw .phn{position:relative;width:27.4em;height:57.4em;font-size:clamp(7.800px,2.400vw,10.200px);border-radius:4.900em;background:linear-gradient(100deg,#8E3413 0,#FFA176 3%,#F0713A 9%,#D9531F 30%,#E8622C 70%,#C9471A 91%,#FFB28C 97%,#8E3413 100%);box-shadow:inset 0 0 0 .100em rgba(255,214,190,.5),inset 0 0 .350em .150em rgba(90,28,6,.45),0 3.600em 5em -2.200em rgba(60,28,10,.6),0 .8em 1.600em -.4em rgba(60,28,10,.3)}
/* on a phone the four step buttons and the whole phone fit on the screen together, under the top bar and over the browser bars (svh) */
@supports (height:1svh){.apw .phn{font-size:clamp(7.800px,min(2.400vw,calc((100svh - 164px)/57.400)),10.200px)}}
.apw .phn::before{content:"";position:absolute;inset:.440em;border-radius:4.500em;background:#05060C;box-shadow:inset 0 0 0 .120em #2A2D38}
.apw .phn::after{content:"";position:absolute;left:0;right:0;top:9.400em;height:.300em;background:rgba(80,26,6,.35);-webkit-mask:linear-gradient(90deg,#000 .440em,transparent .440em calc(100% - .440em),#000 calc(100% - .440em));mask:linear-gradient(90deg,#000 .440em,transparent .440em calc(100% - .440em),#000 calc(100% - .440em));box-shadow:0 38em 0 rgba(80,26,6,.35)}
.apw .ph-b{position:absolute;width:.340em;background:linear-gradient(90deg,#A23C15,#E8622C 60%,#8E3413)}
.apw .ph-b1{left:-.300em;top:10.800em;height:2.700em;border-radius:.200em 0 0 .200em}
.apw .ph-b2{left:-.300em;top:15.400em;height:4.800em;border-radius:.200em 0 0 .200em}
.apw .ph-b3{left:-.300em;top:21.400em;height:4.800em;border-radius:.200em 0 0 .200em}
.apw .ph-b4{right:-.300em;top:17.400em;height:7.600em;border-radius:0 .200em .200em 0;transform:scaleX(-1)}
.apw .ph-scr{position:absolute;inset:1.080em;overflow:hidden;border-radius:3.860em;background:#0A0F24;color:#F6F4EF;isolation:isolate;-webkit-mask-image:radial-gradient(#fff,#000)}
.apw .ph-isl{position:absolute;z-index:6;left:50%;top:1em;width:7.600em;height:2.200em;margin-left:-3.800em;border-radius:1.100em;background:radial-gradient(circle at 6.500em 1.100em,#1D2A55 0 .260em,#0A0E1E .300em .480em,#000 .520em)}
.apw .ph-gl{position:absolute;z-index:7;inset:0;border-radius:inherit;background:linear-gradient(112deg,rgba(255,255,255,.13) 0,rgba(255,255,255,.05) 24%,rgba(255,255,255,0) 24.300%);pointer-events:none}
.apw .phn p{margin:0;color:inherit}
.apw .ph-s{position:absolute;inset:0;opacity:0;visibility:hidden;transition:opacity .35s ease,visibility 0s .35s}
.apw .hm-vs[data-s="1"] .ph-s1,.apw .hm-vs[data-s="2"] .ph-s2,.apw .hm-vs[data-s="3"] .ph-s3,.apw .hm-vs[data-s="4"] .ph-s4{opacity:1;visibility:visible;transition:opacity .35s ease}
.apw .ph-st{position:absolute;z-index:5;left:0;right:0;top:1.150em;display:flex;align-items:center;justify-content:space-between;padding:0 1.900em 0 2.500em;color:#FFFFFF}
.apw .ph-st b{font-family:var(--f-text);font-stretch:96%;font-weight:700;font-size:1.500em;line-height:1.300;font-variant-numeric:tabular-nums}
.apw .ph-ic svg{display:block;width:5.900em;height:1.250em}
.apw .ph-hm{position:absolute;z-index:5;left:50%;bottom:.700em;width:9em;height:.420em;margin-left:-4.500em;border-radius:1em;background:rgba(255,255,255,.85)}
.apw .ph-logo{position:absolute;z-index:3;left:1.500em;top:4.300em;width:9.600em;height:auto}
/* 1 lock screen */
.apw .ph-wall{position:absolute;inset:0;display:block;width:100%;height:100%}
.apw .phn .lk-d{position:absolute;left:0;right:0;top:4.300em;font-size:1.700em;font-weight:600;line-height:1.200;text-align:center;color:#FFFFFF}
.apw .phn .lk-t{position:absolute;left:0;right:0;top:1.120em;font-family:var(--f-head);font-stretch:84%;font-weight:600;font-size:8.300em;letter-spacing:-.02em;line-height:1;text-align:center;color:#FFFFFF}
.apw .lk-n{position:absolute;left:1em;right:1em;top:20.600em;display:grid;grid-template-columns:3.800em minmax(0,1fr);gap:.900em;padding:1.100em 1.200em 1.200em;border-radius:2.200em;background:rgba(246,244,239,.93);color:#0E1430;box-shadow:0 1em 2.400em rgba(10,8,40,.35)}
.apw .lk-n img{display:block;width:3.800em;height:3.800em;border-radius:.950em;background:#F5EBDA;object-fit:contain}
.apw .phn .lk-h{display:flex;align-items:baseline;justify-content:space-between;gap:.5em;font-size:1.360em;line-height:1.200}
.apw .lk-h b{font-weight:750;white-space:nowrap}
.apw .lk-h span{color:#4A5272}
.apw .phn .lk-b{margin-top:.250em;font-size:1.400em;line-height:1.360;color:#0E1430}
/* 2 truck */
.apw .ph-s2{background:#0B1230}
.apw .tk-map{position:absolute;left:0;top:0;display:block;width:100%;height:28.600em}
.apw .tk-t{cursor:grab;touch-action:none;pointer-events:auto}
.apw .tk-chip{position:absolute;z-index:3;right:1.400em;top:4.500em;padding:.300em .900em .240em;border:.150em solid #FF4A1C;border-radius:2em;color:#FF8A66;font-size:1.300em;font-weight:700;line-height:1.300;background:#0B1230}
.apw .tk-c{position:absolute;left:0;right:0;top:27em;bottom:0;padding:1.500em 1.700em 0;border-radius:2.600em 2.600em 0 0;background:#121A38}
.apw .phn .tk-w{display:flex;align-items:center;gap:1em}
.apw .tk-w i{display:grid;place-items:center;flex:0 0 auto;width:2em;height:2em;border-radius:50%;background:#F6E9D8;color:#0E1430;font-size:1.700em;font-style:normal;font-family:var(--f-head);font-weight:800;line-height:1}
.apw .tk-w b{font-family:var(--f-head);font-stretch:96%;font-weight:750;font-size:1.700em;line-height:1.100;color:#FFFFFF}
.apw .phn .tk-m{display:flex;align-items:baseline;gap:.900em;margin-top:.600em;min-height:6em}
.apw .tk-m b{font-family:var(--f-head);font-stretch:66%;font-weight:900;font-size:7.400em;letter-spacing:-.01em;line-height:.82;color:#F6E9D8;font-variant-numeric:tabular-nums}
.apw .tk-m span{font-family:var(--f-head);font-stretch:88%;font-weight:750;font-size:2em;line-height:1;color:#FFFFFF}
.apw .tk-r{height:46px;margin:.200em -.200em .300em;border-radius:23px}
.apw .tk-l{position:absolute;left:0;right:0;top:50%;height:10px;margin-top:-5px;border-radius:5px;background:linear-gradient(90deg,#FF4A1C calc(var(--v)*1%),#2C3767 calc(var(--v)*1%))}
.apw .tk-k{position:absolute;left:calc(var(--v)*1%);top:1px;width:44px;height:44px;margin-left:calc(var(--v)*-.440px)}
.apw .tk-k svg{width:24px;height:24px}
.apw .tk-g{display:grid;grid-template-columns:1.250fr 1fr;border-top:1px solid #2C3767}
.apw .tk-g div{padding:.700em 0 0}
.apw .tk-g div+div{padding-left:1.300em;border-left:1px solid #2C3767}
.apw .tk-g span{display:block;font-size:1.340em;line-height:1.250;color:#AEB5D8}
.apw .tk-g b{display:block;font-family:var(--f-head);font-stretch:96%;font-weight:750;font-size:1.900em;line-height:1.200;color:#FFFFFF;font-variant-numeric:tabular-nums}
.apw .phn .tk-b{display:grid;grid-template-columns:repeat(4,1fr);gap:.600em;margin-top:1.500em}
.apw .tk-b i{height:.600em;border-radius:.300em;background:#2C3767}
.apw .tk-b i:nth-child(1),.apw .is-here .tk-b i:nth-child(2){background:#F6E9D8}
.apw .tk-b i:nth-child(2),.apw .is-here .tk-b i:nth-child(3){background:#FF4A1C}
/* 3 at work */
.apw .wk-i,.apw .wk-v,.apw .wk-v video{position:absolute;inset:0;display:block;width:100%;height:100%;object-fit:cover}
.apw .wk-v video{opacity:0}
.apw .wk-v.is-live video{opacity:1}
.apw .ph-s3::before{content:"";position:absolute;z-index:1;left:0;right:0;top:0;height:7em;background:linear-gradient(rgba(7,11,27,.6),rgba(7,11,27,0))}
.apw .ph-s3::after{content:"";position:absolute;z-index:1;left:0;right:0;bottom:0;height:16em;background:linear-gradient(to top,rgba(7,11,27,.88),rgba(7,11,27,0))}
.apw .phn .wk-c{position:absolute;z-index:2;left:.700em;right:.700em;bottom:1em;font-family:var(--f-head);font-stretch:70%;font-weight:850;font-size:3em;line-height:1;text-align:center;text-wrap:balance;color:#FFFFFF}
/* 4 done */
.apw .ph-s4{background:#0A0F24}
.apw .phn .dn-h{position:absolute;left:.600em;right:.400em;top:3.350em;font-family:var(--f-head);font-stretch:68%;font-weight:850;font-size:2.900em;line-height:1;color:#FFFFFF}
.apw .phn .dn-s{position:absolute;left:1.140em;right:1em;top:9.100em;font-size:1.440em;line-height:1.360;color:#D5DAF0}
.apw .dn-f{position:absolute;left:1.500em;right:1.500em;top:18.200em}
.apw .dn-f img{display:block;width:100%;height:auto;aspect-ratio:1/1.08;object-fit:cover;border-radius:1.400em;background:#D9CDB8}
.apw .dn-f .stamp{right:-.500em;bottom:-.700em;font-size:1.900em}
.apw .phn .dn-n{position:absolute;left:1.140em;right:1em;top:33em;font-size:1.440em;line-height:1.360;color:#D5DAF0}

/* 4. you try it: the yard and the gate */
.apw .hm-try{display:grid;grid-template-columns:minmax(0,1fr);gap:44px}
.apw .hm-try p.lead{margin-top:10px}
.apw .hm-ba{margin-top:20px;overflow:hidden;border-radius:18px;background:#8E8C8C;aspect-ratio:1/.84;isolation:isolate}
.apw .hm-ba img{position:absolute;inset:0;display:block;width:100%;height:100%;object-fit:cover;object-position:50% 40%;-webkit-user-drag:none}
.apw .hm-ba-a{position:absolute;inset:0;clip-path:inset(0 calc(100% - var(--v)*1%) 0 0)}
.apw .hm-ba-l{position:absolute;z-index:2;top:0;bottom:0;left:calc(var(--v)*1%);width:4px;margin-left:-2px;background:#F6F4EF;pointer-events:none}
.apw .hm-ba-k{position:absolute;z-index:3;left:calc(var(--v)*1%);top:62%;width:64px;height:64px;margin:-32px 0 0 -32px;border:4px solid #F6F4EF}
.apw .hm-tag{position:absolute;z-index:1;bottom:14px;padding:7px 12px 6px;border-radius:8px;font-family:var(--f-head);font-stretch:84%;font-weight:800;font-size:18px;line-height:1.1;pointer-events:none;transition:opacity .2s ease}
.apw .hm-tag-a{left:14px;background:#FF4A1C;color:#0E1430}
.apw .hm-tag-b{right:14px;background:#0A0F24;color:#F6F4EF}
.apw .hm-ba.no-a .hm-tag-a,.apw .hm-ba.no-b .hm-tag-b{opacity:0}
.apw .hm-cap{margin:12px 0 0;font-size:16px;line-height:1.45;color:var(--mute)}
.apw .hm-gt{margin-top:20px}
.apw .hm-gt-s{position:relative;overflow:hidden;border-radius:18px;background:#CFE7F5;aspect-ratio:1/.84;isolation:isolate}
.apw .hm-gs{position:absolute;left:0;bottom:0;display:block;width:100%;height:auto;aspect-ratio:1/1}
.apw .hm-gt-p{position:absolute;left:0;bottom:0;width:100%;aspect-ratio:1/1;perspective:1100px;perspective-origin:52% 40%;pointer-events:none}
.apw .hm-gt-g{position:absolute;left:28.500%;top:28.500%;width:47.500%;transform-origin:0 50%;transform:rotateY(74deg);will-change:transform}
.apw .hm-gt-g svg{display:block;width:100%;height:auto;overflow:visible}
.apw .hm-tail{transform-box:fill-box;transform-origin:0 100%}
.apw .hm-gt-f{position:absolute;z-index:3;left:50%;top:50%;width:min(62%,340px);transform:translate(-50%,70%) rotate(9deg);opacity:0;visibility:hidden}
.apw .hm-gt-f .print img{aspect-ratio:1/1}
.apw .hm-gt-f .stamp{right:-14px;bottom:56px;font-size:clamp(17px,4.600vw,21px)}
.apw .hm-gt-f .print-c b{white-space:nowrap}
.apw .hm-gt-f .print-c span{font-stretch:86%;font-size:15px;font-weight:600;letter-spacing:0;text-transform:none;white-space:nowrap}
.apw .hm-gt.is-shut .hm-gt-f{opacity:1;visibility:visible;transform:translate(-50%,-50%) rotate(-3deg)}
.apw .hm-gt-s::after{content:"";position:absolute;z-index:2;inset:0;background:#FFFFFF;opacity:0;pointer-events:none}
.apw .hm-sl{height:68px;margin-top:12px;border-radius:34px;background:#0E1430;color:#F6F4EF}
.apw .hm-sl-t{position:absolute;inset:0;display:grid;place-items:center;padding-left:48px;font-family:var(--f-head);font-stretch:84%;font-weight:750;font-size:21px;line-height:1;opacity:calc(1 - var(--v)*.018)}
.apw .hm-sl-k{position:absolute;top:6px;left:calc(6px + (100% - 68px)*var(--v)/100)}
.apw .hm-re{display:none;align-items:center;justify-content:center;width:100%;min-height:68px;margin-top:12px;border:2px solid var(--line2);border-radius:34px;background:transparent;color:var(--ink);font-family:var(--f-head);font-stretch:88%;font-size:20px;font-weight:750;cursor:pointer}
.apw .hm-re:hover{border-color:var(--ink)}
.apw .hm-gt.is-shut .hm-sl{display:none}
.apw .hm-gt.is-shut .hm-re{display:flex}

/* 5. the videos */
.apw .hm-clips{display:grid;grid-auto-flow:column;grid-auto-columns:min(58vw,290px);gap:14px;margin:24px -20px 0;padding:0 20px 4px;list-style:none;overflow-x:auto;scroll-snap-type:x mandatory;scroll-padding-left:20px;scrollbar-width:none}
.apw .hm-clips::-webkit-scrollbar{display:none}
.apw .hm-clips li{margin:0;scroll-snap-align:start}
.apw .hm-clip{position:relative;display:block;overflow:hidden;aspect-ratio:9/15;border-radius:18px;background:#141D3D;isolation:isolate}
.apw .hm-clip img,.apw .hm-clip video{position:absolute;inset:0;display:block;width:100%;height:100%;object-fit:cover}
.apw .hm-clip video{opacity:0}
.apw .hm-clip.is-live video{opacity:1}
.apw .hm-play{position:absolute;z-index:2;left:50%;top:50%;display:grid;place-items:center;width:76px;height:76px;margin:-38px 0 0 -38px;border-radius:50%;background:#FF4A1C;color:#0E1430;transition:opacity .2s ease}
.apw .hm-play svg{display:block;width:38px;height:38px}
.apw .hm-clip.is-on .hm-play{opacity:0}
.apw .hm-clip:focus-visible{outline-offset:4px}
.apw .hm-clips h3{margin:14px 0 0;font-family:var(--f-head);font-stretch:82%;font-weight:800;font-size:24px;line-height:1.1;color:var(--ink)}
.apw .hm-clips p{margin:4px 0 0;font-size:17px;line-height:1.45;color:var(--ink2)}

/* 6. Juan */
.apw .hm-own{display:grid;grid-template-columns:minmax(0,1fr);gap:24px}
.apw .hm-own .pho{max-width:420px}
.apw .hm-own .pho img{aspect-ratio:1/.82;object-position:50% 12%}
.apw .hm-own blockquote{margin:16px 0 0;font-family:var(--f-head);font-stretch:76%;font-weight:750;font-size:27px;letter-spacing:-.002em;line-height:1.14;color:var(--ink);text-wrap:pretty}
.apw .hm-own p{margin:14px 0 0;font-size:18px;line-height:1.55;color:var(--ink2)}
.apw .hm-own .tl{margin-top:6px}
/* 7. areas */
.apw .hm-day .map{background:#F3E7D2}
.apw .hm-day .map{border-radius:18px;margin-left:0;margin-right:0}
.apw .hm-day .mchip{background:#FFFFFF}
.apw .hm-wh .mchips{margin-top:0;gap:7px}
@media (max-width:599px){.apw .hm-wh .mchip{padding:0 min(3vw,13px);font-size:16.500px;font-stretch:82%}}
.apw .hm-day .mchip[aria-pressed="true"]{background:#FF4A1C}
.apw .hm-yes p{margin:12px 0 0;font-size:17px;line-height:1.5;color:var(--ink2)}
.apw .hm-yes b{color:var(--ink)}
.apw .hm-day .wh-t{margin-top:10px}
/* 9. the last call, on our street at night */
.apw .hm-last{position:relative;overflow:hidden;padding:48px 20px 0;background:#070B1B;color:#F6F4EF}
.apw .hm-last-g{display:grid;grid-template-columns:minmax(0,1fr);gap:30px}
.apw .hm-last h2{font-size:clamp(52px,15.500vw,72px);line-height:.92}
.apw .hm-last .btn{margin-top:20px}
.apw .hm-last .hero-call{justify-content:flex-start;margin-top:8px}
.apw .hm-last .pho img{aspect-ratio:16/10;object-position:32% 40%}
.apw .hm-last .cta-s{margin-top:0;font-size:16px}
.apw .hm-xmas{position:relative;z-index:1;margin:30px 0 0;font-family:var(--f-head);font-stretch:72%;font-weight:800;font-size:30px;line-height:1.05;text-align:center;color:#F6F4EF;text-wrap:balance}
.apw .hm-night{margin:-22px -20px 0;pointer-events:none}
.apw .hm-night svg{display:block;width:100%;height:clamp(190px,27vw,360px)}
.apw .ftr{position:relative}

@media (min-width:600px){
.apw .hm-h1{font-size:72px}
.apw .hm-h1 .h1-b{font-size:19px}
.apw .qz{max-width:560px;padding:22px}
.apw .qz-d{min-height:60px}
.apw .qz-p{min-height:52px;padding:4px 14px}
.apw .qz-tot{padding:16px}
.apw .hm-dogs{right:18px}
.apw .hm-dog{top:-57px;width:58px;height:61.900px}
}
@media (min-width:600px) and (max-width:759px){
.apw .qz-yes{grid-template-columns:repeat(4,auto);justify-content:space-between}
.apw .hm-film{height:420px}
}
@media (max-width:359px){.apw .hm-tabs button{gap:4px;font-size:16px;font-stretch:76%}}
/* from a tablet held upright: the words and the quote on the left, the film on the right, out to the edge of the glass */
@media (min-width:760px){
.apw .in{max-width:none}
.apw .sec{padding-left:32px;padding-right:32px}
.apw .ftr{padding-left:32px;padding-right:32px}
.apw .hm-hero{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,38%)}
.apw .hm-h{padding:30px 34px 40px 32px}
.apw .hm-h1{font-size:clamp(54px,7.600vw,76px)}
.apw .hm-film{position:sticky;top:var(--bar,69px);height:clamp(440px,calc(100vh - var(--bar,69px) - 30px),760px);align-self:start}
.apw .hm-say{left:24px;right:24px;bottom:84px}
.apw .hm-trust .seals-l{padding-left:32px;padding-right:32px}
.apw .hm-trust .seals-m{padding-left:32px;padding-right:32px}
.apw .hm-trust .fmem-top{max-width:none;justify-content:flex-start;gap:22px 56px}
.apw .h2{font-size:clamp(46px,6.400vw,60px)}
.apw .hm-sec{padding-top:84px;padding-bottom:84px}
.apw .hm-tabs{max-width:560px}
.apw .hm-stage{padding:34px 0 40px}
.apw .hm-steps h3{font-size:34px}
.apw .hm-steps p{font-size:19px}
.apw .hm-go{flex-direction:row;align-items:center;gap:8px 26px}
.apw .hm-go .btn{display:inline-flex;min-width:280px}
.apw .hm-try{grid-template-columns:repeat(2,minmax(0,1fr));gap:34px;align-items:start}
.apw .hm-try .h2{font-size:clamp(38px,4.700vw,60px)}
.apw .hm-gt-s{aspect-ratio:1/1}
.apw .hm-ba{aspect-ratio:1/1}
.apw .hm-clips{grid-auto-flow:row;grid-template-columns:repeat(3,minmax(0,1fr));gap:22px;margin-left:0;margin-right:0;padding:0;overflow:visible}
.apw .hm-own .pho img{aspect-ratio:1/1;object-position:50% 0}
.apw .hm-last .pho img{aspect-ratio:4/3}
.apw .hm-own{grid-template-columns:minmax(0,300px) minmax(0,1fr);gap:44px;align-items:center}
.apw .hm-own blockquote{font-size:32px}
.apw .hm-wh{grid-template-columns:minmax(0,.9fr) minmax(0,1.100fr);grid-template-areas:"h m" "c m";grid-template-rows:auto 1fr;column-gap:36px;row-gap:0;align-items:start}
.apw .hm-wh .wh-h{grid-area:h}
.apw .hm-wh .wh-c{grid-area:c;margin-top:24px}
.apw .hm-wh>.map{grid-area:m;align-self:start;margin-top:0}
.apw .hm-last{padding:84px 32px 0}
.apw .hm-last-g{grid-template-columns:minmax(0,1fr) minmax(0,.92fr);gap:40px;align-items:center}
.apw .hm-last h2{font-size:clamp(58px,8vw,112px)}
.apw .hm-last .btn{display:inline-flex;min-width:300px}
.apw .hm-night{margin:-30px -32px 0}
.apw .hm-xmas{font-size:40px;margin-top:44px}
}
@media (min-width:760px) and (max-width:1023px){
.apw .qz{padding:18px}
.apw .qz-s{font-size:16px}
}
@media (min-width:1024px){
.apw .in{max-width:1200px}
.apw .sec{padding-left:40px;padding-right:40px}
.apw .ftr{padding-left:40px;padding-right:40px}
.apw .hm-hero{grid-template-columns:minmax(0,1fr) minmax(0,46%)}
.apw .hm-h{justify-self:end;width:100%;max-width:704px;padding:clamp(26px,4.600vh,60px) 56px clamp(34px,5vh,64px) 40px}
.apw .hm-h1{font-size:clamp(66px,6.500vw,96px);line-height:.88}
.apw .hm-h1 .h1-b{margin-top:16px;font-size:19px}
.apw .qz{max-width:none;margin-top:58px;padding:22px 24px}
.apw .qz-t{font-size:42px}
.apw .qz-s{margin-top:4px;white-space:nowrap}
.apw .qz-q{font-size:21px}
.apw .qz-d{min-height:60px;font-size:30px}
.apw .qz-plans{gap:6px}
.apw .qz-p{min-height:46px}
.apw .qz-p b{font-size:19px}
.apw .qz-p span{font-size:17px}
.apw .qz-tot{display:grid;grid-template-columns:minmax(0,1fr) auto;column-gap:18px;align-items:end;padding:16px 18px 18px}
.apw .qz .qz-go{min-width:200px;margin-top:0;padding:0 22px}
.apw .qz-yes{grid-template-columns:repeat(4,auto);justify-content:space-between;column-gap:4px;margin-left:0;margin-right:0}
.apw .qz-yes li{gap:5px;font-size:16px;font-stretch:80%}
.apw .qz-yes svg{width:16px;height:16px}
.apw .hm-u{grid-template-columns:auto auto;justify-content:start;gap:0 34px;margin-top:14px}
.apw .hm-u .grs{grid-column:auto}
.apw .hm-lic{margin-top:6px}
.apw .hm-lic span{display:inline}
.apw .hm-say{left:36px;right:100px;bottom:32px;max-width:26em;font-size:19px}
.apw .hv-pp{right:32px;bottom:32px}
.apw .hm-trust .seals-m{padding-left:40px;padding-right:40px}
.apw .hm-trust .fmem-top{max-width:1200px;gap:26px 72px}
.apw .hm-sec{padding-top:124px;padding-bottom:124px}
.apw .hm-tabs{display:none}
.apw .hm-how{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.060fr);grid-template-areas:"h s" "l s" "g s";grid-template-rows:auto auto 1fr;column-gap:64px}
.apw .hm-how .hm-hd{grid-area:h}
.apw .hm-vs{display:contents}
.apw .hm-steps{grid-area:l;margin:34px 0 0}
.apw .hm-stage{grid-area:s;align-self:start;margin:0;padding:46px 0 52px;border-radius:26px}
.apw .phn{font-size:11px}
.apw .hm-stage .hm-pp{right:18px;bottom:18px}
.apw .hm-steps li{padding:20px 0 21px 76px;border-top:1px solid var(--line);cursor:pointer;counter-increment:hs}
.apw .hm-steps li:last-child{border-bottom:1px solid var(--line)}
.apw .hm-steps li::before{content:counter(hs);position:absolute;left:0;top:19px;width:52px;font-family:var(--f-head);font-stretch:66%;font-weight:900;font-size:66px;line-height:.8;color:var(--line2);transition:color .2s ease}
.apw .hm-steps h3{font-size:30px}
.apw .hm-steps p{font-size:18px}
.apw .hm-vs[data-s="1"] .hm-steps li:nth-child(1)::before,.apw .hm-vs[data-s="2"] .hm-steps li:nth-child(2)::before,.apw .hm-vs[data-s="3"] .hm-steps li:nth-child(3)::before,.apw .hm-vs[data-s="4"] .hm-steps li:nth-child(4)::before{color:#FF4A1C}
.apw .hm-bar{position:absolute;left:0;right:0;top:-2px;height:3px;background:#FF4A1C;transform:scaleX(0);transform-origin:0 50%}
.apw .hm-vs[data-s="1"] .hm-steps li:nth-child(1) .hm-bar,.apw .hm-vs[data-s="2"] .hm-steps li:nth-child(2) .hm-bar,.apw .hm-vs[data-s="3"] .hm-steps li:nth-child(3) .hm-bar,.apw .hm-vs[data-s="4"] .hm-steps li:nth-child(4) .hm-bar{transform:none}
.apw .hm-go{grid-area:g;align-self:start;margin-top:32px}
.apw .hm-try{gap:56px}
.apw .hm-vid{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,2.200fr);gap:64px;align-items:center}
.apw .hm-clips{margin-top:0}
.apw .hm-own{grid-template-columns:minmax(0,440px) minmax(0,1fr);gap:80px}
.apw .hm-own .pho{max-width:none}
.apw .hm-own blockquote{margin-top:22px;font-size:42px;line-height:1.08}
.apw .hm-own p{margin-top:20px;font-size:20px}
.apw .hm-wh{grid-template-columns:minmax(0,.86fr) minmax(0,1.140fr);column-gap:64px}
.apw .hm-day .map{border-radius:26px}
.apw .hm-ba,.apw .hm-gt-s{border-radius:26px}
.apw .hm-last{padding:120px 40px 0}
.apw .hm-last-g{gap:88px}
.apw .hm-last .btn{min-width:340px;min-height:66px;margin-top:28px;font-size:23px}
.apw .hm-last .cta-pr{margin-top:18px}
.apw .hm-night{margin:-60px -40px 0}
.apw .hm-xmas{font-size:54px;margin-top:72px}
}
@media (min-width:1024px) and (max-width:1239px){
.apw .hm-h{padding-left:28px;padding-right:32px}
.apw .qz{padding:20px 18px}
.apw .qz-yes li{font-size:15px;font-stretch:74%;gap:3px}
.apw .hm-how{column-gap:40px}
.apw .hm-steps li{padding-left:62px}
.apw .hm-steps li::before{font-size:56px}
.apw .hm-steps h3{font-size:27px}
.apw .hm-vid{gap:40px}
}
@media (min-width:1024px) and (max-width:1199px){.apw .hm-u{grid-template-columns:auto}}
@media (min-width:1500px){.apw .hm-hero{grid-template-columns:minmax(0,1fr) minmax(0,calc(50% - 20px))}}

@media (prefers-reduced-motion:no-preference){
.apw .qz-res{animation:qz-in .22s ease-out}
.apw .hm-dog{animation:hm-pop .42s cubic-bezier(.3,1.5,.5,1) both}
.apw .hm-dog:nth-child(2){animation-delay:.06s}
.apw .xt{animation:hm-tw 2.6s ease-in-out infinite}
.apw .xt2{animation-delay:-1.3s}
.apw .hm-vs.is-play[data-s="1"] .lk-n{animation:hm-drop .6s .5s cubic-bezier(.2,1.1,.4,1) both}
.apw .hm-vs.is-play .tk-p,.apw .hm-stage:hover .tk-p{animation:hm-ping 1.6s ease-out infinite}
.apw .hm-vs.is-play[data-s="4"] .dn-f .stamp{animation:hm-stamp .4s .5s cubic-bezier(.3,1.4,.5,1) both}
.apw .hm-vs.is-play .hm-bar{transition:none}
.apw .hm-vs.is-play[data-s="1"] .hm-steps li:nth-child(1) .hm-bar,.apw .hm-vs.is-play[data-s="2"] .hm-steps li:nth-child(2) .hm-bar,.apw .hm-vs.is-play[data-s="3"] .hm-steps li:nth-child(3) .hm-bar,.apw .hm-vs.is-play[data-s="4"] .hm-steps li:nth-child(4) .hm-bar{animation:hm-fill var(--t,5s) linear both}
.apw .hm-gt.is-shut .hm-gt-f{transition:transform .55s .18s cubic-bezier(.2,1.15,.4,1),opacity .2s .18s}
.apw .hm-gt.is-shut .hm-gt-s::after{animation:hm-flash .45s ease-out}
.apw .hm-gt.is-shut .stamp{animation:hm-stamp .36s .7s cubic-bezier(.3,1.4,.5,1) both}
.apw .hm-tail{animation:hm-wag .5s ease-in-out infinite alternate}
.apw .is-nudge .hm-k{animation:hm-nudge 1.5s ease-in-out 2}
}
@keyframes qz-in{from{opacity:0;transform:translateY(-6px)}to{opacity:1;transform:none}}
@keyframes hm-pop{from{transform:translateY(60%);clip-path:inset(-40% -40% 60% -40%)}to{transform:none;clip-path:inset(-40% -40% 0 -40%)}}
@keyframes hm-tw{0%,100%{opacity:1}50%{opacity:.35}}
@keyframes hm-drop{from{opacity:0;transform:translateY(-3em) scale(.94)}to{opacity:1;transform:none}}
@keyframes hm-ping{from{transform:scale(.7);opacity:.5}to{transform:scale(1.5);opacity:0}}
@keyframes hm-stamp{from{opacity:0;transform:rotate(-7deg) scale(1.9)}to{opacity:1;transform:rotate(-7deg) scale(1)}}
@keyframes hm-fill{from{transform:scaleX(0)}to{transform:none}}
@keyframes hm-flash{from{opacity:.95}to{opacity:0}}
@keyframes hm-wag{from{transform:rotate(-9deg)}to{transform:rotate(14deg)}}
@keyframes hm-nudge{0%,100%{transform:none}30%{transform:translateX(14px)}60%{transform:translateX(-5px)}}
@media print{.apw .hm-film video,.apw .hv-pp,.apw .hm-pp{display:none}}
""") + _day_map()
