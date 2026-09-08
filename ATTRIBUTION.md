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

## 2. flag-icons — gerçek bayraklar

Modern ülke bayrakları [lipis/flag-icons](https://github.com/lipis/flag-icons) deposundan
alınmıştır. **Lisans: MIT** — kullanımı serbest, telif notunu korumak yeterli.

SVG'ler oyuna gömülmeden önce küçültülür; armalar gibi çok karmaşık çizimler atılır
(bayrağın zemini ve şerit düzeni korunur). Zemini de kaybolan ~25 bayrak
`tools/flags/custom.py` içinde elle yeniden çizilmiştir.

ISO kodu olmayan tarihsel sancaklar (SSCB, Alman İmparatorluğu, Qing, Bizans, Kutsal Roma,
Venedik, Papalık, Babür, Safevi, Halifelik, Roma vexillumu, Fransa'nın kraliyet zambakları)
tamamen bu proje için çizilmiştir; tarihsel birer **yorumdur**, kesin rekonstrüksiyon değildir.

Hiç bayrağı olmamış oluşumlar (avcı-toplayıcı gruplar, Moğol İmparatorluğu, arkeolojik
kültürler) için oyun kendi prosedürel bayrağını üretir.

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

* **Din dağılımı** — bölge + yıl kurallarına göre hesaplanır (ör. 640 sonrası Batı Asya → Hilal İnancı).
* **Kaynaklar** — bir avuç gerçek bölge (Basra Körfezi petrolü, Güney Afrika altını, Baharat
  Adaları…) dışında arazi tipine göre dağıtılır.
* **Nüfus** — günümüz ülke nüfusu illere alana göre bölünür, sonra o dönemin dünya nüfusu
  oranıyla ölçeklenir (MÖ 2000 için ×0,004; 2010 için ×1,0).
* **Yönetim biçimleri** — döneme uygun bir havuzdan seçilir; SSCB, Nazi Almanyası, ABD,
  Osmanlı gibi tanınmış devletler için elle düzeltilmiştir.
* **Ordu, kale, gelişmişlik, teknoloji** — tamamen oyun dengesi için üretilir.
* **Bayraklar** — prosedürel olarak çizilir; gerçek tarihsel bayraklar değildir.
* **Antarktika** haritada yoktur (grid −56° enlemde biter).
