# Veri Kaynakları ve Lisanslar

Oyunun **Gerçek Dünya** modu iki açık veri setinden türetilmiştir. Ham dosyalar bu depoda
tutulmaz; `tools/` altındaki betikler onları indirip `js/world-data.js` içindeki sıkıştırılmış
tabloyu üretir.

---

## 1. Natural Earth — iller, ülkeler, coğrafi bölgeler

* `ne_10m_admin_1_states_provinces` → oyundaki 3.301 il (ad, Türkçe ad, ülke, alan)
* `ne_50m_admin_0_countries` → ülke adları, nüfus tahminleri, BM alt bölgeleri
* `ne_50m_geography_regions_polys` → gerçek dağ sıraları, çöller, tundra, ovalar (arazi tipleri)

**Lisans: kamu malı (public domain).** Natural Earth verisi üzerinde hiçbir kısıtlama yoktur;
atıf zorunlu değildir ama burada teşekkürle belirtiyoruz.
<https://www.naturalearthdata.com/> · <https://github.com/nvkelso/natural-earth-vector>

## 2. Bayraklar — flag-icons + Wikimedia Commons (yalnızca serbest lisanslar)

Oyundaki 269 bayrağın tamamı, kullanımı üzerinde hiçbir kısıtlama olmayan kaynaklardan
gelir. Hepsi tek bir sprite sayfasına (20×14 karo, 96×72 px, kayıpsız WebP) rasterleştirilip
`js/flags.js` içine gömülür; üretim adımları `tools/flags/README.md` dosyasındadır.

### 2.1 Modern ülke bayrakları — 246 adet

[lipis/flag-icons](https://github.com/lipis/flag-icons) deposunun 4×3 SVG'leri.
**Lisans: MIT** — kullanımı serbest, telif notunu korumak yeterli.

Çizimler **hiç değiştirilmeden** kullanılır. Daha önce dosya boyutu için armalar
ayıklanıyordu; bu, armasını kaybeden Sırbistan, Slovakya, Slovenya, Rusya ve
Hırvatistan'ı aynı üç renkli beze çeviriyordu. Sprite yöntemi bu ödünü ortadan kaldırdı.

### 2.2 Tarihsel sancaklar — 23 adet

Wikimedia Commons'tan, **yalnızca kamu malı (public domain) veya CC0** dosyalar.
CC BY / CC BY-SA olanlar oyunun içinde atıf gösterilemeyeceği için bilerek elenmiştir
(`tools/flags/hist.py` bu süzgeci uygular; liste `tools/flags/hist/credits.json`).

| Devlet | Kod | Commons dosyası | Lisans |
|---|---|---|---|
| Abbasiler | `abbasid` | Black flag.svg | Public domain |
| Ahamenişler | `achaemenid` | Standard of Cyrus the Great (White).svg | Public domain |
| Alman İmparatorluğu | `german_empire` | Flag of the German Empire.svg | Public domain |
| Altın Orda | `golden_horde` | Golden Horde flag.svg | CC0 |
| Avusturya-Macaristan | `austria_hu` | Flag of the Habsburg Monarchy.svg | Public domain |
| Bizans | `byzantine` | Byzantine imperial flag, 14th century, square.svg | Public domain |
| Emeviler | `umayyad` | White flag 3 to 2.svg | Public domain |
| Habeşistan | `ethiopia_old` | Flag of Ethiopia (1897-1936).svg | Public domain |
| Kaçar İran | `qajar` | Flag of Persia (1907-1933).svg | Public domain |
| Kutsal Roma İmparatorluğu | `hre` | Flag of the Holy Roman Empire (1200-1350).svg | Public domain |
| Ming Hanedanı | `ming` | Flag of Ming Dynasty.svg | Public domain |
| Moğol İmparatorluğu | `mongol` | Flag of the Mongol Empire.svg | Public domain |
| Osmanlı İmparatorluğu | `ottoman` | Flag of the Ottoman Empire.svg | Public domain |
| Papalık Devleti | `papal` | Flag of the Papal States (1808-1870).svg | Public domain |
| Qing Hanedanı | `qing` | Flag of the Qing dynasty (1889-1912).svg | CC0 |
| Rus İmparatorluğu | `russia_emp` | Flag of the Russian Empire (black-yellow-white).svg | Public domain |
| SSCB | `ussr` | Flag of the Soviet Union.svg | Public domain |
| Safeviler | `safavid` | Flag of Persia (1502-1524).svg | Public domain |
| Töton Şövalyeleri | `teutonic` | Flag of the Teutonic Order.svg | Public domain |
| Venedik Cumhuriyeti | `venice` | Flag of Most Serene Republic of Venice.svg | Public domain |
| İngiltere | `gb_eng` | Flag of England.svg | Public domain |
| İnka İmparatorluğu | `inca` | Banner of the Qulla Suyu.svg | Public domain |
| İskoçya | `gb_sct` | Flag of Scotland.svg | Public domain |

### 2.3 Elle çizilen yorumlar — 9 adet

Serbest lisanslı hiçbir çizimi bulunamayan sancaklar `tools/flags/drawn.py` içinde bu
proje için yazılmıştır: **Roma** (SPQR vexillum okuması), **Fransa Krallığı** (altın
zambaklar), **Babür İmparatorluğu**, **Timur İmparatorluğu**, **Lehistan-Litvanya**,
**Prusya**, **Kartaca** (Tanit sembolü), **Makedonya** (Vergina güneşi) ve **Memlük
Sultanlığı**. Bunlar çağdaş kaynaklara dayanan **yorumlardır**, birebir rekonstrüksiyon
değildir; Roma gibi bazı devletler zaten modern anlamda ulusal bayrak taşımamıştır.

### 2.4 Prosedürel bayraklar

Bir bayrağı olmamış oluşumlar (avcı-toplayıcı gruplar, arkeolojik kültürler, küçük
tarihsel beylikler) ve oyuncunun kurduğu yeni devletler için oyun kendi bayrağını çizer:
16 desen (üç renkli, haçlı, hilalli, yıldızlı…) adın karmasıyla seçilir.

## 3. historical-basemaps — dönem sınırları

19 tarihsel dönemin (MÖ 2000 → 2010) devlet sınırları
[aourednik/historical-basemaps](https://github.com/aourednik/historical-basemaps)
veri setinden alınmıştır. Her il, o yılın haritasında hangi devletin poligonuna düşüyorsa
ona atanır (çoğunluk oyu ile).

> ### ⚠️ Lisans uyarısı — okumadan geçmeyin
> **historical-basemaps deposu GNU GPL-3.0 ile lisanslıdır.** Bu, ondan türetilen verinin
> de GPL-3.0 kapsamında olması gerektiği anlamına gelir. `js/world-data.js` dosyasındaki
> dönem sınırı tabloları bu verinin türevidir.
>
> Pratikte seçenekleriniz:
> 1. **Depoyu GPL-3.0 yapın** — en temiz yol; oyunun geri kalanı zaten özgürce kullanılabilir.
> 2. **Gerçek Dünya modunu kaldırın** — `js/world-data.js`, `js/worldmap.js`, `js/realgame.js`
>    silinir ve menüden mod seçici çıkarılırsa geriye tamamen prosedürel, bağımsız bir oyun kalır.
> 3. **Sınır verisini kendiniz üretin veya izin alın.**
>
> Bu karar sizin; ben veriyi kaldırmadım ama durumu net olarak belirtmek zorundayım.

Sınır verisi tarihsel bir yorumdur ve tartışmalı bölgelerde kesin doğruluk iddia etmez;
veri setinin kendi `BORDERPRECISION` alanı da bunu kabul eder.

---

## Oyunun kendi ürettikleri (veri setlerinden gelmez)

Aşağıdakiler tarihsel kayıt değil, oynanabilirlik için üretilmiş **yaklaşımlardır**:

* **Din dağılımı** — gerçek dinlerin gerçek adlarıyla, ama il verisinden değil; BM alt bölgesi,
  koordinat ve yıla bakan kurallardan hesaplanır (ör. 640 sonrası Batı Asya → İslam, 380 öncesi
  Avrupa → Paganizm, 650 öncesi İran → Zerdüştlük). Dönüşümler gerçekte onlarca yıla yayılır;
  buradaki tarihler keskin eşiklerdir.
* **Kaynaklar** — bir avuç gerçek bölge (Basra Körfezi petrolü, Güney Afrika altını, Baharat
  Adaları…) dışında arazi tipine göre dağıtılır.
* **Nüfus** — günümüz ülke nüfusu illere alana göre bölünür, sonra o dönemin dünya nüfusu
  oranıyla ölçeklenir (MÖ 2000 için ×0,004; 2010 için ×1,0).
* **Yönetim biçimleri** — döneme uygun bir havuzdan seçilir; SSCB, Nazi Almanyası, ABD,
  Osmanlı gibi tanınmış devletler için elle düzeltilmiştir.
* **Ordu, kale, gelişmişlik, teknoloji** — tamamen oyun dengesi için üretilir.
* **Bayraklar** — gerçek devletler için gerçek bayraklar kullanılır (yukarıya bakın);
  bayrağı olmayan oluşumlar ve oyuncunun kurduğu devletler için prosedürel çizilir.
* **Antarktika** haritada yoktur (grid −56° enlemde biter).
