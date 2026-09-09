# -*- coding: utf-8 -*-
"""Sprite sayfasını ve eşleme tablolarını js/flags.js olarak paketler."""
import os, sys, json, base64, io
D = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, D)
from PIL import Image

G = os.path.dirname(D)          # tools/ — Natural Earth ve world.json burada
ROOT = os.path.dirname(os.path.dirname(D))
order = json.load(open(os.path.join(D, 'sources.json')))['order']
COLS, TW, TH = 20, 96, 72
ROWS = (len(order) + COLS - 1) // COLS

sheet = Image.open(os.path.join(D, 'sheet-96.png')).convert('RGB')
q = sheet.quantize(colors=256, method=Image.MEDIANCUT, dither=Image.NONE).convert('RGB')
buf = io.BytesIO(); q.save(buf, 'WEBP', lossless=True, method=6)
sprite = 'data:image/webp;base64,' + base64.b64encode(buf.getvalue()).decode()

# ── ISO3 -> ISO2 ──
adm0 = json.load(open(os.path.join(G, 'ne_50m_admin_0_countries.json'), encoding='utf-8'))['features']
idx = {c: i for i, c in enumerate(order)}
a3to2, name2 = {}, {}
for f in adm0:
    p = f['properties']
    a2 = (p.get('ISO_A2') or '').lower()
    if len(a2) != 2: a2 = (p.get('ISO_A2_EH') or '').lower()
    if len(a2) != 2 or a2 == '-9' or a2 not in idx: continue
    a3 = (p.get('ADM0_A3') or '').upper()
    if a3: a3to2[a3] = a2
    for k in (p.get('NAME'), p.get('NAME_EN'), p.get('ADMIN'), p.get('NAME_LONG'), p.get('FORMAL_EN')):
        if k: name2.setdefault(k.strip(), a2)

HIST = {
  'Ottoman Empire': 'ottoman',
  'Roman Empire': 'roman', 'Western Roman Empire': 'roman',
  'Eastern Roman Empire': 'byzantine', 'Byzantine Empire': 'byzantine',
  'Holy Roman Empire': 'hre',
  'USSR': 'ussr', 'Soviet Union': 'ussr',
  'Russian Empire': 'russia_emp', 'Tsardom of Muscovy': 'russia_emp', 'Russia': 'ru',
  'German Empire': 'german_empire', 'Prussia': 'prussia',
  'Germany': ['german_empire', -4000, 1948],
  'Austrian Empire': 'austria_hu', 'Austro-Hungarian Empire': 'austria_hu', 'Austria Hungary': 'austria_hu',
  'Qing Dynasty': 'qing', 'Manchu Empire': 'qing',
  'Ming Empire': 'ming', 'Ming Chinese Empire': 'ming', 'Jin Empire': 'ming',
  'France': ['france_royal', -4000, 1788],
  'Papal States': 'papal', 'Venice': 'venice',
  'Mughal Empire': 'mughal', 'Safavid Empire': 'safavid',
  'Timurid Empire': 'timurid', 'Timurid Emirates': 'timurid',
  'Umayyad Caliphate': 'umayyad', 'Rashidun Caliphate': 'umayyad',
  'Abbasid Caliphate': 'abbasid', 'Fatimid Caliphate': 'abbasid',
  'Hafsid Caliphate': 'abbasid', 'Caliphate of Córdoba': 'abbasid',
  'Mamluke Sultanate': 'mamluk', 'Sultanate of Delhi': 'mamluk', 'Ghaznavid Emirate': 'abbasid',
  'Mongol Empire': 'mongol', 'Golden Horde': 'golden_horde', 'Ilkhanate': 'mongol',
  'Chagatai Khanate': 'mongol', 'Yuan Dynasty': 'mongol',
  'Teutonic Knights': 'teutonic',
  'Achaemenid Empire': 'achaemenid', 'Parthian Empire': 'achaemenid', 'Sassanid Empire': 'achaemenid',
  'Empire of Alexander': 'macedon', 'Seleucid Empire': 'macedon',
  'Carthaginian Empire': 'carthage',
  'Inca Empire': 'inca',
  'Persia': ['qajar', 1900, 1935],
  'Ethiopia': ['ethiopia_old', -4000, 1936], 'Abyssinia': 'ethiopia_old',
  'Poland-Lithuania': 'poland_lit', 'Poland-Llituania': 'poland_lit',
  'Polish–Lithuanian Commonwealth': 'poland_lit', 'Polish-Lithuanian Commonwealth': 'poland_lit',
  'England': 'gb_eng', 'England and Ireland': 'gb_eng', 'Scotland': 'gb_sct',
  'United Kingdom of Great Britain and Ireland': 'gb', 'Great Britain': 'gb', 'UK': 'gb',
  'Empire of Japan': 'jp', 'Imperial Japan': 'jp', 'Japan (Warring States)': 'jp',
  'Tokugawa shogunate': 'jp', 'Shogun Japan (Kamakura)': 'jp', 'Imperial Japan (Fujiwara)': 'jp',
  'Imperial Hungary': 'hu', 'Denmark-Norway': 'dk', 'Yugoslavia': 'rs', 'Czechoslovakia': 'cz',
  'USA': 'us', 'Vice Royalty of New Spain': 'es', 'Vice Royalty of Peru': 'es',
  'Portuguese Guinea': 'pt', 'Zaire': 'cd', 'Ceylon': 'lk', 'Burma': 'mm',
  'Siam': 'th', 'Rattanakosin Kingdom': 'th', 'Ayutthaya': 'th', 'Sukhothai': 'th',
  'Annam': 'vn', 'Đại Việt': 'vn', 'Malaya': 'my', 'Korea': 'kr',
  'Korea, Republic of': 'kr', "Korea, Democratic People's Republic of": 'kp',
  'Tanzania, United Republic of': 'tz', 'Gambia, The': 'gm', 'Swaziland': 'sz',
  'Emirate of the White Sheep Turks': 'ottoman', 'Khiva Khanate': 'uz',
  'Quazaq Khanate': 'kz', 'central Asian khanates': 'uz', 'Buwayhid Emirates': 'abbasid',
}

world = json.load(open(os.path.join(G, 'world.json'), encoding='utf-8'))
auto = {}
for e in world['eras']:
    for n in e['names']:
        if n in HIST and not isinstance(HIST[n], list): continue
        c = name2.get(n)
        if c: auto[n] = c
ERA = {k: v for k, v in HIST.items() if isinstance(v, list)}
BY = dict(auto)
for k, v in HIST.items():
    if not isinstance(v, list): BY[k] = v

used = set(BY.values()) | {v[0] for v in ERA.values()} | set(a3to2.values())
missing = sorted(used - set(idx))
if missing: print('!! sprite dışında kalan kod:', missing)

out = {'sprite': sprite, 'cols': COLS, 'rows': ROWS, 'tw': TW, 'th': TH,
       'idx': {c: idx[c] for c in order}, 'a3': a3to2, 'byName': BY, 'era': ERA}
raw = 'AOH.FLAGS=' + json.dumps(out, ensure_ascii=False, separators=(',', ':')) + ';\n'
raw += """(function(){var s=document.createElement('style');
s.textContent=':root{--flagspr:url("'+AOH.FLAGS.sprite+'")}';
(document.head||document.documentElement).appendChild(s);})();
"""
open(os.path.join(ROOT, 'js', 'flags.js'), 'w', encoding='utf-8').write(raw)
import gzip
print('sprite %dx%d, %d karo, %.0f KB webp' % (COLS*TW, ROWS*TH, len(order), len(buf.getvalue())/1024))
print('js/flags.js: %.0f KB (gzip %.0f KB) | isim eşlemesi %d | dönemsel %d' % (
    len(raw.encode())/1024, len(gzip.compress(raw.encode(),9))/1024, len(BY), len(ERA)))
