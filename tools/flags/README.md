# Bayrak verisini yeniden üretmek

`js/flags.js` bu betiklerin çıktısıdır: 251 bayrak, ISO3→ISO2 eşlemesi ve tarihsel
devlet adı → bayrak tablosu. Kaynak: [flag-icons](https://github.com/lipis/flag-icons) (MIT).

```bash
pip install numpy pillow
cd tools/flags

# 1) ihtiyaç duyulan ülke kodlarını Natural Earth'ten çıkar, SVG'leri indir
python3 - <<'PY'
import json
d=json.load(open('../ne_50m_admin_0_countries.json'))['features']
cs=set()
for f in d:
    p=f['properties']
    a2=(p.get('ISO_A2') or '')
    if len(a2)!=2: a2=(p.get('ISO_A2_EH') or '')
    if len(a2)==2 and a2!='-9': cs.add(a2.lower())
open('list.txt','w').write('\n'.join(sorted(cs)))
PY
xargs -a list.txt -P 12 -I{} curl -sSLo "{}.svg" \
  "https://raw.githubusercontent.com/lipis/flag-icons/main/flags/4x3/{}.svg"

# 2) küçült ve paketle
python3 pack.py    # SVG'leri sadeleştirir -> flags.json
python3 emit.py    # eşlemeleri ekler -> ../../js/flags.js
```

`pack.py` armaları (900 karakterden uzun çizim öğeleri) atar ama zemini korur.
Zeminiyle birlikte yok olan bayraklar `custom.py` içinde elle yazılmıştır — oradaki
`REPLACE` sözlüğüne ekleme yapabilirsin. `HIST` sözlüğü ise ISO kodu olmayan tarihsel
sancakları (SSCB, Osmanlı, Qing, Bizans, SPQR…) tutar.

Bir bayrağın boş çıkıp çıkmadığını görmek için oyunu açıp konsolda her SVG'yi
bir canvas'a çizip opak piksel sayabilirsin; `emit.py` bunu yapmaz.
