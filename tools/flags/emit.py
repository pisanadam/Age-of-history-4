# -*- coding: utf-8 -*-
import os, sys, json, gzip, re
D = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, D)
from custom import REPLACE, HIST, V, star

G = os.path.join(os.path.dirname(D), 'geo')
flags = json.load(open(os.path.join(D, 'flags.json'), encoding='utf-8'))
flags.update(REPLACE)
flags.update(HIST)

# two more sub-national standards the historical set needs
flags['england'] = (V + '<path fill="#fff" d="M0 0h640v480H0z"/>'
  '<path fill="#ce1124" d="M280 0h80v480h-80zM0 200h640v80H0z"/></svg>')
flags['scotland'] = (V + '<path fill="#0065bd" d="M0 0h640v480H0z"/>'
  '<path stroke="#fff" stroke-width="86" d="M0 0l640 480M640 0L0 480"/></svg>')

# ── ISO3 -> ISO2, and English country name -> ISO2 ──
adm0 = json.load(open(os.path.join(G, 'ne_50m_admin_0_countries.json'), encoding='utf-8'))['features']
a3to2, name2 = {}, {}
for f in adm0:
    p = f['properties']
    a2 = (p.get('ISO_A2') or '').lower()
    if len(a2) != 2: a2 = (p.get('ISO_A2_EH') or '').lower()
    if len(a2) != 2 or a2 == '-9': continue
    if a2 not in flags: continue
    a3 = (p.get('ADM0_A3') or '').upper()
    if a3: a3to2[a3] = a2
    for k in (p.get('NAME'), p.get('NAME_EN'), p.get('ADMIN'), p.get('NAME_LONG'), p.get('FORMAL_EN')):
        if k: name2.setdefault(k.strip(), a2)

# ── historical states: name -> code, optionally limited to a period ──
HIST_MAP = {
  'Ottoman Empire': 'tr',
  'Roman Empire': 'roman', 'Western Roman Empire': 'roman',
  'Eastern Roman Empire': 'byzantine', 'Byzantine Empire': 'byzantine',
  'Holy Roman Empire': 'hre',
  'USSR': 'ussr', 'Soviet Union': 'ussr',
  'Russia': 'ru', 'Russian Empire': 'ru', 'Tsardom of Muscovy': 'ru', 'Kyivan Rus': 'ua',
  'German Empire': 'german_empire', 'Prussia': 'german_empire',
  'Germany': ['german_empire', -4000, 1948],
  'Qing Dynasty': 'qing', 'Manchu Empire': 'qing',
  'France': ['france_royal', -4000, 1788],
  'Papal States': 'papal', 'Venice': 'venice',
  'Mughal Empire': 'mughal', 'Safavid Empire': 'safavid',
  'Umayyad Caliphate': 'caliphate', 'Abbasid Caliphate': 'caliphate',
  'Rashidun Caliphate': 'caliphate', 'Fatimid Caliphate': 'caliphate',
  'Hafsid Caliphate': 'caliphate', 'Caliphate of Córdoba': 'caliphate',
  'United Kingdom of Great Britain and Ireland': 'gb', 'Great Britain': 'gb',
  'England and Ireland': 'gb', 'UK': 'gb', 'England': 'england', 'Scotland': 'scotland',
  'Empire of Japan': 'jp', 'Imperial Japan': 'jp', 'Japan (Warring States)': 'jp',
  'Tokugawa shogunate': 'jp', 'Shogun Japan (Kamakura)': 'jp', 'Imperial Japan (Fujiwara)': 'jp',
  'Austrian Empire': 'at', 'Austro-Hungarian Empire': 'at', 'Austria Hungary': 'at',
  'Imperial Hungary': 'hu', 'Poland-Lithuania': 'pl', 'Poland-Llituania': 'pl',
  'Polish–Lithuanian Commonwealth': 'pl', 'Denmark-Norway': 'dk',
  'Yugoslavia': 'rs', 'Czechoslovakia': 'cz', 'USA': 'us',
  'Persia': 'ir', 'Vice Royalty of New Spain': 'es', 'Vice Royalty of Peru': 'es',
  'Portuguese Guinea': 'pt', 'Zaire': 'cd', 'Ceylon': 'lk', 'Burma': 'mm',
  'Siam': 'th', 'Rattanakosin Kingdom': 'th', 'Ayutthaya': 'th', 'Sukhothai': 'th',
  'Annam': 'vn', 'Đại Việt': 'vn', 'Malaya': 'my', 'Korea': 'kr',
  'Korea, Republic of': 'kr', "Korea, Democratic People's Republic of": 'kp',
  'Tanzania, United Republic of': 'tz', 'Gambia, The': 'gm', 'Swaziland': 'sz',
  'Ming Empire': 'qing', 'Ming Chinese Empire': 'qing', 'Jin Empire': 'qing',
  'Timurid Empire': 'mughal', 'Timurid Emirates': 'mughal', 'Ghaznavid Emirate': 'caliphate',
  'Mamluke Sultanate': 'caliphate', 'Sultanate of Delhi': 'caliphate',
  'Emirate of the White Sheep Turks': 'tr', 'Buwayhid Emirates': 'caliphate',
  'Khiva Khanate': 'uz', 'Quazaq Khanate': 'kz', 'central Asian khanates': 'uz',
}

# every era name that matches a modern country resolves automatically
world = json.load(open(os.path.join(os.path.dirname(D), 'geo', 'world.json'), encoding='utf-8'))
auto = {}
for e in world['eras']:
    for n in e['names']:
        if n in HIST_MAP and not isinstance(HIST_MAP[n], list): continue
        c = name2.get(n)
        if c: auto[n] = c
# period-limited standards live in their own table so the default still applies
# outside the range (France is the royal banner before 1789, the tricolour after)
ERA_MAP = {k: v for k, v in HIST_MAP.items() if isinstance(v, list)}
FLAGOF = dict(auto)
for k, v in HIST_MAP.items():
    if not isinstance(v, list): FLAGOF[k] = v

used = set(FLAGOF.values()) | {v[0] for v in ERA_MAP.values()} | set(a3to2.values())
flags = {k: v for k, v in flags.items() if k in used}

out = {'svg': flags, 'a3': a3to2, 'byName': FLAGOF, 'era': ERA_MAP}
raw = 'AOH.FLAGS=' + json.dumps(out, ensure_ascii=False, separators=(',', ':')) + ';\n'
open(os.path.join(os.path.dirname(os.path.dirname(D)), 'x'), 'w') if False else None
path = '/home/user/Age-of-history-4/js/flags.js'
open(path, 'w', encoding='utf-8').write(raw)
print('flags kept: %d | named states: %d (auto %d + manual %d) | era overrides: %d' % (len(flags), len(FLAGOF), len(auto), len(HIST_MAP), len(ERA_MAP)))
print('js/flags.js: %.0f KB raw, %.0f KB gzip' % (len(raw.encode()) / 1024, len(gzip.compress(raw.encode(), 9)) / 1024))
miss = sorted(used - set(flags))
print('eksik kod:', miss)
