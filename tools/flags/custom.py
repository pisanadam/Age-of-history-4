# -*- coding: utf-8 -*-
"""Hand-written replacements: flags whose coat of arms will not compress, plus
historical standards that no ISO code covers."""
V = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 480">'

def bands_h(*cs):
    n = len(cs); h = 480 / n
    return V + ''.join('<path fill="%s" d="M0 %g h640 v%g H0z"/>' % (c, i * h, h) for i, c in enumerate(cs)) + '</svg>'
def bands_v(*cs):
    n = len(cs); w = 640 / n
    return V + ''.join('<path fill="%s" d="M%g 0 h%g v480 H%gz"/>' % (c, i * w, w, i * w) for i, c in enumerate(cs)) + '</svg>'
def thirds_h(a, b, c, mid=0.5):
    top = 480 * (1 - mid) / 2
    return (V + '<path fill="%s" d="M0 0h640v480H0z"/>' % b
              + '<path fill="%s" d="M0 0h640v%gH0z"/>' % (a, top)
              + '<path fill="%s" d="M0 %gh640v%gH0z"/>' % (c, 480 - top, top) + '</svg>')

STAR = ('<path fill="%s" d="m%g %g %g %g-%g %g h%g l-%g %g %g %g-%g-%g-%g %gz"/>')
def star(cx, cy, r, col='#fff'):
    import math
    pts = []
    for i in range(10):
        a = -math.pi / 2 + i * math.pi / 5
        rr = r if i % 2 == 0 else r * 0.382
        pts.append('%.1f %.1f' % (cx + rr * math.cos(a), cy + rr * math.sin(a)))
    return '<path fill="%s" d="M%s z"/>' % (col, 'L'.join(pts))

REPLACE = {
  'es': thirds_h('#c60b1e', '#ffc400', '#c60b1e'),
  'bo': bands_h('#d52b1e', '#f9e300', '#007a33'),
  'mx': bands_v('#006847', '#fff', '#ce1126'),
  'ni': bands_h('#0067c6', '#fff', '#0067c6'),
  'gt': bands_v('#4997d0', '#fff', '#4997d0'),
  'me': V + '<path fill="#c40308" d="M0 0h640v480H0z"/><path fill="#d3ac3a" d="M0 0h640v26H0zM0 454h640v26H0zM0 0h26v480H0zM614 0h26v480h-26z"/></svg>',
  'aw': V + '<path fill="#39c" d="M0 0h640v480H0z"/><path fill="#ff0" d="M0 320h640v40H0zM0 380h640v40H0z"/>' + star(120, 120, 62, '#c00') + '</svg>',
  'gs': V + '<path fill="#036" d="M0 0h640v480H0z"/><path fill="#012169" d="M0 0h320v240H0z"/><path fill="#fff" d="M0 0h36l284 213v27h-36L0 27zM320 0v27L36 240H0v-27L284 0z"/><path fill="#c8102e" d="M0 0h24l296 222v18h-24L0 18zM320 0v18L24 240H0v-18L296 0z"/><path fill="#fff" d="M120 0h80v240h-80zM0 80h320v80H0z"/><path fill="#c8102e" d="M136 0h48v240h-48zM0 96h320v48H0z"/></svg>',
  'io': V + '<path fill="#fff" d="M0 0h640v480H0z"/><path fill="#039" d="M0 0h640v40H0zM0 80h640v40H0zM0 160h640v40H0zM0 240h640v40H0zM0 320h640v40H0zM0 400h640v40H0z"/><path fill="#012169" d="M0 0h320v240H0z"/><path fill="#fff" d="M0 0h36l284 213v27h-36L0 27zM320 0v27L36 240H0v-27L284 0z"/><path fill="#c8102e" d="M0 0h24l296 222v18h-24L0 18zM320 0v18L24 240H0v-18L296 0z"/><path fill="#fff" d="M120 0h80v240h-80zM0 80h320v80H0z"/><path fill="#c8102e" d="M136 0h48v240h-48zM0 96h320v48H0z"/></svg>',
  'bm': V + '<path fill="#cf142b" d="M0 0h640v480H0z"/><path fill="#012169" d="M0 0h320v240H0z"/><path fill="#fff" d="M0 0h36l284 213v27h-36L0 27zM320 0v27L36 240H0v-27L284 0z"/><path fill="#c8102e" d="M0 0h24l296 222v18h-24L0 18zM320 0v18L24 240H0v-18L296 0z"/><path fill="#fff" d="M120 0h80v240h-80zM0 80h320v80H0z"/><path fill="#c8102e" d="M136 0h48v240h-48zM0 96h320v48H0z"/></svg>',
  'fk': V + '<path fill="#012169" d="M0 0h640v480H0z"/><path fill="#012169" d="M0 0h320v240H0z"/><path fill="#fff" d="M0 0h36l284 213v27h-36L0 27zM320 0v27L36 240H0v-27L284 0z"/><path fill="#c8102e" d="M0 0h24l296 222v18h-24L0 18zM320 0v18L24 240H0v-18L296 0z"/><path fill="#fff" d="M120 0h80v240h-80zM0 80h320v80H0z"/><path fill="#c8102e" d="M136 0h48v240h-48zM0 96h320v48H0z"/></svg>',
}

# ── historical standards ──
HIST = {
  'ussr': (V + '<path fill="#c00" d="M0 0h640v480H0z"/>'
    + '<path fill="#ffd700" d="M120 96c-14 22-10 52 10 68l-30 40 18 14 30-40c22 10 48 0 58-22l-18-8c-8 14-26 18-38 8s-14-30-4-44zM168 108l16-12 76 100-16 12z"/>'
    + '<path fill="#ffd700" d="M150 156l40-30 14 18-40 30z"/>'
    + star(212, 78, 30, '#ffd700') + '</svg>'),
  'german_empire': bands_h('#000', '#fff', '#c00'),
  'qing': (V + '<path fill="#ffde00" d="M0 0h640v480H0z"/>'
    + '<circle cx="320" cy="240" r="118" fill="#1b4b8f"/>'
    + '<circle cx="320" cy="240" r="60" fill="#ffde00"/></svg>'),
  'france_royal': (V + '<path fill="#fff" d="M0 0h640v480H0z"/>'
    + ''.join('<path fill="#d4af37" d="M%g %g c-14 18-10 36 0 46 10-10 14-28 0-46zm-26 26c-6 16 6 28 18 22-8-4-12-14-18-22zm52 0c-12 8-16 18-18 22 12 6 24-6 18-22zm-26 52 h0"/>' % (x, y)
             for x, y in ((320, 130), (230, 270), (410, 270)))
    + '</svg>'),
  'byzantine': (V + '<path fill="#d4af37" d="M0 0h640v480H0z"/>'
    + '<path fill="#a2231d" d="M280 0h80v480h-80zM0 200h640v80H0z"/></svg>'),
  'hre': (V + '<path fill="#fc0" d="M0 0h640v480H0z"/>'
    + '<path fill="#000" d="M320 96c-26 0-46 18-52 40-30-16-64-6-78 18 22-8 44-4 58 10-30 22-40 62-24 96 14 30 48 48 96 48s82-18 96-48c16-34 6-74-24-96 14-14 36-18 58-10-14-24-48-34-78-18-6-22-26-40-52-40z"/></svg>'),
  'venice': (V + '<path fill="#8b1a1a" d="M0 0h640v480H0z"/>'
    + '<path fill="#d4af37" d="M0 0h640v22H0zM0 458h640v22H0z"/>'
    + '<path fill="#d4af37" d="M150 300c0-60 40-104 96-104 20 0 36 6 50 18l90-40-30 60 74 26-74 20 10 44-96-14c-70 0-120-24-120-10z"/></svg>'),
  'roman': (V + '<path fill="#8b1a2b" d="M0 0h640v480H0z"/>'
    + '<path fill="#d4af37" d="M0 0h640v18H0zM0 462h640v18H0z"/>'
    + '<text x="320" y="300" font-family="Georgia,serif" font-size="180" font-weight="700" fill="#d4af37" text-anchor="middle">SPQR</text></svg>'),
  'mughal': (V + '<path fill="#0a6b3d" d="M0 0h640v480H0z"/>'
    + '<circle cx="320" cy="240" r="110" fill="#d4af37"/></svg>'),
  'safavid': (V + '<path fill="#1f7a4d" d="M0 0h640v480H0z"/>'
    + '<circle cx="320" cy="240" r="96" fill="#f2c14e"/>'
    + '<path fill="#1f7a4d" d="M320 168c-40 0-72 32-72 72s32 72 72 72c14 0 28-4 38-12-30 4-58-18-58-60 0-40 26-64 58-60-10-8-24-12-38-12z"/></svg>'),
  'caliphate': (V + '<path fill="#111" d="M0 0h640v480H0z"/>'
    + '<path fill="#d4af37" d="M120 200h400v26H120zM160 260h320v20H160z"/></svg>'),
  'papal': (V + '<path fill="#fc0" d="M0 0h320v480H0z"/><path fill="#fff" d="M320 0h320v480H320z"/>'
    + '<path fill="#d4af37" d="M400 150l120 120-24 24-120-120zM496 246a26 26 0 1 0 0 52 26 26 0 0 0 0-52zm0 16a10 10 0 1 1 0 20 10 10 0 0 1 0-20z"/>'
    + '<path fill="#9b8b3a" d="M368 300l24-24 30 30-10 10-10-10-8 8 10 10-10 10z"/></svg>'),
}

# ── flags whose emblem could not be simplified without erasing the field ──
def _disc(cx, cy, r, col): return '<circle cx="%g" cy="%g" r="%g" fill="%s"/>' % (cx, cy, r, col)
def _rect(x, y, w, h, col): return '<path fill="%s" d="M%g %gh%gv%gH%gz"/>' % (col, x, y, w, h, x)

REPLACE.update({
 'ir': bands_h('#239f40', '#fff', '#da0000'),
 'rs': bands_h('#c6363c', '#0c4076', '#fff'),
 'si': bands_h('#fff', '#005ce6', '#d50000'),
 'lt': bands_h('#fdb913', '#006a44', '#c1272d'),
 'md': bands_v('#0046ae', '#ffd200', '#cc092f'),
 'sx': bands_h('#c8102e', '#fff', '#003580'),
 'pf': thirds_h('#ce1126', '#fff', '#ce1126'),
 'lb': thirds_h('#ee161f', '#fff', '#ee161f') .replace('</svg>',
        '<path fill="#00a850" d="M320 168l-46 88h30l-38 62h34l-30 46h96l-30-46h34l-38-62h30z"/>'
        '<path fill="#00a850" d="M300 364h40v22h-40z"/></svg>'),
 'sa': (V + '<path fill="#006c35" d="M0 0h640v480H0z"/>'
        + _rect(120, 200, 400, 34, '#fff') + _rect(160, 268, 320, 20, '#fff') + '</svg>'),
 'om': (V + '<path fill="#fff" d="M0 0h640v160H0z"/><path fill="#db161b" d="M0 160h640v160H0z"/>'
        '<path fill="#008000" d="M0 320h640v160H0z"/>' + _rect(0, 0, 150, 480, '#db161b') + '</svg>'),
 'ug': (V + '<path fill="#000" d="M0 0h640v80H0z"/><path fill="#fcdc04" d="M0 80h640v80H0z"/>'
        '<path fill="#d90000" d="M0 160h640v80H0z"/><path fill="#000" d="M0 240h640v80H0z"/>'
        '<path fill="#fcdc04" d="M0 320h640v80H0z"/><path fill="#d90000" d="M0 400h640v80H0z"/>'
        + _disc(320, 240, 78, '#fff') + _disc(320, 240, 40, '#d90000') + '</svg>'),
 'zm': (V + '<path fill="#198a00" d="M0 0h640v480H0z"/>' + _rect(430, 240, 60, 240, '#de2010')
        + _rect(490, 240, 60, 240, '#000') + _rect(550, 240, 60, 240, '#ef7d00')
        + _disc(520, 150, 74, '#ef7d00') + '</svg>'),
 'zw': (V + ''.join(_rect(0, i * 68.5, 640, 68.5, c) for i, c in enumerate(
          ['#198a00', '#fc0', '#de2010', '#000', '#de2010', '#fc0', '#198a00']))
        + '<path fill="#fff" d="M0 0l300 240L0 480z"/>'
        + '<path fill="#de2010" d="M0 26l248 214L0 454z"/>' + star(78, 240, 60, '#fc0') + '</svg>'),
 'mz': (V + '<path fill="#007168" d="M0 0h640v144H0z"/><path fill="#fff" d="M0 144h640v24H0z"/>'
        '<path fill="#000" d="M0 168h640v144H0z"/><path fill="#fff" d="M0 312h640v24H0z"/>'
        '<path fill="#fce100" d="M0 336h640v144H0z"/>'
        '<path fill="#d21034" d="M0 0l300 240L0 480z"/>' + star(96, 240, 58, '#fce100') + '</svg>'),
 'np': (V + '<path fill="#003893" d="M120 40h300L250 230h150L120 440z"/>'
        '<path fill="#dc143c" d="M140 66h236L212 250h140L140 400z"/>'
        + _disc(224, 152, 26, '#fff') + _disc(232, 300, 30, '#fff') + '</svg>'),
 'ki': (V + '<path fill="#ce1126" d="M0 0h640v240H0z"/><path fill="#003f87" d="M0 240h640v240H0z"/>'
        '<path fill="#fff" d="M0 270h640v26H0zM0 330h640v26H0zM0 390h640v26H0z"/>'
        + _disc(320, 226, 62, '#fcd116') + '</svg>'),
 'dm': (V + '<path fill="#006b3f" d="M0 0h640v480H0z"/>'
        + _rect(0, 186, 640, 36, '#fcd116') + _rect(0, 222, 640, 36, '#000')
        + _rect(0, 258, 640, 36, '#fff') + _rect(266, 0, 36, 480, '#fcd116')
        + _rect(302, 0, 36, 480, '#000') + _rect(338, 0, 36, 480, '#fff')
        + _disc(320, 240, 84, '#d41c30') + '</svg>'),
 'im': (V + '<path fill="#cf142b" d="M0 0h640v480H0z"/>' + _disc(320, 240, 92, '#fff') + '</svg>'),
 'mp': (V + '<path fill="#0071bc" d="M0 0h640v480H0z"/>' + _disc(320, 240, 96, '#fff')
        + star(320, 240, 54, '#0071bc') + '</svg>'),
 'tw': (V + '<path fill="#fe0000" d="M0 0h640v480H0z"/><path fill="#000095" d="M0 0h320v240H0z"/>'
        + _disc(160, 120, 66, '#fff') + star(160, 120, 60, '#fff') + _disc(160, 120, 34, '#fff') + '</svg>'),
 'al': (V + '<path fill="#e41e20" d="M0 0h640v480H0z"/>'
        '<path fill="#000" d="M320 130c-40 0-70 22-70 22l40 30-30 20 40 34-30 26 50 28 30-30 30 30 50-28-30-26 40-34-30-20 40-30s-30-22-70-22z"/></svg>'),
 'cy': (V + '<path fill="#fff" d="M0 0h640v480H0z"/>'
        '<path fill="#d47600" d="M230 150c60-20 130-10 180 20 30 18 20 50-10 60-40 14-90 4-120-14-24-14-70-16-90 6-14 16 6 34 26 30 26-6 40-24 14-30z"/>'
        '<path fill="#4e5b31" d="M270 320c20 20 60 26 100 10l-6-18c-30 12-64 8-82-6zm120 4 26 20 8-16-26-20z"/></svg>'),
 'je': (V + '<path fill="#fff" d="M0 0h640v480H0z"/>'
        '<path stroke="#c8102e" stroke-width="80" d="M0 0l640 480M640 0L0 480"/></svg>'),
 'kg': (V + '<path fill="#e8112d" d="M0 0h640v480H0z"/>' + _disc(320, 240, 92, '#ffef00')
        + _disc(320, 240, 58, '#e8112d') + _disc(320, 240, 44, '#ffef00') + '</svg>'),
 'kz': (V + '<path fill="#00afca" d="M0 0h640v480H0z"/>' + _disc(340, 210, 74, '#fec50c')
        + _rect(30, 60, 26, 360, '#fec50c') + '</svg>'),
})
