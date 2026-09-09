# Bayrak verisini yeniden üretmek

`js/flags.js` bu betiklerin çıktısıdır: tek bir sprite sayfası (20×14 karo, 96×72 px,
kayıpsız WebP) ve ISO3→ISO2, tarihsel devlet adı → bayrak, döneme bağlı bayrak
tabloları. Toplam 269 bayrak, 147 KB (gzip 109 KB).

Kaynaklar ve lisansları için kökteki `ATTRIBUTION.md` dosyasına bakın; kısaca:
[flag-icons](https://github.com/lipis/flag-icons) (MIT, 246 bayrak),
Wikimedia Commons'tan **yalnızca kamu malı / CC0** tarihsel sancaklar (23) ve
serbest lisanslı hiçbir çizimi bulunamayan 9 sancak için elle çizilmiş yorumlar.

```bash
pip install pillow
npm i -g playwright          # sprite sayfası tarayıcıda çiziliyor
cd tools/flags

# 1) Natural Earth'te geçen ülke kodlarını çıkar, SVG'leri indir
python3 - <<'PY'
import json
d = json.load(open('../ne_50m_admin_0_countries.json'))['features']
cs = set()
for f in d:
    p = f['properties']
    a2 = (p.get('ISO_A2') or '')
    if len(a2) != 2 or a2 == '-9': a2 = (p.get('ISO_A2_EH') or '')   # FR, NO, XK, TW
    if len(a2) == 2 and a2 != '-9': cs.add(a2.lower())
open('list.txt', 'w').write('\n'.join(sorted(cs)))
PY
xargs -a list.txt -P 12 -I{} curl -sSLo "{}.svg" \
  "https://raw.githubusercontent.com/lipis/flag-icons/main/flags/4x3/{}.svg"

# 2) tarihsel sancakları Commons'tan çek (PD/CC0 süzgeciyle)
python3 hist.py            # -> hist/*.png + hist/credits.json

# 3) hepsini topla, sprite'a çiz, paketle
python3 sprite.py          # -> sources.json (269 kaynak, hiçbiri değiştirilmeden)
node render.js             # -> sheet-96.png (1920×1008)
python3 emit.py            # -> ../../js/flags.js
cd ../.. && node build.js  # tek dosyalık sürümü tazele
```

## Neden sprite?

Önce her bayrak ayrı bir SVG data URI olarak gömülüyordu ve dosya boyutunu tutmak
için armalar (900 karakterden uzun çizim öğeleri) ayıklanıyordu. Sonuç kötüydü:
armasını kaybeden Sırbistan, Slovakya, Slovenya, Rusya ve Hırvatistan **aynı** üç
renkli beze dönüşüyordu. Artık çizimler hiç kurcalanmıyor; hepsi tek bir sayfaya
rasterleştiriliyor, oyun da CSS `background-position` ile karoyu kesip alıyor.
Böylece 269 bayrak tek bir ağ isteği ve tek bir doku olarak duruyor.

`hist.py` yalnızca `LicenseShortName` alanı "Public domain", "CC0" ya da
"no restrictions" olan dosyaları kabul eder; CC BY / CC BY-SA olanlar oyunun içinde
atıf gösterilemeyeceği için bilerek elenir. Commons hız sınırına takılmamak için
istekler 12'lik gruplara bölünür ve aralarında bekleme vardır.

Serbest lisanslı çizimi bulunamayan dokuz sancak (Roma, Fransa Krallığı, Babür,
Timur, Lehistan-Litvanya, Prusya, Kartaca, Makedonya, Memlük) `drawn.py` içinde
elle yazılmıştır — çağdaş kaynaklara dayanan yorumlardır, birebir kopya değildir.

## Kontrol

Sprite'ın gerçekten 269 ayrı karo ürettiğini ve iki ülkenin aynı bayrağı
taşımadığını görmek için oyunu açıp konsolda:

```js
const F = AOH.FLAGS, seen = new Map();
for (const c of Object.keys(F.idx)) {
  const css = AOH.Game.flagCSS ? AOH.Game.flagCSS(c) : F.idx[c];
  (seen.get(css) || seen.set(css, []).get(css)).push(c);
}
console.log([...seen.values()].filter(v => v.length > 1));
```

Geriye kalan eşleşmeler gerçekten aynı olan bayraklardır (au=hm, bl=mf=pm=wf, gb=sh).
