# -*- coding: utf-8 -*-
"""Wikimedia Commons'tan tarihsel sancaklar — yalnızca Public domain / CC0.

Her anahtar için adaylar sırayla denenir; lisansı kamu malı veya CC0 olmayan
ilk uygun dosya bulunana kadar ilerlenir. CC BY / CC BY-SA dosyalar bilerek
elenir: oyunun içinde atıf gösterilemeyeceği için "tamamen serbest" değiller.
Bulunamayan sancaklar drawn.py içinde elle çizilir.
"""
import json, os, time, urllib.parse, subprocess

D = os.path.dirname(os.path.abspath(__file__))
UA = 'AgeOfCivilizationsHTML/1.0 (open-source hobby game; contact via GitHub)'
OK_LIC = ('public domain', 'cc0', 'no restrictions')

# İlk sıradaki ad şu an kullanılan dosya; sonrakiler yedek adaylar.
WANT = {
 'ussr':         ['Flag of the Soviet Union.svg'],
 'ottoman':      ['Flag of the Ottoman Empire.svg'],
 'german_empire':['Flag of the German Empire.svg'],
 'austria_hu':   ['Flag of the Habsburg Monarchy.svg'],
 'byzantine':    ['Byzantine imperial flag, 14th century, square.svg'],
 'qing':         ['Flag of the Qing dynasty (1889-1912).svg', 'Flag of China (1889-1912).svg'],
 'venice':       ['Flag of Most Serene Republic of Venice.svg'],
 'papal':        ['Flag of the Papal States (1808-1870).svg', 'Flag of the Papal States (1825-1870).svg'],
 'safavid':      ['Flag of Persia (1502-1524).svg', 'Safavid Flag.svg'],
 'abbasid':      ['Black flag.svg', 'Abbasid Banner.svg'],
 'umayyad':      ['White flag 3 to 2.svg', 'Umayyad Flag.svg'],
 'mongol':       ['Flag of the Mongol Empire.svg'],
 'achaemenid':   ['Standard of Cyrus the Great (White).svg', 'Derafsh Shahbaz.svg'],
 'inca':         ['Banner of the Qulla Suyu.svg', 'Flag of the Tawantinsuyu.svg'],
 'teutonic':     ['Flag of the Teutonic Order.svg', 'Banner of the Teutonic Order.svg'],
 'ethiopia_old': ['Flag of Ethiopia (1897-1936).svg'],
 'russia_emp':   ['Flag of the Russian Empire (black-yellow-white).svg', 'Flag of Russia (1858-1883).svg'],
 'ming':         ['Flag of Ming Dynasty.svg', 'Flag of the Ming dynasty.svg', 'Ming dynasty flag.svg'],
 'golden_horde': ['Golden Horde flag.svg', 'Flag of the Golden Horde.svg'],
 'qajar':        ['Flag of Persia (1907-1933).svg', 'State flag of Persia (1907-1933).svg'],
 'gb_eng':       ['Flag of England.svg'],
 'gb_sct':       ['Flag of Scotland.svg'],
 'hre':          ['Flag of the Holy Roman Empire (1200-1350).svg',
                  'Banner of the Holy Roman Emperor (after 1400).svg', 'Reichssturmfahne.svg'],
 # Aşağıdakiler için serbest lisanslı bir çizim bulunamadı; drawn.py devralıyor.
 'roman':        ['Vexilloid of the Roman Empire.svg', 'Vexillum of the Roman Empire.svg'],
 'france_royal': ['Flag of the Kingdom of France (1590-1790).svg', 'Pavillon royal de la France.svg'],
 'mughal':       ['Flag of the Mughal Empire.svg', 'Alam of the Mughal Empire.svg'],
 'timurid':      ['Timurid.svg', 'Flag of the Timurid Empire.svg'],
 'poland_lit':   ['Flag of the Polish-Lithuanian Commonwealth.svg', 'Flag of Poland-Lithuania.svg'],
 'prussia':      ['Flag of Prussia (1892-1918).svg', 'Flag of the Kingdom of Prussia (1803-1892).svg'],
 'carthage':     ['Flag of Carthage.svg', 'Standard of Carthage.svg'],
 'macedon':      ['Vergina Sun.svg', 'Argead Star.svg', 'Flag of Macedon.svg'],
 'mamluk':       ['Flag of the Mamluk Sultanate.svg', 'Mamluk Flag.svg'],
}

def api(titles):
    """Commons hız sınırına takılmamak için küçük gruplar ve bekleme."""
    meta = {}
    for i in range(0, len(titles), 12):
        q = urllib.parse.urlencode({
            'action': 'query', 'titles': '|'.join('File:' + t for t in titles[i:i + 12]),
            'prop': 'imageinfo', 'iiprop': 'url|extmetadata', 'format': 'json'})
        time.sleep(4)
        r = subprocess.run(['curl', '-sSL', '--max-time', '60', '-H', 'User-Agent: ' + UA,
                            'https://commons.wikimedia.org/w/api.php?' + q],
                           capture_output=True, text=True)
        try:
            d = json.loads(r.stdout)
        except Exception as e:
            print('grup %d başarısız: %s | %s' % (i, e, r.stdout[:120])); continue
        for pv in d.get('query', {}).get('pages', {}).values():
            if 'missing' in pv: continue
            ii = pv.get('imageinfo', [{}])[0]
            lic = (ii.get('extmetadata', {}).get('LicenseShortName', {}).get('value') or '').strip()
            meta[pv['title'][5:]] = lic
    return meta

if __name__ == '__main__':
    meta = api([t for v in WANT.values() for t in v])
    picked = {}
    for k, cands in WANT.items():
        for t in cands:
            if t in meta and any(x in meta[t].lower() for x in OK_LIC):
                picked[k] = (t, meta[t]); break
    print('%d/%d sancak PD/CC0 olarak bulundu' % (len(picked), len(WANT)))
    for k, (t, l) in sorted(picked.items()):
        print('  %-14s %-52s %s' % (k, t[:52], l))
    print('drawn.py devralacak:', ', '.join(sorted(set(WANT) - set(picked))) or 'yok')

    os.makedirs(os.path.join(D, 'hist'), exist_ok=True)
    for k, (t, l) in picked.items():
        u = ('https://commons.wikimedia.org/wiki/Special:FilePath/'
             + urllib.parse.quote(t.replace(' ', '_')) + '?width=320')
        time.sleep(1.5)
        subprocess.run(['curl', '-sSL', '--max-time', '60', '-H', 'User-Agent: ' + UA,
                        '-o', os.path.join(D, 'hist', k + '.png'), u], capture_output=True)
    json.dump({k: {'title': t, 'license': l} for k, (t, l) in picked.items()},
              open(os.path.join(D, 'hist', 'credits.json'), 'w', encoding='utf-8'),
              ensure_ascii=False, indent=1)
