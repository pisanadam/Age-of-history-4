# Gerçek dünya verisini yeniden üretmek

`js/world-data.js` bu betiklerin çıktısıdır. Depoda ham GeoJSON tutulmaz (≈50 MB);
betikler onları indirir. Kaynaklar ve lisansları için kökteki `ATTRIBUTION.md` dosyasına bakın.

```bash
pip install numpy pillow
cd tools

# 1) kaynak verileri indir
B=https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson
curl -sSLO $B/ne_10m_admin_1_states_provinces.geojson
curl -sSLO $B/ne_50m_admin_0_countries.geojson
curl -sSLO $B/ne_50m_geography_regions_polys.geojson
for f in *.geojson; do mv "$f" "${f%.geojson}.json"; done

mkdir -p eras
H=https://raw.githubusercontent.com/aourednik/historical-basemaps/master/geojson
for y in bc2000 bc1000 bc500 bc323 100 500 1000 1279 1492 1600 1715 1815 1880 1914 1938 1945 1960 1994 2010; do
  curl -sSL -o eras/world_$y.geojson $H/world_$y.geojson
done

# 2) rasterleştir ve paketle
python3 provinces.py     # GeoJSON illerini 960x372 hücreli ızgaraya çevirir
python3 eras.py          # her dönem için il -> devlet tablosunu çıkarır
python3 build_world.py   # arazi, nüfus, kodlama -> world.json
python3 borders.py       # gerçek il sınırları (paylaşımlı yaylar) -> borders.json

# 3) sınırları world.json'a göm
python3 - <<'PY2'
import json
w = json.load(open('world.json')); b = json.load(open('borders.json'))
w['bq'] = b['q']; w['arcs'] = b['arcs']; w['arcSides'] = b['arcSides']; w['provRings'] = b['provRings']
json.dump(w, open('world.json', 'w'), ensure_ascii=False, separators=(',', ':'))
PY2

# 4) oyuna tak
{ printf 'AOH.WORLD='; cat world.json; printf ';\n'; } > ../js/world-data.js
cd .. && node build.js   # tek dosyalık sürümü tazele
```

`raster.py` içindeki `W`, `LAT_TOP`, `LAT_BOT` değerleri ızgara çözünürlüğünü belirler.
`W` değerini artırmak daha çok il verir ama oyunun kare hızını düşürür.

Izgara **oynanışı** taşır (komşuluk, deniz illeri, fırça, tıklama ilk tahmini); **görünen
sınır** ise `borders.py`'nin çıkardığı gerçek poligonlardan gelir. İki il arasındaki kenar
bir kez "yay" olarak saklanır, iki il de ona referans verir — bu yüzden sadeleştirme iki
tarafta birebir aynıdır ve aralarında boşluk açılmaz. `TOL_COAST` / `TOL_INNER` değerleri
sadeleştirme toleransını (kıyı ~2,2 km, iç sınır ~5,5 km) belirler; küçültmek dosyayı
büyütür. `CS` mutlaka `world.json`'daki `cs` ile aynı olmalıdır.

`tr_manual.py` tarihsel devlet adlarının Türkçe karşılıklarını tutar; yeni bir ad
çevirmek isterseniz oraya ekleyip `build_world.py`'yi yeniden çalıştırın.
