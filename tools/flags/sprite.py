# -*- coding: utf-8 -*-
"""Bütün bayrak kaynaklarını (hiç değiştirmeden) tek bir JSON'da toplar.

Çizimler olduğu gibi kalır: eskiden armalar ayıklanıyordu ve Sırbistan,
Slovakya, Slovenya, Rusya, Hırvatistan aynı üç renkli beze dönüşüyordu.
"""
import os, sys, json, glob, base64
from urllib.parse import quote

D = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, D)
from drawn import DRAWN

entries = {}
for f in sorted(glob.glob(os.path.join(D, '*.svg'))):          # flag-icons (MIT)
    entries[os.path.basename(f)[:-4]] = 'data:image/svg+xml,' + quote(
        open(f, encoding='utf-8').read(), safe='')
for f in sorted(glob.glob(os.path.join(D, 'hist', '*.png'))):  # Commons (PD/CC0)
    entries[os.path.basename(f)[:-4]] = 'data:image/png;base64,' + base64.b64encode(
        open(f, 'rb').read()).decode()
for code, svg in DRAWN.items():                                # elle çizilenler
    if code in entries: continue
    entries[code] = 'data:image/svg+xml,' + quote(svg, safe='')

order = sorted(entries)
json.dump({'order': order, 'src': entries}, open(os.path.join(D, 'sources.json'), 'w'))
print('bayrak kaynağı:', len(order),
      '| SVG:', sum(1 for c in order if entries[c].startswith('data:image/svg')),
      '| PNG:', sum(1 for c in order if entries[c].startswith('data:image/png')))
