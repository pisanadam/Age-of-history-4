# -*- coding: utf-8 -*-
"""Interpretations for standards with no freely licensed rendering on Commons."""
import math
V = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 480">'
def star(cx, cy, r, col, pts=5, inner=0.382, rot=-math.pi/2):
    p = []
    for i in range(pts*2):
        a = rot + i*math.pi/pts
        rr = r if i % 2 == 0 else r*inner
        p.append('%.1f %.1f' % (cx+rr*math.cos(a), cy+rr*math.sin(a)))
    return '<path fill="%s" d="M%s z"/>' % (col, 'L'.join(p))
def rays(cx, cy, r, col, n=16, w=0.10):
    d = []
    for i in range(n):
        a = i*2*math.pi/n
        for s in (-w, w):
            d.append('%.1f %.1f' % (cx+r*math.cos(a+s), cy+r*math.sin(a+s)))
        d.append('%.1f %.1f' % (cx, cy))
    out = []
    for i in range(n):
        seg = d[i*3:i*3+3]
        out.append('<path fill="%s" d="M%s z"/>' % (col, 'L'.join(seg)))
    return ''.join(out)

DRAWN = {
 # Rome flew no national flag; this is the familiar vexillum reading.
 'roman': V + '<path fill="#8b1a2b" d="M0 0h640v480H0z"/>'
   '<path fill="#d4af37" d="M0 0h640v16H0zM0 464h640v16H0z"/>'
   '<text x="320" y="302" font-family="Georgia,serif" font-size="188" font-weight="700"'
   ' fill="#d4af37" text-anchor="middle">SPQR</text></svg>',
 'france_royal': V + '<path fill="#fff" d="M0 0h640v480H0z"/>' + ''.join(
   '<g transform="translate(%d %d) scale(1.5)"><path fill="#c9a227" d="M0-34c-9 12-9 24-4 32'
   ' -8-6-18-4-22 4 6-2 12 0 16 4-10 2-16 10-14 18 4-6 12-8 20-6-4 6-4 14 4 20 8-6 8-14 4-20'
   ' 8-2 16 0 20 6 2-8-4-16-14-18 4-4 10-6 16-4-4-8-14-10-22-4 5-8 5-20-4-32z"/>'
   '<path fill="#c9a227" d="M-16 30h32v7h-32z"/></g>' % (x, y)
   for x, y in ((320, 150), (232, 300), (408, 300))) + '</svg>',
 'mughal': V + '<path fill="#0a6b3d" d="M0 0h640v480H0z"/>'
   + rays(320, 240, 150, '#e8c34a', 20, 0.075)
   + '<circle cx="320" cy="240" r="82" fill="#e8c34a"/></svg>',
 'timurid': V + '<path fill="#111" d="M0 0h640v480H0z"/>'
   '<circle cx="320" cy="150" r="52" fill="none" stroke="#d4af37" stroke-width="16"/>'
   '<circle cx="236" cy="310" r="52" fill="none" stroke="#d4af37" stroke-width="16"/>'
   '<circle cx="404" cy="310" r="52" fill="none" stroke="#d4af37" stroke-width="16"/></svg>',
 'poland_lit': V + '<path fill="#fff" d="M0 0h640v240H0z"/><path fill="#dc143c" d="M0 240h640v240H0z"/>'
   '<path fill="#dc143c" stroke="#d4af37" stroke-width="10" d="M250 150h140v120c0 46-38 74-70 88'
   '-32-14-70-42-70-88z"/>'
   '<path fill="#fff" d="M262 162h58v58h-58zM320 220h58v50h-58z"/>'
   '<path fill="#d4af37" d="M320 162h58v58h-58zM262 220h58v50h-58z"/></svg>',
 'prussia': V + '<path fill="#000" d="M0 0h640v240H0z"/><path fill="#fff" d="M0 240h640v240H0z"/></svg>',
 'carthage': V + '<path fill="#5b2a63" d="M0 0h640v480H0z"/>'
   '<path fill="#f0e6d2" d="M320 300c-52 0-94-30-94-68s42-68 94-68 94 30 94 68-42 68-94 68z"'
   ' transform="translate(0 -20) scale(1 .5) translate(0 260)"/>'
   '<path fill="#f0e6d2" d="M226 300c0-46 42-84 94-84s94 38 94 84c-24-30-56-48-94-48s-70 18-94 48z"/>'
   '<circle cx="320" cy="176" r="34" fill="#f0e6d2"/>'
   '<path fill="#f0e6d2" d="M300 316h40v90h-40zM250 340h140v22H250z"/></svg>',
 'macedon': V + '<path fill="#c8102e" d="M0 0h640v480H0z"/>'
   + rays(320, 240, 190, '#f5c518', 16, 0.085)
   + '<circle cx="320" cy="240" r="52" fill="#f5c518"/>'
   '<circle cx="320" cy="240" r="34" fill="#c8102e"/></svg>',
 'mamluk': V + '<path fill="#f2c53d" d="M0 0h640v480H0z"/>'
   '<path fill="#fff" d="M380 240a108 108 0 1 1-76-103 88 88 0 1 0 0 206 108 108 0 0 0 76-103z"/>'
   + star(392, 240, 46, '#fff') + '</svg>',
}
