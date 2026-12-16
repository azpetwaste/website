"""The look of the public site. Nov 2026 redesign ("yard sign").

One idea: every screen reads like a yard sign. Big sign type, flat fields of the three brand colors
(navy, orange, cream), and real gate photos shown as date stamped prints. No glow, no gradients,
no boxes around things you cannot tap.

Type: one family, Archivo, the logo's own typeface. Narrow and heavy for headlines (font-stretch 66 to 74),
a touch narrow for buttons and small headings (86 to 90), and a touch wide for reading text (104).
It is one file, served from /assets/fonts/, not from Google.

parts.py imports every string here. Edit the look in this file, not in parts.py."""
import re


def _min(css):
    css = re.sub(r'/\*.*?\*/', '', css, flags=re.S)
    css = re.sub(r'\s*\n\s*', '', css)
    css = re.sub(r'\s*([{};,>])\s*', r'\1', css)
    css = re.sub(r':\s+', ':', css)
    return css.replace(';}', '}').strip()


FONTS = '<link rel="preload" href="/assets/fonts/archivo-var-v1.woff2" as="font" type="font/woff2" crossorigin>'

# The .apw and .apw.dark lines keep their shape on purpose: build/build.mjs reads the dark values out of this string.
BASE_CSS = (
    '@font-face{font-family:"Archivo";font-style:normal;font-display:swap;font-weight:100 900;font-stretch:62% 125%;src:url(/assets/fonts/archivo-var-v1.woff2) format("woff2")}\n'
    '@font-face{font-family:"APW Head Fallback";src:local("Arial Bold"),local("Arial-BoldMT"),local("Arial");size-adjust:74%;ascent-override:118%;descent-override:26%;line-gap-override:0%}\n'
    ':root{--f-text:"Archivo",ui-sans-serif,system-ui,-apple-system,"Segoe UI",Roboto,Arial,sans-serif;--f-head:"Archivo","APW Head Fallback","Arial Narrow",Arial,sans-serif}\n'
    'body{margin:0;background:#070B1B}\n'
    '*{box-sizing:border-box}\n'
    '.apw{--bg:#FFFFFF;--bg2:#F6F4EF;--bg3:#E4EEF8;--card:#FFFFFF;--ink:#0E1430;--ink2:#3E4668;--mute:#4A5272;--line:#E2DDD2;--line2:#B9BED3;--field:#8A91B0;--accent:#FF4A1C;--accent-hi:#FF6B42;--accent-ink:#0E1430;--accent-text:#B02A08;--accent-soft:#FFE1D6;--ok:#1E7A52;--ok-soft:#E3F1EA;--band:#0A0F24;--band2:#111936;--shadow:0 14px 34px rgba(10,15,36,.14);font-family:var(--f-text);font-stretch:104%;-webkit-font-smoothing:antialiased;text-rendering:optimizeLegibility}\n'
    '.apw.dark{--bg:#0A0F24;--bg2:#0E1530;--bg3:#101A38;--card:#141D3D;--ink:#F6F4EF;--ink2:#D5DAF0;--mute:#AEB5D8;--line:rgba(255,255,255,.14);--line2:rgba(255,255,255,.3);--field:#6B7398;--accent-text:#FF8A66;--accent-soft:rgba(255,74,28,.16);--ok:#4CC38A;--ok-soft:rgba(76,195,138,.15);--band:#070B1B;--band2:#111936;--shadow:0 18px 40px rgba(0,0,0,.5)}\n'
    + _min(r"""
.apw a{color:var(--accent-text)}
.mono{font-family:var(--f-text);font-stretch:104%;font-variant-numeric:tabular-nums}
.wm{font-family:var(--f-head);font-weight:800;text-transform:uppercase;letter-spacing:.045em;line-height:1}
.eb{margin:0;font-size:15px;font-weight:700;line-height:1.4;color:var(--mute)}
.h1{margin:0;font-family:var(--f-head);font-stretch:68%;font-weight:850;letter-spacing:-.006em;line-height:.92;text-wrap:balance}
.h2{margin:0;font-family:var(--f-head);font-stretch:68%;font-weight:850;font-size:clamp(40px,11vw,50px);letter-spacing:-.006em;line-height:.96;text-wrap:balance}
.lead{margin:14px 0 0;font-size:18px;line-height:1.55;color:var(--ink2)}
.nb{white-space:nowrap}
.btn{display:flex;align-items:center;justify-content:center;gap:10px;min-height:58px;padding:0 26px;border-radius:12px;border:2px solid transparent;font-family:var(--f-head);font-stretch:88%;font-size:20px;font-weight:750;letter-spacing:.004em;line-height:1;cursor:pointer;text-decoration:none;white-space:nowrap}
.btn:disabled{opacity:.45;cursor:not-allowed}
.btn:not(:disabled):active{transform:translateY(1px)}
.apw .btn-dot{background:var(--accent);color:var(--accent-ink)}
.apw .btn-dot:not(:disabled):hover{background:var(--accent-hi);color:var(--accent-ink)}
.apw .btn-ink{background:var(--ink);color:var(--bg)}
.apw .btn-line{background:transparent;color:var(--ink);border-color:var(--line2)}
.apw .btn-line:hover{border-color:var(--ink)}
.apw .btn-line-n{background:transparent;color:#FFFFFF;border-color:rgba(255,255,255,.34)}
.apw .btn-line-n:hover{border-color:#FFFFFF}
.apw .btn-pay{background:#000000;color:#FFFFFF;border-color:#000000}
.apw.dark .btn-pay{border-color:rgba(255,255,255,.4)}
.ibtn{width:48px;height:48px;flex:0 0 48px;display:grid;place-items:center;border-radius:12px;border:2px solid var(--line2);background:transparent;color:var(--ink);cursor:pointer;padding:0;text-decoration:none}
.apw .ibtn-n{border-color:rgba(255,255,255,.3);color:#F6F4EF}
.ldot{display:inline-block;width:9px;height:9px;flex:0 0 9px;border-radius:50%;background:#FF4A1C}
details>summary{list-style:none;cursor:pointer}
details>summary::-webkit-details-marker{display:none}
.chev{transition:transform .2s ease}
details[open]>summary .chev{transform:rotate(45deg)}
input:focus-visible,button:focus-visible,a:focus-visible,summary:focus-visible,textarea:focus-visible,ul:focus-visible{outline:3px solid #FF6B42;outline-offset:2px}
.apw .btn-dot:focus-visible{outline-color:#F6F4EF}
@media (prefers-reduced-motion:reduce){.chev{transition:none}}
"""))

# ---------- small pieces used inside the sections ----------
SITE_CSS = _min(r"""
/* the date stamped print: how every real gate photo is shown */
.apw .print{position:relative;margin:0;padding:10px 10px 0;background:#F6F4EF;color:#0E1430;box-shadow:0 24px 44px -20px rgba(0,0,0,.7)}
.apw .print img{display:block;width:100%;height:auto;object-fit:cover;background:#D9CDB8}
.apw .print p.print-c{display:flex;align-items:baseline;justify-content:space-between;gap:12px;margin:0;padding:9px 2px 11px;font-size:16px;line-height:1.1;color:#0E1430}
.apw .print-c b{font-family:var(--f-head);font-stretch:80%;font-weight:700;font-size:17px;letter-spacing:.02em;font-variant-numeric:tabular-nums}
.apw .print-c span{font-family:var(--f-head);font-stretch:104%;font-weight:800;font-size:10.5px;letter-spacing:.14em;text-transform:uppercase}
.apw .stamp{position:absolute;z-index:2;padding:3px;border:2.5px solid #FF4A1C;border-radius:9px;background:rgba(246,244,239,.95);color:#B02A08;transform:rotate(-7deg);font-family:var(--f-head);font-stretch:72%;font-weight:800;font-size:22px;letter-spacing:.05em;line-height:1;text-transform:uppercase;white-space:nowrap}
.apw .stamp>span{display:flex;align-items:baseline;gap:.5em;padding:7px 11px 6px;border:1px solid #FF4A1C;border-radius:5px}
.apw .stamp i{font-style:normal;font-weight:650;font-size:.74em;letter-spacing:.04em}
/* a real photo from the shoot: flat, no frame. Prints are only for gate photos */
.apw .pho{margin:0}
.apw .pho img{display:block;width:100%;height:auto;border-radius:6px;background:#141D3D;object-fit:cover}
.apw .pho figcaption{margin-top:10px;font-size:15px;line-height:1.4;color:var(--mute)}
/* A photo as a print: the cream paper frame of the gate photo, with its caption printed on the paper (Joe, Nov 18, 2026:
   "maybe we can do a small box around the pictures... it clashes just a tiny bit"). A raw daylight photo on the navy page
   was the one thing with no edge. Add pho-pr to a figure.pho. */
.apw .pho.pho-pr{padding:10px 10px 0;background:#F6F4EF;color:#0E1430;box-shadow:0 24px 44px -20px rgba(0,0,0,.7)}
.apw .pho.pho-pr img{border-radius:0;background:#D9CDB8}
.apw .pho.pho-pr figcaption{margin:0;padding:10px 2px 12px;font-family:var(--f-head);font-stretch:82%;font-weight:700;font-size:18px;letter-spacing:.01em;line-height:1.15;color:#0E1430}
/* links inside running text: cream words on an orange underline */
.apw .sec p a:not(.btn):not(.tl),.apw .sec li a:not(.btn),.apw .promise p a{color:var(--ink);font-weight:700;text-decoration:underline;text-decoration-thickness:2px;text-underline-offset:4px;text-decoration-color:var(--accent)}
.apw .sec p a:not(.btn):not(.tl):hover,.apw .sec li a:not(.btn):hover{text-decoration-color:currentColor}
/* text link with a bold underline */
.apw .tl{display:inline-flex;align-items:center;min-height:44px;font-size:17px;font-weight:700;color:var(--ink);text-decoration:underline;text-decoration-thickness:2px;text-underline-offset:5px;text-decoration-color:var(--accent)}
.apw .tl:hover{text-decoration-color:currentColor}
/* a text message from us */
.apw .bub{display:inline-block;max-width:100%;margin-top:12px;padding:12px 16px;border-radius:20px 20px 20px 6px;background:var(--card);font-size:16px;line-height:1.45;color:var(--ink)}
/* dogs on the price picker */
.apw .dogrow{display:flex;flex-wrap:wrap;justify-content:center;gap:2px;min-height:44px}
.apw .dogf{display:block;width:44px;height:44px;animation:dogPop .4s cubic-bezier(.3,1.6,.5,1) both}
.apw .dogf svg{display:block;width:100%;height:100%}
@keyframes dogPop{from{transform:scale(.2) rotate(-20deg);opacity:0}to{transform:none;opacity:1}}
/* questions: plain rows that open */
.apw .qcol{min-width:0}
.apw .qa{border-bottom:1px solid var(--line)}
.apw .qcol:first-child{border-top:1px solid var(--line)}
.apw .qa summary{display:flex;align-items:center;gap:16px;min-height:64px;padding:14px 0}
.apw .qb{flex:1;margin:0;font-family:var(--f-head);font-stretch:88%;font-weight:750;font-size:20px;letter-spacing:0;line-height:1.2;color:var(--ink)}
.apw .qa-i{position:relative;flex:0 0 22px;width:22px;height:22px}
.apw .qa-i::before,.apw .qa-i::after{content:"";position:absolute;left:2px;right:2px;top:10px;height:2.5px;border-radius:2px;background:var(--accent)}
.apw .qa-i::after{transform:rotate(90deg);transition:transform .18s ease}
.apw .qa[open] .qa-i::after{transform:none}
.apw .ab p{margin:0;padding:0 38px 20px 0;font-size:17px;line-height:1.55;color:var(--ink2)}
/* a slot that waits for real content (design canvas only) */
.ph{display:grid;place-items:center;text-align:center;border:2px solid var(--field);background:var(--bg3);color:var(--mute);font-size:13px;line-height:1.2}
@media (prefers-reduced-motion:reduce){.apw .dogf{animation:none}.apw .qa-i::after{transition:none}}
""")

# the service map: flat chips, the key line, the coming soon note (the map drawing styles live in truemap.py)
MAP_FIX_CSS = _min(r"""
.apw .map{margin:0 -20px;border:0;background:#141D3D}
.apw .mchips{display:flex;flex-wrap:wrap;gap:8px;margin-top:22px}
.apw .mchip{display:inline-flex;align-items:center;min-height:46px;padding:0 16px;border:2px solid var(--line2);border-radius:12px;background:transparent;color:var(--ink);font-family:var(--f-head);font-stretch:88%;font-size:18px;font-weight:750;cursor:pointer;white-space:nowrap}
.apw .mchip:hover{border-color:var(--ink)}
.apw .mchip[aria-pressed="true"]{background:var(--accent);border-color:var(--accent);color:#0E1430}
.apw .mkey{display:flex;align-items:center;gap:10px;margin:16px 0 0;font-size:16px;line-height:1.45;color:var(--ink2)}
.apw .mkey-sw{flex:0 0 16px;width:16px;height:16px;border-radius:3px;background:#FF4A1C}
.apw .soon{margin-top:0;padding-top:22px;border-top:1px solid var(--line)}
.apw .soon-h{margin:0;font-family:var(--f-head);font-stretch:84%;font-weight:800;font-size:22px;line-height:1.1;color:var(--ink)}
.apw .soon-l{margin:8px 0 0;font-size:17px;line-height:1.5;color:var(--ink)}
.apw .soon-p{margin:8px 0 0;font-size:16px;line-height:1.5;color:var(--ink2)}
.apw .soon-b{margin-top:16px}
.apw .zipf{margin-top:26px;padding-top:22px;border-top:1px solid var(--line)}
.apw .zipf label{display:block;font-family:var(--f-head);font-stretch:84%;font-weight:800;font-size:22px;line-height:1.1}
.apw .zipf-r{display:flex;gap:10px;margin-top:12px}
.apw .zipf input{flex:1;min-width:0;height:58px;padding:0 16px;border-radius:12px;border:2px solid var(--line2);background:transparent;color:var(--ink);font:inherit;font-size:20px;font-variant-numeric:tabular-nums;letter-spacing:.06em}
.apw .zipf input::placeholder{color:var(--field);letter-spacing:0}
.apw .zipr{margin-top:14px;padding:14px 16px;border-radius:12px;border:2px solid var(--line2);font-size:16px;line-height:1.5;color:var(--ink2)}
.apw .zipr p{margin:0}
.apw .zipr b,.apw .zipr strong{color:var(--ink)}
.apw .zipr-ok{display:flex;gap:12px;align-items:flex-start;border-color:var(--ok)}
.apw .zipr-ok>span{display:grid;place-items:center;flex:0 0 28px;width:28px;height:28px;border-radius:50%;background:var(--ok);color:#0A0F24}
.apw .zipr-ok b{display:block;font-size:18px}
.apw .zipr-ok small{display:block;margin-top:2px;font-size:15px;color:var(--mute)}
.apw .zipr-ok p{margin-top:6px}
.apw .zipe{margin:12px 0 0;font-size:15px;color:var(--accent-text)}
@media (min-width:1024px){.apw .map{margin:0;border-radius:6px}}
""")

# the frame around the animated visit
SCENE_FIX_CSS = _min(r"""
.apw .vsw{border-radius:14px;box-shadow:none;border:2px solid rgba(255,255,255,.18)}
.apw .vs .chipv{font-family:var(--f-text);font-size:14px;font-weight:700;letter-spacing:0;text-transform:none;border-radius:8px}
.apw .vs .capv{border-radius:10px}
.apw .vsw .vtag{font-family:var(--f-text);font-size:14px;font-weight:700;letter-spacing:0;text-transform:none}
.apw .vs .stampv{font-family:var(--f-head);font-stretch:72%;font-weight:800;letter-spacing:.05em}
""")

# The phone with our videos (home page, How it works). One flat orange phone, like a work phone in a bright case.
# Under 500 px of room the clip names are chips under the phone. With more room they are a list beside it.
# src/runtime/reel.js runs it and adds .is-js. Until then the video keeps the browser's own controls, so it works with no script.
REEL_CSS = _min(r"""
.apw .how-v{container-type:inline-size}
.apw .rl{display:grid;grid-template-columns:minmax(0,1fr);justify-items:center;row-gap:18px}
.apw .rl-ph{position:relative;width:min(100%,276px);padding:9px;border-radius:40px;background:#FF4A1C}
.apw .rl-ph::before,.apw .rl-ph::after{content:"";position:absolute;width:4px;background:#FF4A1C}
.apw .rl-ph::before{right:-4px;top:24%;height:13%;border-radius:0 3px 3px 0}
.apw .rl-ph::after{left:-4px;top:19%;height:8%;border-radius:3px 0 0 3px}
.apw .rl-scr{position:relative;overflow:hidden;aspect-ratio:9/16;border:3px solid #0A0F24;border-radius:31px;background:#070B1B;isolation:isolate;scroll-margin:84px 0 16px}
.apw .rl-po,.apw .rl-v{position:absolute;inset:0;display:block;width:100%;height:100%;object-fit:cover}
.apw .rl.is-js .rl-scr{cursor:pointer}
.apw .rl.is-js .rl-v{opacity:0}
.apw .rl.is-js.is-live .rl-v{opacity:1}
.apw .rl-bars{position:absolute;z-index:2;left:16px;right:16px;top:13px;display:none;gap:4px;pointer-events:none}
.apw .rl.is-js .rl-bars{display:flex}
.apw .rl-bars i{flex:1;height:4px;overflow:hidden;border-radius:2px;background:rgba(7,11,27,.5);box-shadow:0 0 0 1px rgba(7,11,27,.3)}
.apw .rl-bars b{display:block;height:100%;background:#F6F4EF;transform:scaleX(0);transform-origin:0 50%}
.apw .rl-pp{position:absolute;z-index:3;left:11px;bottom:11px;display:none;place-items:center;width:44px;height:44px;padding:0;border:0;border-radius:12px;background:#0A0F24;color:#F6F4EF;cursor:pointer}
.apw .rl.is-js .rl-pp{display:grid}
.apw .rl-pp svg{display:block;width:22px;height:22px}
.apw .rl-pp .rl-pl,.apw .rl.is-play .rl-pp .rl-pa{display:block}
.apw .rl-pp .rl-pa,.apw .rl.is-play .rl-pp .rl-pl{display:none}
.apw .rl:not(.is-play) .rl-pp{left:50%;top:50%;bottom:auto;width:76px;height:76px;margin:-38px 0 0 -38px;border-radius:18px;background:#FF4A1C;color:#0E1430}
.apw .rl:not(.is-play) .rl-pp svg{width:38px;height:38px}
.apw .rl-pp:focus-visible{outline-color:#F6F4EF}
.apw .rl-l{display:flex;flex-wrap:wrap;justify-content:center;gap:8px;width:100%}
.apw .rl-i{display:inline-flex;align-items:center;min-height:46px;padding:0 14px;border:2px solid var(--line2);border-radius:12px;color:var(--ink);font-family:var(--f-head);font-stretch:88%;font-size:17px;font-weight:750;line-height:1.1;text-decoration:none;white-space:nowrap}
.apw .rl-i:hover{border-color:var(--ink)}
.apw .rl-i[aria-current="true"]{background:var(--accent);border-color:var(--accent);color:#0E1430}
.apw .rl-ic,.apw .rl-s,.apw .rl-d{display:none}
@container (min-width:500px){
.apw .rl{grid-template-columns:auto minmax(0,1fr);column-gap:30px;align-items:center;justify-items:stretch}
.apw .rl-ph{width:clamp(200px,calc((100vh - 120px) * .5625),276px)}
.apw .rl-l{display:block;border-top:1px solid var(--line)}
.apw .rl-i,.apw .rl-i:hover,.apw .rl-i[aria-current="true"]{display:grid;grid-template-columns:26px minmax(0,1fr) auto;grid-template-areas:"i t d" "i s s";column-gap:12px;row-gap:4px;align-items:baseline;min-height:0;padding:15px 0 16px;border:0;border-bottom:1px solid var(--line);border-radius:0;background:transparent;color:var(--ink);font-stretch:86%;font-size:21px;font-weight:800;white-space:normal}
.apw .rl-ic{grid-area:i;align-self:start;display:grid;place-items:center;width:26px;height:26px;border-radius:7px;color:var(--mute)}
.apw .rl-ic svg{display:block;width:16px;height:16px}
.apw .rl-i[aria-current="true"] .rl-ic{background:var(--accent);color:#0E1430}
.apw .rl-t{grid-area:t}
.apw .rl-i:hover .rl-t{text-decoration:underline;text-decoration-thickness:2px;text-underline-offset:4px;text-decoration-color:var(--accent)}
.apw .rl-s{grid-area:s;display:block;font-family:var(--f-text);font-stretch:104%;font-size:16px;font-weight:400;line-height:1.4;color:var(--ink2)}
.apw .rl-d{grid-area:d;display:block;font-family:var(--f-text);font-stretch:104%;font-size:15px;font-weight:400;font-variant-numeric:tabular-nums;color:var(--mute)}
}
/* on a computer the phone stays on screen while the steps scroll by, so the phone and what sits with it must fit the height of the window */
@media (min-width:1024px) and (max-width:1167px){.apw .rl-ph{width:clamp(190px,calc((100vh - 400px) * .5625),276px)}}
@media (min-width:1168px){.apw .rl-ph{width:clamp(200px,calc((100vh - 250px) * .5625),276px)}}
""")

# The header video (home page). One film of a real visit plays behind the H1, under a flat navy layer so the words stay easy to read.
# The film also sits behind the top bar while the page is at the very top (html.hv-top, set in the page head and kept by src/runtime/hv.js).
# Everything that sits on the film is see through: the Book buttons are an orange outline, not a filled box. Joe, Nov 15, 2026.
HV_CSS = _min(r"""
.apw .hero-hv{isolation:isolate;overflow:visible;padding-bottom:76px;background:#0A0F24}
.apw .hv{position:absolute;z-index:-1;left:0;right:0;bottom:0;top:-69px;overflow:hidden;background:#0A0F24}
.apw .hv picture{display:contents}
.apw .hv-po,.apw .hv video{position:absolute;left:0;top:0;width:100%;height:100%;object-fit:cover;object-position:50% 38%}
.apw .hv video{opacity:0}
.apw .hv.is-live video{opacity:1}
.apw .hv::after{content:"";position:absolute;left:0;top:0;right:0;bottom:0;background:rgba(10,15,36,.58)}
.apw .hero-hv .hero-h1,.apw .hero-hv .hero-p,.apw .hero-hv .hero-call,.apw .hero-hv .hero-call a,.apw .hero-hv .hero-call b{color:#F6F4EF}
.apw .hero-hv .h1-b{color:#F6F4EF}
.apw .hero-hv .hero-sm,.apw .hero-hv .hero-pr span{color:#E3E7F6}
.apw .hero-hv .hero-pr,.apw .hero-hv .hero-pr b{color:#F6F4EF}
.apw .hero-hv .hero-p{margin-bottom:0}
.apw .hero-hv .btn-dot{background:transparent;border-color:#FF4A1C;border-width:3px;color:#F6F4EF}
.apw .hero-hv .btn-dot:not(:disabled):hover{background:#FF4A1C;color:#0E1430}
.apw .hv-pp{position:absolute;z-index:2;right:16px;bottom:16px;display:flex;align-items:center;justify-content:center;width:44px;height:44px;padding:0;border:2px solid rgba(246,244,239,.7);border-radius:50%;background:transparent;color:#F6F4EF;cursor:pointer;-webkit-tap-highlight-color:transparent}
.apw .hv-pp[hidden]{display:none}
.apw .hv-pp:hover{border-color:#F6F4EF}
.apw .hv-pp:focus-visible{outline:3px solid #F6F4EF;outline-offset:3px}
.apw .hv-pp .hv-i2,.apw .hv-pp.is-paused .hv-i1{display:none}
.apw .hv-pp.is-paused .hv-i2{display:block}
html.hv-top .apw .hdr:has(+ .hero-hv){background:transparent;border-bottom-color:transparent}
html.hv-top .apw .hdr:has(+ .hero-hv) .hbook{background:transparent;border-color:#FF4A1C;color:#F6F4EF}
html.hv-top .apw .hdr:has(+ .hero-hv) .hbook:hover{background:#FF4A1C;color:#0E1430}
@media (min-width:1024px){
.apw .hv{top:-89px}
.apw .hero-hv{padding-top:clamp(56px,9vh,104px);padding-bottom:clamp(84px,13vh,140px)}
.apw .hero-hv .hero-g{grid-template-columns:minmax(0,1fr);grid-template-areas:"t" "p" "q" "c" "s" "r";grid-template-rows:auto}
.apw .hero-hv .hero-pr{grid-area:q;margin-top:24px;font-size:21px}
.apw .hero-hv .hero-pr b{font-size:48px}
.apw .hero-hv .hero-pr span{font-size:17px}
.apw .hero-hv .hero-p{max-width:30em}
.apw .hero-hv .h1-a{max-width:6.7em}
.apw .hero-hv{min-height:min(74vh,740px)}
.apw .hero-hv .hero-g{align-content:center}
.apw .hv-pp{right:40px;bottom:28px}
.apw .hv-po,.apw .hv video{object-position:50% 30%}
}
@media print{.apw .hv video,.apw .hv-pp{display:none}}
""")

HDR_CSS = _min(r"""
.apw .hdr{position:sticky;top:0;z-index:20;background:var(--bg);border-bottom:1px solid var(--line)}
.apw .hin{display:flex;align-items:center;gap:8px;max-width:1280px;height:68px;margin:0 auto;padding:0 12px 0 14px}
.apw .hlogo{display:flex;align-items:center;flex:0 0 auto;min-height:48px;text-decoration:none}
.apw .lgo{display:block;width:auto;height:54px}
.apw .hsp{flex:1}
.apw .dnav,.apw .hcall{display:none}
.apw .hbook{min-height:44px;padding:0 14px;border-radius:10px;font-size:17px}
/* Customer login (Joe, Nov 19, 2026). It opens My Yard. On a phone it is the words "Log in" by the Book now button
   (under 360 wide there is no room, so it is in the menu only). From a small tablet up it has a person and the words
   "Customer login", and on a computer it is an outline button. It is see through, like everything on the header video.
   The widths below were measured: every step leaves 8 px or more between the logo and the buttons. */
.apw .hlog{display:inline-flex;align-items:center;gap:7px;flex:0 0 auto;min-height:44px;padding:0 10px;border-radius:10px;color:var(--ink);font-family:var(--f-head);font-stretch:88%;font-size:17px;font-weight:750;text-decoration:none;white-space:nowrap}
.apw .hlog svg{flex:none}
.apw .hlog-s{display:none}
.apw .hlog:hover{color:var(--accent-text)}
@media (max-width:599px){.apw .hlog-l{display:none}.apw .hlog-s{display:inline}}
@media (max-width:519px){.apw .hlog{padding:0 6px;text-decoration:underline;text-decoration-thickness:2px;text-underline-offset:5px;text-decoration-color:var(--accent)}.apw .hlog svg{display:none}}
@media (max-width:459px){.apw .lgo{height:46px}}
@media (max-width:429px){.apw .hin{gap:6px;padding:0 10px 0 12px}.apw .hbook{padding:0 12px;font-size:16px}.apw .hlog{padding:0 3px;font-size:16px}}
@media (max-width:399px){.apw .lgo{height:38px}}
@media (max-width:374px){.apw .hin{gap:5px;padding:0 8px 0 10px}.apw .hbook{padding:0 10px}}
@media (max-width:359px){.apw .hlog{display:none}.apw .lgo{height:40px}}
@media (max-width:1023px){.has-dk .apw .hbook{display:none}}
@media (min-width:1024px){
.apw .hin{height:88px;padding:0 40px;gap:10px}
.apw .lgo{height:70px}
.apw .dnav{display:flex;align-items:center;gap:2px;margin-left:22px}
.apw .dnav a{display:inline-flex;align-items:center;min-height:44px;padding:0 12px;border-radius:10px;color:var(--ink);font-family:var(--f-head);font-stretch:90%;font-size:18px;font-weight:650;text-decoration:none;white-space:nowrap}
.apw .dnav>a:hover,.apw .dnav .ddt:hover{color:var(--accent-text)}
.apw .hbook{min-height:50px;padding:0 24px;border-radius:12px;font-size:19px}
.apw .hlog{min-height:50px;padding:0 16px;border:2px solid var(--line2);border-radius:12px;font-size:18px}
.apw .hlog:hover{border-color:var(--accent);color:var(--ink)}
.apw .mbtn{display:none}
}
@media (min-width:1024px) and (max-width:1239px){.apw .hin{padding:0 20px;gap:8px}.apw .lgo{height:52px}.apw .dnav{margin-left:6px;gap:0}.apw .dnav a{padding:0 7px;font-size:16px}.apw .hlog{padding:0 12px;font-size:16px}.apw .hbook{padding:0 16px;font-size:17px}}
@media (min-width:1024px) and (max-width:1099px){.apw .hlog-l{display:none}.apw .hlog-s{display:inline}}
@media (min-width:1240px) and (max-width:1439px){.apw .hin{padding:0 28px}.apw .lgo{height:62px}.apw .dnav{margin-left:12px}.apw .dnav a{padding:0 9px;font-size:17px}.apw .hlog{padding:0 14px;font-size:17px}.apw .hbook{padding:0 20px;font-size:18px}}
@media (min-width:1440px){.apw .hin{max-width:1440px}}
@media (min-width:1560px){.apw .hin{max-width:1540px}.apw .hcall{display:inline-flex;align-items:center;min-height:44px;margin-right:10px;color:var(--ink);font-family:var(--f-head);font-stretch:90%;font-size:20px;font-weight:750;letter-spacing:.01em;text-decoration:none;white-space:nowrap}.apw .hcall:hover{color:var(--accent-text)}}
""")

DD_CSS = _min(r"""
.apw .dd{position:relative;display:flex;align-items:center}
.apw .dnav .ddt{gap:4px}
.apw .ddc{width:14px;height:14px;transition:transform .15s}
.apw .dd:hover .ddc,.apw .dd:focus-within .ddc{transform:rotate(180deg)}
.apw .ddm{position:absolute;top:100%;left:50%;z-index:30;padding-top:8px;opacity:0;visibility:hidden;transform:translate(-50%,4px);transition:opacity .15s,transform .15s,visibility 0s .15s}
.apw .dd:hover .ddm,.apw .dd:focus-within .ddm{opacity:1;visibility:visible;transform:translate(-50%,0);transition:opacity .15s,transform .15s}
.apw .ddp{min-width:280px;padding:8px;border-radius:12px;background:var(--card);border:1px solid var(--line2);box-shadow:var(--shadow)}
.apw .dnav .ddp a{display:grid;gap:2px;min-height:0;padding:10px 12px;border-radius:8px;white-space:normal;font-size:18px}
.apw .dnav .ddp a:hover,.apw .dnav .ddp a:focus-visible{background:rgba(255,255,255,.07);color:var(--ink)}
.apw .ddp b{font-weight:750}
.apw .ddp span{font-family:var(--f-text);font-size:15px;font-weight:400;color:var(--mute)}
.apw .dnav .ddp .dda{margin-top:4px;padding-top:12px;border-top:1px solid var(--line);border-radius:0 0 8px 8px;font-size:17px;font-weight:750;color:var(--accent-text)}
.apw .ddg{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:4px;width:620px}
.apw .ddh{margin:8px 12px 4px;font-size:15px;font-weight:700;color:var(--mute)}
@media (prefers-reduced-motion:reduce){.apw .ddc,.apw .ddm{transition:none}}
""")
HDR_CSS += DD_CSS

# ---------- page layout: home and town pages ----------
# The deodorizing line (Joe, Nov 18, 2026): "Deodorizing treatment", the old price with a RED slash through it, $0 and a
# FREE tag, wherever prices show. The markup is DEODOR in parts.py. On its own it is drawn for the navy page (the sign
# up form). Inside the price card the colors are the card's.
DZ_CSS = _min(r"""
.apw .vh{position:absolute;width:1px;height:1px;margin:-1px;padding:0;overflow:hidden;clip-path:inset(50%);white-space:nowrap;border:0}
.apw .dz{display:grid;grid-template-columns:minmax(0,1fr) auto;column-gap:14px;align-items:center;margin:0;padding:16px 0 0}
.apw .dz .dz-n{margin:0;font-family:var(--f-head);font-stretch:86%;font-weight:800;font-size:21px;letter-spacing:0;line-height:1.2;color:var(--ink)}
.apw .dz .dz-tag{display:inline-block;margin-left:0;padding:4px 9px 3px;border-radius:6px;background:#FF4A1C;color:#0E1430;font-family:var(--f-head);font-stretch:90%;font-weight:850;font-size:15px;letter-spacing:.05em;line-height:1.15;vertical-align:2px}
.apw .dz .dz-p{display:flex;align-items:baseline;gap:12px;margin:0;white-space:nowrap}
.apw .dz .dz-was{position:relative;font-family:var(--f-head);font-stretch:84%;font-weight:700;font-size:21px;line-height:1;color:var(--mute);text-decoration:none}
.apw .dz .dz-was::after{content:"";position:absolute;left:-6px;right:-6px;top:50%;height:3px;margin-top:-2px;border-radius:2px;background:#F01E2E;transform:rotate(-14deg)}
.apw .dz .dz-now{font-family:var(--f-head);font-stretch:66%;font-weight:900;font-size:50px;letter-spacing:-.01em;line-height:.9;color:var(--ink);text-decoration:none}
.apw .dz .dz-l{grid-column:1/-1;margin:8px 0 0;font-size:16px;line-height:1.45;color:var(--ink2)}
@media (min-width:1024px){
.apw .rc .dz .dz-n{font-size:26px}
.apw .rc .dz .dz-was{font-size:24px}
.apw .rc .dz .dz-now{font-size:60px}
.apw .rc .dz .dz-l{font-size:17px}
}
""")

# The home page as rebuilt on December 15, 2026 (Joe: "It just needs to be super simple: they land on mobile, and all of a
# sudden, it's there... a form probably at the top", "the front page is just super long. If we can try and condense it").
# The first screen is the instant free quote: one cream paper card, like the price card, on the header film. It is the one
# solid thing on the film, because a form has to be easy to read. Under it the page has four pieces: how it works with the
# proof (truck link, before and after, gate photo), Juan, the areas map and the questions, then the last call.
# The markup is QUOTE, PF_TRUCK and PF_BA in parts.py and main.tpl.html. src/runtime/apw.js (drawQuote) shows the price.
HOME2_CSS = _min(r"""
/* the first screen: a small H1, then the quote */
.apw .hero-q{padding-top:16px;padding-bottom:34px}
.apw .hero-q .hero-h1{font-size:clamp(31px,9.3vw,44px);line-height:.95}
.apw .hero-q .h1-b{margin-top:.5em;font-size:16px;line-height:1.25}
.apw .hero-q .hero-cta{margin-top:10px}
.apw .hero-q .hero-p{margin-top:14px;font-size:17px}
.apw .qz{order:1;margin-top:14px;padding:16px 16px 16px;border-radius:16px;background:#F6F4EF;color:#0E1430;box-shadow:0 24px 44px -20px rgba(0,0,0,.7);scroll-margin-top:84px}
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
.apw .qz-tot{margin-top:14px;padding:14px 14px 14px;border-radius:12px;background:#0E1430;color:#F6F4EF}
.apw .qz-yp{margin:0;font-size:16px;font-weight:700;line-height:1.2;color:#AEB5D8}
.apw .qz-price{display:flex;align-items:baseline;gap:8px;margin:5px 0 0}
.apw .qz-price b{font-family:var(--f-head);font-stretch:66%;font-weight:900;font-size:64px;letter-spacing:-.01em;line-height:.86;color:#F6F4EF}
.apw .qz-price span{font-size:18px;line-height:1.1;color:#E3E7F6}
.apw .qz-what{margin:7px 0 0;font-size:16px;line-height:1.4;color:#E3E7F6}
.apw .hero-hv .qz .btn-dot{margin-top:12px;background:#FF4A1C;border-color:#FF4A1C;border-width:2px;color:#0E1430;text-decoration:none}
.apw .hero-hv .qz .btn-dot:not(:disabled):hover{background:#FF6B42;border-color:#FF6B42;color:#0E1430}
.apw .qz .btn-dot:focus-visible{outline-color:#F6F4EF}
/* no hidden fees, no travel fees, no contract, cancel anytime: on the card from the start, two by two */
.apw .qz-yes{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:7px 10px;margin:14px 2px 0;padding:0;list-style:none}
.apw .qz-yes li{display:flex;align-items:center;gap:6px;font-family:var(--f-head);font-stretch:86%;font-weight:750;font-size:16px;line-height:1.2;color:#0E1430;white-space:nowrap}
.apw .qz-yes li::marker{content:none}
.apw .qz-yes svg{flex:0 0 auto;color:#1E7A52}
.apw .qz-fine{margin:10px 0 0;font-size:15px;line-height:1.45;color:#3E4668}
.apw .qz-fine a{display:inline-flex;align-items:center;min-height:44px;color:#0E1430;font-weight:700}
/* a small phone: a little tighter, so Book now is on the screen right after the tap (measured at 360 by 640) */
@media (max-width:399px){
.apw .qz-q{margin-top:12px}
.apw .qz-d{min-height:54px}
.apw .qz-plans{gap:6px}
.apw .qz-p{min-height:46px;column-gap:8px;padding:3px 10px}
.apw .qz-p b{font-stretch:80%}
.apw .qz-p span{font-size:15px}
.apw .qz-tot{margin-top:12px;padding:12px 12px 12px}
.apw .qz-price b{font-size:58px}
}
@media (max-width:359px){
.apw .qz{padding:14px 12px 14px}
.apw .qz-t{font-size:32px}
.apw .qz-p{padding:3px 9px}
.apw .qz-p b{font-size:17px}
.apw .qz-dw{font-size:17px}
.apw .qz-yes{column-gap:6px}
.apw .qz-yes li{gap:4px;font-size:15px;font-stretch:80%}
}
/* how it works, with the proof beside each step: the truck link and the gate photo sit to the right of their words, the before and after pair under its words */
.apw .pf>li{grid-template-columns:34px minmax(0,1fr);column-gap:10px;padding:18px 0 20px}
.apw .pf>li::before{font-size:46px}
.apw .pf h3{font-size:22px;text-wrap:balance}
.apw .pf p{margin-top:6px;font-size:16px}
.apw .pf .pf-t .tl{margin-top:2px;font-size:16px}
.apw .pf>li.pf-side{grid-template-columns:34px minmax(0,1fr) 130px}
.apw .pf>li>.pf-ph{grid-column:3;grid-row:1;align-self:start;margin:2px 0 0}
.apw .pf>li>.pf-ba{grid-column:2;margin:12px 0 0}
.apw .pf-phone{padding:4px;border-radius:20px;background:#FF4A1C}
.apw .pf-phone img{display:block;width:100%;height:auto;border-radius:16px;background:#0A0F24}
.apw .pf-ba2{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;max-width:520px}
.apw .pf-b{position:relative}
.apw .pf-b img{display:block;width:100%;height:auto;aspect-ratio:1/1;object-fit:cover;border-radius:6px;background:#141D3D}
.apw .pf-b span{position:absolute;left:7px;top:7px;padding:5px 9px 4px;border-radius:6px;background:#0A0F24;color:#F6F4EF;font-family:var(--f-head);font-stretch:86%;font-weight:800;font-size:15px;line-height:1.1}
.apw .pf-b:last-child span{background:#FF4A1C;color:#0E1430}
.apw .pf-ba figcaption,.apw .pf-gate figcaption{margin-top:8px;font-size:15px;line-height:1.35;color:var(--mute)}
.apw .pf-gate{padding:4px 6px 0 0}
.apw .pf-pr{padding:6px 6px 0;transform:rotate(2deg)}
.apw .pf-pr img{aspect-ratio:1/1}
.apw .pf-pr .stamp{right:-8px;bottom:30px;padding:2px;border-width:2px;border-radius:7px;font-size:11.5px}
.apw .pf-pr .stamp>span{padding:4px 6px 3px;border-radius:4px}
.apw .pf-pr p.print-c{padding:6px 1px 7px}
.apw .pf-pr .print-c b{font-size:11.5px;white-space:nowrap}
.apw .pf-pr .print-c span{display:none}
.apw .pf-gate figcaption{margin-top:12px}
.apw .pf-c{display:flex;flex-direction:column;gap:6px;margin-top:22px}
.apw .pf-c .btn{text-decoration:none}
.apw .pf-reel{display:none}
.apw #how .how-g{gap:22px}
.apw #how .how-r .tl{margin-top:0}
.apw #how .pf .pf-t .tl{margin-top:2px}
@media (max-width:359px){
.apw .pf>li.pf-side{grid-template-columns:30px minmax(0,1fr) 108px}
.apw .pf>li{grid-template-columns:30px minmax(0,1fr)}
.apw .pf h3{font-size:20px}
}
/* Juan and the map, shorter on a phone */
@media (max-width:759px){
.apw .own-s{grid-template-columns:132px minmax(0,1fr);column-gap:16px;row-gap:0;align-items:start}
.apw .own-s .own-t{display:contents}
.apw .own-s .own-t .h2{grid-column:1 / -1;grid-row:1;margin-bottom:18px;font-size:clamp(34px,9.6vw,42px)}
.apw .own-s .own-ph{grid-column:1;grid-row:2 / span 2;padding:6px 6px 0}
.apw .own-s .own-ph.pho-pr figcaption{padding:7px 1px 8px;font-size:15px;line-height:1.15}
.apw .own-s .own-t p{grid-column:2;grid-row:2;margin:0;font-size:17px;line-height:1.5;color:var(--ink)}
.apw .own-s .own-t .tl{grid-column:2;grid-row:3;margin-top:6px}
}
.apw .wh-s2 .wh-c .tl{margin-top:4px}
@media (min-width:600px) and (max-width:759px){
.apw .qz-yes{grid-template-columns:repeat(4,auto);justify-content:space-between}
}
@media (min-width:600px){
.apw .qz{max-width:560px;padding:22px 22px 22px}
.apw .hero-q .hero-h1{font-size:54px}
.apw .hero-q .h1-b{font-size:20px}
.apw .qz-d{min-height:60px}
.apw .qz-p{min-height:52px;padding:4px 14px}
.apw .qz-tot{padding:16px 16px 16px}
}
@media (min-width:700px){
.apw .pf>li{grid-template-columns:56px minmax(0,1fr);column-gap:14px;padding:22px 0 26px}
.apw .pf>li::before{font-size:68px}
.apw .pf>li.pf-side{grid-template-columns:56px minmax(0,1fr) 204px}
.apw .pf>li>.pf-ph{margin-left:4px}
.apw .pf h3{font-size:26px}
.apw .pf p{font-size:17px}
.apw .pf-pr{padding:10px 10px 0}
.apw .pf-pr .stamp{right:-12px;bottom:44px;padding:3px;border-width:2.5px;font-size:15px}
.apw .pf-pr p.print-c{padding:8px 2px 10px}
.apw .pf-pr .print-c b{font-size:14px}
.apw .pf-c{flex-direction:row;align-items:center;gap:8px 26px;flex-wrap:wrap}
.apw .pf-c .btn{display:inline-flex;width:auto;min-width:280px}
}
/* A tablet held upright (760 to 1023 wide) is its own layout, not a phone page in the middle of the glass: the page uses
   the whole width with 32 px at each side, the quote card sits beside the headline, and Juan and the last call are side by side. */
@media (min-width:760px) and (max-width:1023px){
.apw .in{max-width:none}
.apw .sec,.apw .hero-q,.apw .cta2,.apw .ftr{padding-left:32px;padding-right:32px}
.apw .seals-l{padding-left:32px;padding-right:32px}
.apw .seals-m{padding-left:32px;padding-right:32px}
.apw .seals-m .fmem-top{max-width:none;justify-content:flex-start;gap:22px 56px}
.apw .hero-q{padding-top:30px;padding-bottom:52px}
.apw .hero-q .hero-g{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,380px);grid-template-areas:"t q" "p q" "c q" "s q" "r q" ". q";grid-template-rows:auto auto auto auto auto 1fr;column-gap:32px}
.apw .hero-q .hero-h1{grid-area:t;font-size:clamp(52px,7.4vw,70px);line-height:.93}
.apw .hero-q .h1-b{font-size:19px;line-height:1.2}
.apw .hero-q .hero-p{grid-area:p;margin-top:18px;font-size:18px}
.apw .hero-q .hero-cta{grid-area:c;margin-top:12px}
.apw .hero-q .hero-call{justify-content:flex-start}
.apw .hero-q .hero-sm{grid-area:s;text-align:left}
.apw .hero-q .grv{grid-area:r;justify-content:start}
.apw .hero-q .qz{grid-area:q;align-self:start;max-width:none;margin-top:4px;padding:20px 20px 20px}
.apw .hv-pp{right:32px}
.apw .h2{font-size:clamp(46px,6.4vw,60px)}
.apw #how .how-g{gap:26px}
.apw .pf>li.pf-side{grid-template-columns:56px minmax(0,1fr) 234px}
.apw .pf>li>.pf-ph{margin-left:14px}
.apw .pf-ba2{max-width:560px;gap:12px}
.apw .own-s{grid-template-columns:minmax(0,260px) minmax(0,1fr);column-gap:40px;align-items:center}
.apw .own-s .own-ph{max-width:none}
.apw .own-s .own-t p{max-width:none;font-size:19px}
.apw .wh-s2{grid-template-columns:minmax(0,.9fr) minmax(0,1.1fr);grid-template-areas:"h m" "c m";grid-template-rows:auto 1fr;column-gap:36px;row-gap:0;align-items:start}
.apw .wh-s2 .wh-h{grid-area:h}
.apw .wh-s2 .wh-c{grid-area:c;margin-top:18px}
.apw .wh-s2>.map{grid-area:m;align-self:start;margin:0;border-radius:6px}
.apw .cta2 .cta-g{display:grid;grid-template-columns:minmax(0,.92fr) minmax(0,1fr);column-gap:40px;align-items:center}
.apw .cta2 .cta-ph{margin:0}
.apw .cta2 .cta-h{font-size:clamp(50px,7.2vw,68px)}
.apw .sky{margin-left:-32px;margin-right:-32px}
}
@media (min-width:1024px){
.apw .hero-q{padding-top:clamp(40px,6vh,80px);padding-bottom:clamp(56px,9vh,104px)}
.apw .hero-q .hero-g{grid-template-columns:minmax(0,1fr) minmax(0,480px);grid-template-areas:"t q" "p q" "c q" "s q" "r q" ". q";grid-template-rows:auto auto auto auto auto 1fr;column-gap:64px;align-content:start}
.apw .hero-q .hero-h1{font-size:clamp(64px,6.3vw,96px);line-height:.92}
.apw .hero-q .h1-b{font-size:.3em;line-height:1.15}
.apw .hero-q .qz{grid-area:q;align-self:start;max-width:none;margin-top:6px;padding:24px 24px 22px}
.apw .hero-q .hero-p{margin-top:26px;font-size:20px}
.apw .hero-q .hero-cta{margin-top:18px}
.apw .qz-t{font-size:46px}
.apw .qz-s{font-size:16px;white-space:nowrap}
.apw .qz-q{font-size:21px}
.apw .qz-d{min-height:60px;font-size:30px}
.apw .qz-plans{gap:6px}
.apw .qz-p{min-height:48px}
.apw .qz-p b{font-size:19px}
.apw .qz-p span{font-size:17px}
.apw .qz-tot{display:grid;grid-template-columns:minmax(0,1fr) auto;column-gap:18px;align-items:end;padding:16px 18px 18px}
.apw .hero-hv .qz .qz-go{min-width:176px;margin-top:0;padding:0 22px}
.apw .qz-yes{grid-template-columns:repeat(4,auto);justify-content:space-between;column-gap:4px;margin-left:0;margin-right:0}
.apw .qz-yes li{gap:4px;font-size:15px;font-stretch:77%}
.apw .qz-yes svg{width:15px;height:15px}
.apw .pf-reel{display:block}
.apw #how .how-g{gap:0 72px}
}
/* the four trust seals and "See our coverage" touched each other between 1024 and 1239 wide */
@media (min-width:1024px) and (max-width:1239px){
.apw .seals-l{gap:14px;padding-left:20px;padding-right:20px}
.apw .seals-l li{gap:8px}
.apw .seal-i{flex-basis:40px;width:40px;height:40px}
.apw .seals-l b{font-size:17px}
.apw .seals-go .tl{font-size:15px}
}
@media (prefers-reduced-motion:no-preference){
.apw .qz-res{animation:qz-in .22s ease-out}
}
@keyframes qz-in{from{opacity:0;transform:translateY(-6px)}to{opacity:1;transform:none}}
""")

PAGE_CSS = HDR_CSS + _min(r"""
.apw .pg{position:relative;background:var(--bg);overflow-x:clip}
.apw .in{width:100%;max-width:600px;margin-left:auto;margin-right:auto}
.apw .sec{padding:56px 20px 0;background:var(--bg);color:var(--ink)}
.apw .shd{max-width:760px}
.apw .mlink{display:flex;align-items:center;min-height:60px;font-family:var(--f-head);font-stretch:84%;font-size:26px;font-weight:800;color:var(--ink);text-decoration:none;border-bottom:1px solid var(--line)}
.apw .mdlg{position:fixed;inset:0;z-index:40;display:flex;justify-content:flex-end;background:rgba(7,11,27,.7)}
.apw .mpan{width:100%;max-width:440px;height:100%;overflow-y:auto;display:flex;flex-direction:column;padding:0 16px 24px;background:var(--bg);color:var(--ink)}
.apw .mtop{display:flex;align-items:center;gap:10px;height:68px}
.apw .mnav{display:flex;flex-direction:column;margin-top:6px}
.apw .mbk{margin-top:24px}
.apw .mlog{margin-top:10px;gap:8px}
.apw .mct{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;margin-top:10px}
.apw .mnum{margin:18px 0 0;text-align:center;font-family:var(--f-head);font-stretch:88%;font-weight:750;font-size:22px;color:var(--ink)}

/* hero */
.apw .hero{position:relative;overflow:hidden;padding:26px 20px 0;background:var(--bg);color:var(--ink)}
.apw .hero-g{display:flex;flex-direction:column}
.apw .hero-h1{font-size:clamp(46px,15.8vw,74px);color:var(--ink)}
.apw .h1-a,.apw .h1-b{display:block}
.apw .h1-b{margin-top:.44em;font-stretch:86%;font-weight:750;font-size:.36em;letter-spacing:0;line-height:1.1;color:var(--ink2);text-wrap:balance}
.apw .hero-pr{order:1;margin:16px 0 0;font-size:18px;line-height:1.3;color:var(--ink)}
.apw .hero-pr b{font-family:var(--f-head);font-stretch:66%;font-weight:900;font-size:36px;letter-spacing:-.01em;line-height:.9;color:var(--ink)}
.apw .hero-pr span{display:block;margin-top:3px;font-size:15px;line-height:1.4;color:var(--ink2)}
.apw .hero-cta{order:2;display:flex;flex-direction:column;gap:4px;margin-top:20px}
.apw .hero-call{display:flex;flex-wrap:wrap;align-items:center;justify-content:center;gap:0 .34em;min-height:48px;margin:0;font-size:17px;color:var(--ink2)}
.apw .hero-call a{display:inline-flex;align-items:center;min-height:44px;color:var(--ink);font-weight:700;text-decoration:underline;text-decoration-thickness:2px;text-underline-offset:5px;text-decoration-color:var(--accent)}
.apw .hero-call b{font-family:var(--f-head);font-stretch:90%;font-weight:750;font-size:1.2em;letter-spacing:.01em;color:var(--ink);white-space:nowrap}
.apw .hero-sm{order:3;margin:0;text-align:center;font-size:15px;line-height:1.4;color:var(--mute)}
.apw .hero .grv{order:4}
.apw .hero-p{order:5;margin:24px 0 0;font-size:18px;line-height:1.55;color:var(--ink2)}
.apw .hero-v{order:6;position:relative;display:flex;flex-direction:column;align-items:center;margin:40px 0 0;padding:0 16px 30px}
.apw .sun{position:absolute;left:50%;top:34%;width:min(132%,560px);aspect-ratio:1/1;border-radius:50%;background:var(--accent);transform:translateX(-50%)}
.apw .hero-ph{position:relative;z-index:1;align-self:flex-end;width:min(82%,380px)}
.apw .hero-ph img{display:block;width:100%;height:auto;border-radius:6px;background:#141D3D}
.apw .print-a{position:absolute;z-index:2;left:0;bottom:104px;width:min(46%,200px);padding:6px 6px 0;transform:rotate(-5deg)}
.apw .print-a img{aspect-ratio:1/1}
.apw .print-a .stamp{right:-10px;bottom:32px;padding:2px;border-width:2px;border-radius:7px;font-size:12px}
.apw .print-a .stamp>span{padding:4px 6px 3px;border-radius:4px}
.apw .print-a p.print-c{padding:6px 1px 7px}
.apw .print-a .print-c b{font-size:11.5px;white-space:nowrap}
.apw .print-a .print-c span{display:none}
.apw .hero-v figcaption{position:relative;z-index:1;margin-top:20px;font-size:16px;font-weight:700;line-height:1.3;color:#0E1430;text-align:center}

/* bonded, insured, background checked, family owned */
.apw .seals{position:relative;z-index:1;background:#070B1B;color:#F6F4EF}
.apw .seals-l{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:16px 12px;max-width:600px;margin:0 auto;padding:20px 20px 14px;list-style:none}
.apw .seals-l li{display:flex;align-items:center;gap:10px;min-width:0}
.apw .seal-i{flex:0 0 42px;width:42px;height:42px;display:block}
.apw .seals-l b{display:block;font-family:var(--f-head);font-stretch:86%;font-weight:800;font-size:18px;line-height:1.05;color:#F6F4EF}
.apw .seals-l small{display:block;margin-top:3px;font-size:15px;line-height:1.25;color:#AEB5D8}
.apw .seals-l .seals-go{grid-column:1 / -1}
.apw .seals-go .tl{font-size:16px;white-space:nowrap}
/* The member marks again, right under the trust strip on the home page (Joe, Nov 18, 2026: "having those logos at the top... shows more proof instantly? Let's see how it looks"). */
.apw .seals-m{padding:0 20px 22px}
.apw .seals-m:empty{display:none}
.apw .seals-m .fmem-top{max-width:560px;margin:0 auto;padding:18px 0 0;justify-content:space-between}

/* the promise: one orange field, like a sign */
.apw .promise{padding:46px 20px 46px;background:var(--accent);color:#0E1430}
.apw .promise-h{margin:0;font-family:var(--f-head);font-stretch:66%;font-weight:900;font-size:clamp(54px,16vw,84px);letter-spacing:-.01em;line-height:.9;text-wrap:wrap}
.apw .promise-t{margin-top:22px}
.apw .promise-t p{max-width:33em;margin:0 0 12px;font-size:18px;font-weight:500;line-height:1.5}
.apw .promise .tl{color:#0E1430;text-decoration-color:#0E1430}
.apw .promise a:focus-visible{outline-color:#0E1430}
.apw .promise-ph{max-width:340px;margin:26px 0 0;padding-right:14px}
.apw .promise-pr{transform:rotate(2deg)}
.apw .promise-pr img{aspect-ratio:1/1}
.apw .promise-pr .stamp{right:-14px;bottom:62px}
.apw .promise-ph figcaption{margin-top:18px;color:#0E1430;font-weight:700;font-size:16px}

/* prices */
.apw .pr-deal{margin-top:28px}
.apw .pr-deal .bfd{margin:0}
.apw .pr-deal:empty{display:none}
.apw .pr-g{display:grid;grid-template-columns:minmax(0,1fr);gap:34px;margin-top:30px}
.apw .dogs{display:flex;align-items:center;gap:10px}
.apw .dogs-m{flex:1;min-width:0;text-align:center}
.apw .dogs-n{margin:6px 0 0;font-family:var(--f-head);font-stretch:86%;font-weight:800;font-size:22px;line-height:1;color:var(--ink)}
.apw .dogs-p{margin:14px 0 0;text-align:center;font-size:16px;line-height:1.45;color:var(--mute)}
.apw .plans{display:grid;gap:10px;margin-top:22px}
.apw .plan{display:grid;grid-template-columns:26px minmax(0,1fr) auto;grid-template-areas:"r n p" "r s p";align-items:center;column-gap:14px;row-gap:3px;width:100%;min-height:86px;padding:14px 18px;border:2px solid var(--line2);border-radius:14px;background:transparent;color:var(--ink);font:inherit;text-align:left;cursor:pointer}
.apw .plan:hover{border-color:var(--ink)}
.apw .plan-r{grid-area:r;width:26px;height:26px;border-radius:50%;border:2px solid var(--field)}
.apw .plan[aria-checked="true"]{border-color:var(--accent);background:rgba(255,74,28,.1)}
.apw .plan[aria-checked="true"] .plan-r{border-color:var(--accent);background:var(--accent);box-shadow:inset 0 0 0 5px #0A0F24}
.apw .plan-n{grid-area:n;align-self:end;font-family:var(--f-head);font-stretch:86%;font-weight:800;font-size:22px;line-height:1.1}
.apw .plan-s{grid-area:s;align-self:start;font-size:15px;line-height:1.3;color:var(--mute)}
.apw .plan-p{grid-area:p;display:flex;flex-direction:column;align-items:flex-end;font-family:var(--f-head);font-stretch:68%;font-weight:850;font-size:42px;line-height:1}
.apw .plan-p small{margin-top:3px;font-family:var(--f-text);font-stretch:104%;font-weight:400;font-size:14px;line-height:1.2;color:var(--mute)}
/* The price card (Joe, Nov 18, 2026: "There's something off there... give it a luxury feel... less is more").
   One printed card on the navy page, like the sale coupon and the gate prints: cream paper, ink type, thin rules.
   Top to bottom: how many dogs, three prices, the free deodorizing line, one Book now button. Nothing else.
   The markup is PRICE_CARD in parts.py. src/runtime/apw.js (priceCard) moves the numbers when a dog is added. */
.apw .prw{display:grid;grid-template-columns:minmax(0,1fr)}
.apw .prw-c{margin-top:26px}
.apw .rc{padding:22px 20px 22px;border-radius:12px;background:#F6F4EF;color:#0E1430}
.apw .rc .rc-q{margin:0;font-family:var(--f-head);font-stretch:86%;font-weight:800;font-size:23px;line-height:1.15;color:#0E1430}
.apw .rc .rc-step{display:flex;align-items:center;gap:10px;margin-top:14px}
.apw .rc .rc-b{width:54px;height:54px;flex:0 0 54px;display:grid;place-items:center;padding:0;border-radius:12px;border:2px solid rgba(14,20,48,.5);background:transparent;color:#0E1430;cursor:pointer}
.apw .rc .rc-b svg{width:24px;height:24px}
.apw .rc .rc-b:hover{border-color:#0E1430}
.apw .rc .rc-b:focus-visible{outline:3px solid #0E1430;outline-offset:2px}
.apw .rc .rc-b[aria-disabled="true"]{opacity:.32;cursor:default}
.apw .rc .rc-m{flex:1;min-width:0;text-align:center}
.apw .rc .rc-dogs{display:flex;flex-wrap:wrap;justify-content:center;gap:1px;min-height:40px}
.apw .rc .rc-dogs .dogf{width:40px;height:40px}
.apw .rc .rc-n{margin:4px 0 0;font-family:var(--f-head);font-stretch:86%;font-weight:800;font-size:23px;line-height:1;color:#0E1430}
.apw .rc .rc-rows{list-style:none;margin:20px 0 0;padding:0;border-top:2px solid #0E1430}
.apw .rc .rc-r::marker{content:none}
.apw .rc .rc-r{display:grid;font-size:inherit;line-height:inherit;grid-template-columns:minmax(0,1fr) auto;grid-template-areas:"n p" "b b";column-gap:14px;align-items:end;margin:0;padding:11px 0 16px;border-bottom:1px solid rgba(14,20,48,.18)}
.apw .rc .rc-l{display:contents}
.apw .rc .rc-name{grid-area:n;margin:0;font-family:var(--f-head);font-stretch:86%;font-weight:800;font-size:22px;letter-spacing:0;line-height:1.12;color:#0E1430}
.apw .rc .rc-bill{grid-area:b;margin:8px 0 0;font-size:16px;line-height:1.35;color:#3E4668}
.apw .rc .rc-p{grid-area:p;display:flex;flex-direction:column;align-items:flex-end;gap:2px;margin:0;font-size:15px;line-height:1.1;color:#3E4668;white-space:nowrap}
.apw .rc .rc-p>span{display:flex;align-items:baseline;gap:5px}
.apw .rc .rc-p small{font-size:15px}
.apw .rc .rc-p b{font-family:var(--f-head);font-stretch:66%;font-weight:900;font-size:50px;letter-spacing:-.01em;line-height:.9;color:#0E1430}
.apw .rc .dz{padding:16px 0 2px;align-items:end}
.apw .rc .dz .dz-n,.apw .rc .dz .dz-now{color:#0E1430}
.apw .rc .dz .dz-n{font-size:22px}
.apw .rc .dz .dz-was,.apw .rc .dz .dz-l{color:#3E4668}
.apw .rc .rc-go{margin-top:18px;text-decoration:none}
.apw .rc .btn-dot:focus-visible{outline-color:#0E1430}
.apw .rc .rc-fine{margin:12px 0 0;font-size:15px;line-height:1.5;color:#3E4668;text-align:center}
.apw .rc .rc-fine strong{color:#0E1430}
.apw .doc .rc{max-width:600px;margin-top:22px}
.apw .pr-x{margin-top:22px}
.apw .pr-once{margin:0;font-size:17px;line-height:1.55;color:var(--ink2)}
.apw .pr-once strong{color:var(--ink)}
.apw .pr-xl{display:flex;flex-wrap:wrap;gap:2px 26px;margin-top:8px}
.apw .prw .pr-deal{margin-top:22px}
@media (max-width:359px){
.apw .rc{padding:20px 16px}
.apw .rc .rc-p b{font-size:44px}
.apw .rc .rc-name{font-size:20px}
.apw .rc .rc-dogs .dogf{width:34px;height:34px}
}
@media (min-width:700px){
.apw .rc .rc-r{grid-template-areas:"n p" "b p";align-items:center}
.apw .rc .rc-bill{margin-top:5px}
}
@media (min-width:700px) and (max-width:1023px){
.apw .rc{padding:28px 30px 28px}
}
@media (min-width:1024px){
.apw .prw{grid-template-columns:minmax(0,1fr) minmax(0,540px);grid-template-areas:"h c" "x c" ". c";column-gap:88px;align-items:start}
.apw .prw-h{grid-area:h}
.apw .prw-c{grid-area:c;margin-top:8px}
.apw .prw .pr-x{grid-area:x;margin-top:30px}
.apw .rc{padding:32px 34px 30px}
.apw .rc .rc-q{font-size:26px}
.apw .rc .rc-n{font-size:26px}
.apw .rc .rc-dogs .dogf{width:46px;height:46px}
.apw .rc .rc-r{padding:19px 0 20px}
.apw .rc .rc-name{font-size:26px}
.apw .rc .rc-bill{font-size:17px}
.apw .rc .rc-p b{font-size:60px}
.apw .rc .rc-go{min-height:64px;margin-top:22px;font-size:22px}
.apw .pr-once{font-size:19px}
}
.apw .pr-line{margin:0;font-size:17px;font-weight:700;color:var(--ink2)}
.apw .pr-total{display:flex;align-items:baseline;gap:10px;margin:8px 0 0;font-size:21px;color:var(--ink2)}
.apw .pr-total b{font-family:var(--f-head);font-stretch:66%;font-weight:900;font-size:108px;letter-spacing:-.01em;line-height:.8;color:var(--ink)}
.apw .pr-ab{align-self:flex-start;margin-top:2px;font-size:17px;font-weight:700;color:var(--ink2)}
.apw .pr-per{margin:14px 0 0;font-size:17px;line-height:1.5;color:var(--ink2)}
.apw .pr-in{margin:20px 0 0;padding:14px 0 0;border-top:1px solid var(--line);font-size:16px;line-height:1.55;color:var(--ink2)}
.apw .pr-in strong{color:var(--ink)}
.apw .pr-sum>.btn{margin-top:22px}
.apw .pr-note{margin:16px 0 0;font-size:15px;line-height:1.55;color:var(--mute)}
.apw .pr-note strong{color:var(--ink)}
.apw .pr-note a{font-weight:700}
.apw .pr-all{margin-top:18px;border-top:1px solid var(--line);border-bottom:1px solid var(--line)}
.apw .pr-all>summary{display:flex;align-items:center;justify-content:space-between;min-height:58px;font-size:17px;font-weight:700;color:var(--ink)}
.apw .pr-all>summary svg{color:var(--accent)}
.apw .ptab{width:100%;border-collapse:collapse;font-size:16px;color:var(--ink)}
.apw .ptab th,.apw .ptab td{padding:12px 0;border-bottom:1px solid var(--line);text-align:right;font-variant-numeric:tabular-nums}
.apw .ptab thead th{padding-top:4px;font-size:14px;font-weight:700;color:var(--mute)}
.apw .ptab th:first-child{text-align:left}
.apw .ptab tbody th{font-weight:700}
.apw .ptab td b{display:block;font-family:var(--f-head);font-stretch:84%;font-weight:800;font-size:19px;line-height:1.15;white-space:nowrap}
.apw .ptab td small{display:block;margin-top:3px;font-size:14px;line-height:1.2;color:var(--mute);white-space:nowrap}
.apw .ptab-w{margin:12px 0 0;font-size:14px;line-height:1.5;color:var(--mute)}
.apw .ptab td{padding-left:12px}
@media (max-width:379px){.apw .ptab td b{font-size:16px}.apw .ptab td small{font-size:12.5px}.apw .ptab tbody th{font-size:15px}}
.apw .ptab-x{margin:20px 0 0;font-size:14px;font-weight:700;color:var(--mute)}
.apw .ptab-r{display:flex;justify-content:space-between;gap:12px;padding:11px 0;border-bottom:1px solid var(--line);font-size:16px}
.apw .ptab-r b{font-family:var(--f-head);font-stretch:84%;font-weight:800;font-size:18px;color:var(--ink);white-space:nowrap}
.apw .ptab-n{margin:12px 0 18px;font-size:15px;line-height:1.5;color:var(--mute)}

/* how it works */
.apw .how-g{display:grid;grid-template-columns:minmax(0,1fr);gap:34px}
.apw .how-v{margin-top:28px}
.apw .how-cap{margin:16px 0 0;font-size:15px;line-height:1.45;color:var(--mute)}
.apw .how-ph{margin-top:26px}
.apw .step-ph{max-width:460px;margin:16px 0 4px}
/* three photos in a row. On a phone they slide sideways inside their own strip */
.apw .band{padding:64px 0 0}
.apw .band-l{display:grid;grid-auto-flow:column;grid-auto-columns:74%;gap:12px;margin:0;padding:0 20px 6px;list-style:none;overflow-x:auto;scroll-snap-type:x mandatory;scrollbar-width:none}
.apw .band-l::-webkit-scrollbar{display:none}
.apw .band-l li{scroll-snap-align:center}
.apw .band .pho figcaption{margin-top:12px;font-size:16px;color:var(--ink2)}
.apw .band .pho b{display:block;font-family:var(--f-head);font-stretch:86%;font-weight:800;font-size:21px;line-height:1.15;color:var(--ink)}
.apw .band .pho span{display:block;margin-top:3px}
.apw .steps{list-style:none;margin:0;padding:0;counter-reset:s}
.apw .steps>li{display:grid;grid-template-columns:50px minmax(0,1fr);column-gap:14px;padding:22px 0 24px;border-top:1px solid var(--line);counter-increment:s}
.apw .steps>li:last-child{border-bottom:1px solid var(--line)}
.apw .steps>li::before{content:counter(s);font-family:var(--f-head);font-stretch:66%;font-weight:900;font-size:62px;line-height:.8;color:var(--accent)}
.apw .steps h3{margin:0;font-family:var(--f-head);font-stretch:86%;font-weight:800;font-size:24px;line-height:1.1;color:var(--ink)}
.apw .steps p{margin:8px 0 0;font-size:17px;line-height:1.5;color:var(--ink2)}
.apw .steps .bub-c{margin-top:6px;font-size:15px;color:var(--mute)}
.apw .how-r .tl{margin-top:14px}
.apw .pr-sum>.tl{margin-top:10px}
.apw .print-b{width:min(100%,420px);margin:18px 0 6px 4px;transform:rotate(-1.4deg)}
.apw .print-b img{aspect-ratio:16/10}
.apw .print-b .stamp{right:-10px;bottom:56px;font-size:18px}

/* what you get with every visit */
.apw .ck-g{display:grid;grid-template-columns:minmax(0,1fr);gap:28px}
.apw .ck{display:grid;margin:0;padding:0;list-style:none;border-top:1px solid var(--line)}
.apw .ck li{display:grid;grid-template-columns:28px minmax(0,1fr);column-gap:14px;align-items:start;padding:16px 0 17px;border-bottom:1px solid var(--line)}
.apw .ck svg{display:block;width:28px;height:28px;color:var(--accent)}
.apw .ck b{display:block;font-family:var(--f-head);font-stretch:86%;font-weight:800;font-size:21px;line-height:1.15;color:var(--ink)}
.apw .ck span{display:block;margin-top:4px;font-size:16px;line-height:1.45;color:var(--ink2)}

/* the owner */
.apw .own{display:grid;grid-template-columns:minmax(0,1fr);gap:22px}
.apw .own-t p{margin:0 0 14px;max-width:34em;font-size:18px;line-height:1.55;color:var(--ink2)}
.apw .own-t p:first-child{color:var(--ink)}
.apw .own-t .tl{margin-top:2px}
.apw .own-ph{max-width:420px}
.apw .own-ph.pho-pr img{aspect-ratio:1/1;object-position:50% 0%}
.apw .own-t .h2{margin-bottom:20px}

/* areas we serve */
.apw .wh{display:grid;grid-template-columns:minmax(0,1fr);gap:26px}
.apw .wh-c .tl{margin-top:18px}
.apw .wh-t{margin:6px 0 0;font-size:16px;line-height:1.9;color:var(--ink2)}
.apw .wh-t a{color:var(--ink);font-weight:700;text-decoration:underline;text-decoration-thickness:2px;text-underline-offset:4px;text-decoration-color:var(--accent)}

/* questions */
.apw .qs-h .lead{max-width:30em}
.apw .qs-l{margin-top:26px}
.apw .qs-c{display:flex;flex-wrap:wrap;align-items:center;gap:8px 26px;margin-top:24px}
.apw .qs-c .btn{display:inline-flex}

/* last call, with the desert at the bottom */
.apw .cta{position:relative;overflow:hidden;padding:92px 20px 0;background:var(--bg);color:var(--ink);text-align:center}
.apw .cta-h{font-size:clamp(56px,17.4vw,84px);color:var(--ink)}
.apw .cta .btn{max-width:420px;margin:28px auto 0}
.apw .cta .hero-call{margin-top:8px}
.apw .cta-s{margin:2px 0 0;font-size:15px;line-height:1.5;color:var(--mute)}
.apw .sky{margin:44px -20px 0}
.apw .sky svg{display:block;width:100%;height:clamp(130px,19vw,240px)}
.apw .cta-ph{max-width:1200px;margin:0 auto 48px}
.apw .cta-ph img{aspect-ratio:16/10;object-position:30% 42%}
/* The last call on the home page (Joe, Nov 18, 2026: "The random picture showing Juan at the gate... I like it. There's
   just something missing there."). The photo now has a job and words of its own, and the offer sits right by it: what
   it costs, one button, the phone number. One piece, not a picture and then a poster. */
.apw .cta2{padding-top:56px;text-align:left}
.apw .cta2 .cta-ph{max-width:none;margin:0 0 28px}
.apw .cta2 .cta-ph img{aspect-ratio:4/3;object-position:32% 40%;border-radius:12px}
.apw .cta2 .cta-ph.pho-pr img{border-radius:0}
.apw .cta2 .cta-ph figcaption{margin-top:12px;font-size:17px;font-weight:700;line-height:1.4;color:var(--ink)}
.apw .cta2 .cta-ph.pho-pr figcaption{margin:0;font-size:18px;line-height:1.15;color:#0E1430}
.apw .cta2 .cta-h{font-size:clamp(50px,15vw,68px)}
.apw .cta-pr{margin:14px 0 0;font-size:19px;line-height:1.4;color:var(--ink2)}
.apw .cta-pr b{font-family:var(--f-head);font-stretch:66%;font-weight:900;font-size:46px;letter-spacing:-.01em;line-height:.9;color:var(--ink)}
.apw .cta-pr span{display:block}
.apw .cta2 .btn{max-width:none;margin:22px 0 0}
.apw .cta2 .hero-call{justify-content:flex-start}
.apw .cta2 .cta-s{margin-top:4px}
.skm1{fill:#2B3468}.skm2{fill:#1E2650}.skg{fill:#2A2F4A}

/* town pages */
.apw .crumb{display:flex;flex-wrap:wrap;gap:0 8px;margin:0 0 6px;font-size:15px;line-height:1.4;color:var(--mute)}
.apw .crumb{align-items:center}
.apw .crumb a{display:inline-flex;align-items:center;min-height:44px;color:var(--ink2);font-weight:700;text-decoration:none}
.apw .crumb a:hover{text-decoration:underline}
.apw .h1-city{font-size:clamp(44px,14.4vw,64px)}
.apw .hero-m{order:6;margin:34px -20px 0}
.apw .hero-m .map{margin:0}
.apw .hero-m .mkey{margin:14px 20px 0}
.apw .hero-town{padding-bottom:34px}
.apw .cp{margin:14px 0 0;font-size:17px;line-height:1.6;color:var(--ink2)}
.apw .cp strong{color:var(--ink)}
.apw .cov .fold-s{margin-top:22px}
.apw .cpr{display:grid;grid-template-columns:minmax(0,1fr);gap:26px}
.apw .cpr-t{margin-top:0}
.apw .cpr-c .btn{margin-top:22px}
.apw .cfact{display:flex;gap:12px;align-items:flex-start;padding:14px 0;border-top:1px solid var(--line)}
.apw .cfact:last-child{border-bottom:1px solid var(--line)}
.apw .cfact>span{display:flex;flex:0 0 auto;margin-top:2px;color:var(--accent)}
.apw .cfact b{display:block;font-size:17px;color:var(--ink)}
.apw .cfact div span{display:block;margin-top:3px;font-size:16px;line-height:1.55;color:var(--ink2)}
.apw .folds{margin-top:26px;border-top:1px solid var(--line)}
.apw .fold{border-bottom:1px solid var(--line)}
.apw .fold>summary{display:flex;align-items:center;justify-content:space-between;gap:16px;min-height:66px;padding:10px 0}
.apw .fold>summary::after{content:"";flex:0 0 10px;width:10px;height:10px;margin-right:6px;border-right:2.5px solid var(--accent);border-bottom:2.5px solid var(--accent);transform:rotate(45deg);transition:transform .2s}
.apw .fold[open]>summary::after{transform:rotate(-135deg)}
.apw .fold-h{margin:0;font-family:var(--f-head);font-stretch:88%;font-weight:750;font-size:21px;line-height:1.2;color:var(--ink)}
.apw .foldb{max-width:820px;padding:4px 0 26px}
.apw .foldb .hcards,.apw .foldb.lfb,.apw .foldb .zipgs,.apw .foldb .inc-l{margin-top:0}
.apw .foldb .hcards{grid-template-columns:minmax(0,1fr)}
.apw .foldb>.cp:first-child{margin-top:0}
.apw .fold-s{border-top:1px solid var(--line)}
.apw .fold-s>summary{min-height:56px;font-size:17px;font-weight:700;color:var(--ink)}
.apw .nb-l{display:grid;gap:10px;margin-top:24px}
.apw .nb-l .btn{justify-content:space-between;padding:0 20px}
.apw .nb-l .btn span{color:var(--accent)}
.apw .nb-n{margin:16px 0 0;font-size:15px;line-height:1.5;color:var(--mute)}

/* footer */
.apw .ftr{padding:56px 20px 44px;background:#070B1B;color:#FFFFFF}
.apw .flogo{display:block;width:240px;max-width:100%;height:auto}
.apw .fg3{display:grid;grid-template-columns:minmax(0,1fr);gap:38px}
.apw .fnav{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:16px}
.apw .fnav>div{display:flex;flex-direction:column}
.apw .fhd{margin:0 0 10px;font-family:var(--f-head);font-stretch:86%;font-weight:800;font-size:21px;line-height:1.1;color:#FFFFFF}
.apw .flink{display:flex;align-items:center;min-height:44px;color:#D5DAF0;font-size:16px;text-decoration:none}
.apw .flink:hover{color:#FFFFFF;text-decoration:underline}
.apw .fcon{display:grid;gap:2px;margin:22px 0 0;padding:0;list-style:none}
.apw .fcon a,.apw .fcon .fcon-t{display:flex;align-items:center;gap:12px;min-height:44px;color:#F6F4EF;font-size:17px;font-weight:700;text-decoration:none}
.apw .fcon svg{flex:0 0 22px;color:#FF4A1C;stroke:currentColor}
.apw .fcon a:hover span{text-decoration:underline}
.apw .fpay{margin:0;font-size:16px;line-height:1.6;color:#D5DAF0}
.apw .fpay a{color:#F6F4EF;font-weight:700;text-decoration:underline;text-decoration-thickness:2px;text-underline-offset:4px;text-decoration-color:#FF4A1C}
.apw .fhd-2{margin-top:26px}
.apw .fmarks{display:grid;grid-template-columns:repeat(3,64px);gap:8px;margin:16px 0 0;padding:0;list-style:none}
.apw .fmarks li{display:grid;place-items:center;width:64px;height:42px;border-radius:6px;background:#FFFFFF}
.apw .fmarks img{display:block;width:auto;max-width:52px;object-fit:contain}
.apw .fsoc{display:flex;flex-wrap:wrap;gap:12px;margin-top:22px}
.apw .fsoc a{display:grid;place-items:center;width:48px;height:48px;border-radius:12px;overflow:hidden;-webkit-tap-highlight-color:transparent}
.apw .fsoc img{display:block;width:26px;height:26px}
.apw .fsoc .fsoc-f img{width:48px;height:48px}
.apw .fsoc a:hover{filter:brightness(1.12)}
.apw .fsoc a:focus-visible{outline:3px solid #F6F4EF;outline-offset:3px}
.apw .fseals{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:22px 12px;margin-top:42px;padding-top:30px;border-top:1px solid rgba(255,255,255,.14)}
.apw .fseal{display:flex;align-items:center;gap:10px;margin:0;min-width:0}
.apw .fseal b{display:block;font-family:var(--f-head);font-stretch:86%;font-weight:800;font-size:19px;line-height:1.05;color:#FFFFFF}
.apw .fseal small{display:block;margin-top:3px;font-size:15px;line-height:1.25;color:#AEB5D8}
.apw .fproof{display:flex;align-items:center;margin:0}
.apw .fproof a{display:inline-flex;align-items:center;min-height:44px;color:#F6F4EF;font-size:16px;font-weight:700;text-decoration:underline;text-decoration-thickness:2px;text-underline-offset:5px;text-decoration-color:#FF4A1C}
.apw .ffam{grid-column:1 / -1;display:flex;align-items:center;gap:12px;margin:8px 0 0;font-family:var(--f-head);font-stretch:74%;font-weight:850;font-size:34px;line-height:1;color:#FFFFFF}
.apw .ffam svg{flex:0 0 auto;width:38px;height:38px}
/* The groups we belong to: trust marks at the bottom of the footer. No heading and no box (Joe, Nov 18, 2026: "It looks
   weird in boxes... maybe transparent with the website"). Each file is the group's logo in one color, white on see through. */
.apw .fmem{--k:1;container-type:inline-size;display:flex;flex-wrap:wrap;align-items:center;gap:22px min(24px,6cqw);margin:34px 0 0;padding:30px 0 0;border-top:1px solid rgba(255,255,255,.14);list-style:none}
.apw .fmem li{flex:0 0 auto;display:flex;align-items:center;margin:0;padding:0}
.apw .fmem a{display:flex;align-items:center;min-height:48px}
.apw .fmem a:focus-visible{outline:3px solid #F6F4EF;outline-offset:8px;border-radius:2px}
/* --h is the height on a phone, a plain number. On a narrow phone the three shrink together, so they stay on one row.
   Big and at full strength (Joe, Nov 19, 2026: "make all 3 logos BIG and visible"): on a phone the three fill the row
   from edge to edge. The heights in site.config.json times each logo's shape must add up to 316 or less (360 less the
   two gaps), or the third one drops to a second row. */
.apw .fmem img{display:block;width:auto;height:min(calc(var(--h,64)*var(--k)*1px),calc(var(--h,64)/360*100cqw));max-width:none}
.apw .flegal{display:flex;flex-wrap:wrap;gap:0 20px;margin-top:26px}
.apw .fcopy{margin:14px 0 0;font-size:15px;line-height:1.6;color:#AEB5D8}

@media (max-height:600px) and (max-width:1023px){.apw .hero-h1{font-size:44px}.apw .hero{padding-top:16px}}
@media (min-width:760px){
.apw .band-l{grid-auto-flow:row;grid-template-columns:repeat(3,minmax(0,1fr));gap:20px;max-width:1280px;margin:0 auto;padding:0 20px;overflow:visible}
.apw .ck{grid-template-columns:repeat(2,minmax(0,1fr));column-gap:56px}
.apw .seals-l{grid-template-columns:repeat(4,minmax(0,1fr));max-width:none}
.apw .fseals{grid-template-columns:repeat(4,auto);justify-content:start;gap:22px 40px}
}
@media (min-width:1024px){
.apw .in{max-width:1200px}
.apw .sec{padding:132px 40px 0}
.apw .h2{font-size:clamp(60px,5.6vw,80px)}
.apw .lead{font-size:20px}
.apw .hero{padding:64px 40px 0}
.apw .hero-g{display:grid;grid-template-columns:minmax(0,1.1fr) minmax(0,.9fr);grid-template-areas:"t v" "p v" "c v" "s v" "r v" ". v";grid-template-rows:auto auto auto auto auto 1fr;column-gap:56px}
.apw .hero-h1{grid-area:t;font-size:clamp(84px,8.1vw,118px)}
.apw .hero-p{grid-area:p;max-width:29em;margin-top:30px;font-size:21px}
.apw .hero-cta{grid-area:c;flex-direction:row;align-items:center;gap:24px;margin-top:34px}
.apw .hero-cta .btn{min-height:66px;padding:0 32px;font-size:23px}
.apw .hero-call{justify-content:flex-start;font-size:18px}
.apw .hero-sm{grid-area:s;margin-top:14px;text-align:left}
.apw .hero .grv{grid-area:r}
.apw .hero-v{grid-area:v;align-self:end;margin:0;padding:6px 20px 70px}
.apw .sun{top:26%;width:min(128%,640px)}
.apw .hero-ph{width:min(86%,430px)}
.apw .print-a{left:0;bottom:120px;width:230px;padding:8px 8px 0}
.apw .print-a .stamp{right:-16px;bottom:38px;font-size:15px}
.apw .print-a .print-c b{font-size:13px}
.apw .print-a .print-c span{display:block;font-size:7.5px;letter-spacing:.1em;white-space:nowrap}
.apw .hero-v figcaption{margin-top:24px;font-size:17px}
.apw .seals-l{max-width:1280px;padding:26px 40px;grid-template-columns:repeat(4,auto) 1fr;gap:24px;align-items:center}
.apw .seals-l .seals-go{grid-column:auto;justify-self:end}
.apw .seal-i{flex-basis:46px;width:46px;height:46px}
.apw .seals-l b{font-size:19px}
.apw .promise{padding:96px 40px 100px}
.apw .promise-g{display:grid;grid-template-columns:minmax(0,1.55fr) minmax(0,1fr);column-gap:64px;align-items:end}
.apw .promise-h{font-size:clamp(120px,12.6vw,188px)}
.apw .promise-t{margin:0 0 6px}
.apw .promise-t p{font-size:20px}
.apw .promise-g{grid-template-columns:minmax(0,1fr) minmax(0,400px);grid-template-areas:"h p" "t p";align-items:start;row-gap:34px}
.apw .promise-h{grid-area:h;font-size:clamp(112px,11.4vw,168px)}
.apw .promise-t{grid-area:t}
.apw .promise-ph{grid-area:p;align-self:center;max-width:none;margin:0;padding-right:20px}
.apw .pr-deal{margin-top:40px}
.apw .pr-g{grid-template-columns:minmax(0,1fr) minmax(0,1fr);column-gap:88px;margin-top:44px;align-items:start}
.apw .pr-total b{font-size:148px}
.apw .pr-sum>.btn{min-height:64px;font-size:22px}
.apw .how-g{grid-template-columns:minmax(0,1fr) minmax(0,1fr);column-gap:88px;align-items:start}
.apw .how-l{align-self:stretch}
.apw .how-v{position:sticky;top:108px;margin-top:36px}
.apw .steps>li{grid-template-columns:70px minmax(0,1fr);padding:26px 0 30px}
.apw .steps>li::before{font-size:84px}
.apw .steps h3{font-size:28px}
.apw .steps p{font-size:18px}
.apw .how-ph{margin-top:34px}
.apw .band{padding:120px 0 0}
.apw .band-l{gap:28px;padding:0 40px}
.apw .own{align-items:center}
.apw .own-ph{max-width:none}
.apw .own-t .h2{margin-bottom:26px}
.apw .cta-ph{margin-bottom:84px}
.apw .cta-ph img{aspect-ratio:21/9}
.apw .ck-g,.apw .own{grid-template-columns:minmax(0,.8fr) minmax(0,1.6fr);column-gap:72px;align-items:start}
.apw .own-t p{font-size:20px}
.apw .ck b{font-size:22px}
.apw .wh{grid-template-columns:minmax(0,.86fr) minmax(0,1.14fr);grid-template-areas:"h m" "c m" "c s";grid-template-rows:auto auto 1fr;column-gap:72px;row-gap:0}
.apw .wh-h{grid-area:h}
.apw .wh-c{grid-area:c}
.apw .wh>.map{grid-area:m;align-self:start}
.apw .wh-s{grid-area:s}
.apw .wh-s .soon{margin-top:30px;padding-top:0;border-top:0}
.apw .wh-s .soon-b{display:inline-flex;width:auto;min-width:260px}
.apw .qs-l{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));column-gap:72px;align-items:start;margin-top:44px}
.apw .qcol{border-top:1px solid var(--line)}
.apw .qb{font-size:21px}
.apw .qs-c{margin-top:34px}
.apw .cta{padding:150px 40px 0}
.apw .cta-h{font-size:clamp(104px,10.4vw,160px)}
.apw .cta .btn{display:inline-flex;min-width:340px;min-height:66px;margin-top:36px;font-size:23px}
.apw .cta .hero-call{justify-content:center;margin-top:12px;font-size:19px}
.apw .cta2{padding-top:140px}
.apw .cta2 .cta-g{display:grid;grid-template-columns:minmax(0,1.08fr) minmax(0,1fr);column-gap:88px;align-items:center}
.apw .cta2 .cta-ph{margin:0}
.apw .cta2 .cta-ph img{aspect-ratio:4/3}
.apw .cta2 .cta-ph figcaption{font-size:19px}
.apw .cta2 .cta-ph.pho-pr figcaption{font-size:20px;padding:12px 4px 14px}
.apw .cta2 .cta-h{font-size:clamp(76px,7.2vw,108px)}
.apw .cta-pr{margin-top:20px;font-size:22px}
.apw .cta-pr b{font-size:60px}
.apw .cta2 .btn{display:inline-flex;min-width:340px;margin-top:30px}
.apw .cta2 .hero-call{justify-content:flex-start}
.apw .sky{margin:64px -40px 0}
.apw .h1-city{font-size:clamp(76px,7.3vw,106px)}
.apw .hero-town{padding-bottom:84px}
.apw .hero-m{grid-area:v;align-self:center;margin:0}
.apw .hero-m .map{border-radius:6px}
.apw .hero-m .mkey{margin:14px 0 0}
.apw .cov{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);column-gap:88px;align-items:start}
.apw .cov .cp{font-size:19px}
.apw .cpr{grid-template-columns:minmax(0,1fr) minmax(0,1fr);column-gap:88px;align-items:start}
.apw .cpr-c .btn{display:inline-flex;min-width:300px}
.apw .near{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);column-gap:88px;align-items:start}
.apw .nb-l{margin-top:0}
.apw .ftr{padding:84px 40px 52px}
.apw .fg3{grid-template-columns:minmax(0,1.1fr) minmax(0,1.2fr) minmax(0,1fr);gap:64px}
.apw .fseals{grid-template-columns:repeat(4,auto);gap:26px 40px;align-items:center}
.apw .ffam{margin:10px 0 0;font-size:44px}
.apw .fmem{--k:1.4;gap:26px 64px;margin-top:40px;padding-top:36px}
.apw .seals-m{padding:0 40px 28px}
.apw .seals-m .fmem-top{--k:1.3;max-width:1200px;margin:0 auto;padding-top:22px;justify-content:flex-start;gap:26px 72px}
}
@media (min-width:1240px){.apw .seals-l{gap:44px}.apw .seals-l b{font-size:20px}}
@media (prefers-reduced-motion:reduce){.apw .fold>summary::after{transition:none}}
""") + DZ_CSS

# long form town pages: neighborhood cards, guide sections, sources
LF_CSS = _min(r"""
.apw .hcards{display:grid;grid-template-columns:minmax(0,1fr);margin-top:20px;border-top:1px solid var(--line)}
.apw .hcard{display:flex;flex-direction:column;padding:18px 0 20px;border-bottom:1px solid var(--line)}
.apw .hcard h3{margin:0;font-family:var(--f-head);font-stretch:88%;font-weight:750;font-size:21px;line-height:1.2;color:var(--ink)}
.apw .hcard .hz{align-self:flex-start;margin:6px 0 0;font-size:15px;font-weight:700;color:var(--accent-text)}
.apw .hcard p{margin:10px 0 0;font-size:16px;line-height:1.55;color:var(--ink2)}
.apw .hcard p.hz{margin-top:6px}
.apw .lfb{margin-top:24px}
.apw .lfb h3{margin:30px 0 0;font-family:var(--f-head);font-stretch:88%;font-weight:750;font-size:22px;line-height:1.2;color:var(--ink)}
.apw .lfb h3:first-child{margin-top:0}
.apw .lfb p{margin:10px 0 0;font-size:17px;line-height:1.6;color:var(--ink2)}
.apw .lfb ul{margin:12px 0 0;padding-left:22px;font-size:17px;line-height:1.6;color:var(--ink2)}
.apw .lfb li{margin-top:6px}
.apw .lfb li::marker{color:var(--accent)}
.apw .lfb strong{color:var(--ink)}
.apw .lfb ul.src{font-size:15px;line-height:1.5}
.apw .lfb .upd{margin-top:18px;font-size:15px;color:var(--mute)}
@media (min-width:1024px){.apw .lfb{margin-top:0}.apw .lfb p,.apw .lfb ul{font-size:18px}.apw .lfb ul.src{font-size:15px}}
""")


def seal_svg(cls='seal-i', glyph='check'):
    """The round seal for Bonded, Insured and Background checked: an orange notary style rosette with a navy check."""
    import math
    n, r, rb = 14, 19.2, 4.4
    mark = ('<path d="M24 33.4c-5.6-4-8.8-7-8.8-10.6a5 5 0 0 1 8.8-3.2 5 5 0 0 1 8.8 3.2c0 3.600-3.200 6.600-8.800 10.600z" fill="#0A0F24"></path>' if glyph == 'heart'
            else '<path d="M16.2 24.6l5.4 5.4 10.4-11.2" fill="none" stroke="#0A0F24" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"></path>')
    bumps = ''.join('<circle cx="%.2f" cy="%.2f" r="%.1f"></circle>' % (24 + r * math.cos(2 * math.pi * i / n), 24 + r * math.sin(2 * math.pi * i / n), rb) for i in range(n))
    return ('<svg class="%s" viewBox="0 0 48 48" aria-hidden="true"><g fill="#FF4A1C"><circle cx="24" cy="24" r="19.6"></circle>%s</g>'
            '<circle cx="24" cy="24" r="15.4" fill="none" stroke="#0A0F24" stroke-width="1.3" opacity=".5"></circle>'
            '%s</svg>' % (cls, bumps, mark))
