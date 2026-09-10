# Age of Civilizations — Definitive HTML Edition

**Age of History II: Definitive Edition**'dan ilham alan, sıfırdan yazılmış, tarayıcıda çalışan
sıra tabanlı büyük strateji oyunu. Kurulum yok, derleme yok, bağımlılık yok — `index.html`'i aç, oyna.

İki dünya modu var:

* **🌍 Gerçek Dünya** — dünyanın gerçek kıyıları, **3.301 gerçek il** (Türkiye'nin 80 ili
  Türkçe adlarıyla) ve **19 tarihsel dönem**; sınırlar MÖ 2000'den 2010'a kadar o çağın
  gerçek haritasından geliyor. Roma MS 100'de Akdeniz'i çeviriyor, Moğollar 1279'da
  Kore'den Macaristan'a uzanıyor, Osmanlı 1600'de üç kıtada.
* **🎲 Prosedürel Dünya** — her seferinde sıfırdan üretilen hayalî bir gezegen; tohum,
  boyut, kara oranı ve kıta sayısı senin elinde.

> ⚠️ Bu bağımsız bir projedir. Resmî Age of History II / Definitive Edition ile bir bağlantısı yoktur.
> Orijinal oyunun haritası, sanat varlıkları, bayrakları ve kodu telifli olduğu için burada
> **hiçbiri kullanılmamıştır**. Gerçek dünya haritası açık veri setlerinden türetilmiştir;
> kaynaklar ve **lisans uyarısı için [`ATTRIBUTION.md`](ATTRIBUTION.md) dosyasını mutlaka okuyun**
> (dönem sınırları GPL-3.0 lisanslı bir veri setinden gelir).

```
git clone <repo> && cd Age-of-history-4
# 1) doğrudan aç:
xdg-open index.html         # veya dosyaya çift tıkla
# 2) ya da yerel sunucu (önerilen, font/CORS sorunsuz):
npx serve .                 # http://localhost:3000
```

**Tek dosya sürümü:** `dist/age-of-civilizations.html` — CSS, tüm JS ve gerçek dünya verisi
içine gömülü, ~1,3 MB (gzip ~717 KB), tek başına çalışır. Arkadaşına yollamak veya bir yere yüklemek için bunu kullan.
Kaynak dosyaları değiştirdikten sonra `node build.js` ile yeniden üret.

---

## Ne var?

### 🌍 Gerçek dünya haritası
- **3.301 il**, Natural Earth idari birimlerinden; her ilin gerçek adı var
  (`name_tr` alanı sayesinde Türkçe: İstanbul, Ağrı, Şırnak, Hakkâri…)
- **Sınırlar gerçek poligonlar**: iki il arasındaki kenar tek bir "yay" olarak saklanır,
  iki il de ona referans verir — sadeleştirme iki tarafta birebir aynı olduğu için
  aralarında boşluk açılmaz, ülke sınırı da ayrıca çizilmez (iki yakası farklı sahibe
  düşen yay zaten ülke sınırıdır). Kıyılar ~2,2 km, iç sınırlar ~5,5 km çözünürlükte;
  eskiden her şey 41 km'lik ızgara hücrelerinin merdiveniydi
- **251 ülke**, gerçek nüfus tahminleri ve BM alt bölgeleri
- Arazi tipleri gerçek coğrafyadan: Himalayalar dağ, Sahra çöl, Sibirya tundra
- **19 tarihsel dönem**, sınırlar `historical-basemaps` veri setinden çoğunluk oyuyla atanır:

  | | | | |
  |---|---|---|---|
  | MÖ 2000 Tunç Çağı | MÖ 1000 Demir Çağı | MÖ 500 Pers | MÖ 323 İskender |
  | MS 100 Roma'nın Zirvesi | 500 Kavimler Göçü | 1000 Orta Çağ | 1279 Moğollar |
  | 1492 Keşifler | 1600 Barut İmparatorlukları | 1715 Mutlakiyet | 1815 Napolyon Sonrası |
  | 1880 Sömürge | 1914 Büyük Savaş | 1938 II. Dünya Savaşı Öncesi | 1945 Soğuk Savaş |
  | 1960 Dekolonizasyon | 1994 Yeni Düzen | 2010 Günümüz | |

- Her dönem kendi teknoloji seviyesi, tur uzunluğu (MÖ 2000'de 25 yıl, 1914'te 1 yıl) ve
  dünya nüfusu ölçeğiyle gelir
- Osmanlı'nın başkenti İstanbul, Roma'nınki Roma, SSCB'ninki Moskova — tanınmış devletlerin
  başkentleri ve renkleri elle ayarlanmıştır
- **Gerçek bayraklar**: 269 bayrak, tek bir sprite sayfasında gömülü. 246 modern bayrak
  [flag-icons](https://github.com/lipis/flag-icons)'tan (MIT) hiç değiştirilmeden alınır;
  SSCB, Osmanlı, Qing, Bizans, Kutsal Roma, Habsburg, Ming, Altın Orda gibi 23 tarihsel
  sancak Wikimedia Commons'ın **kamu malı / CC0** dosyalarından gelir; serbest lisanslı
  çizimi bulunamayan 9 sancak (Roma, Fransa Krallığı, Babür, Timur, Lehistan-Litvanya,
  Prusya, Kartaca, Makedonya, Memlük) elle çizilmiştir. Hiç bayrağı olmamış oluşumlar
  (avcı-toplayıcılar, arkeolojik kültürler) prosedürel bayrak alır. Ayrıntılı liste ve
  lisanslar: `ATTRIBUTION.md`
- **Tarihsel kurulabilir medeniyetler**: veri setindeki her büyük devlet bir hedefe dönüşür —
  MÖ 500'de oynarken Roma İmparatorluğu'nu, 1279'da Osmanlı'yı kurabilirsin

### 🎲 Prosedürel dünya
- fBm gürültü + kıta maskesi ile yükseklik haritası, hedef kara oranına göre deniz seviyesi
- Ağırlıklı bölge büyütmesiyle organik **il** sınırları; köşe yumuşatma (Chaikin) ile el çizimi görünüm
- Kara/deniz illeri, komşuluk grafiği, kıyı tespiti
- Enlem + rutubet + yüksekliğe göre **10 arazi tipi**, kaynaklar, nüfus, bölge (k-means kümeleme) ve kıtalar
- **Tohum (seed)** girerek aynı dünyayı tekrar üretebilirsin — arkadaşınla aynı haritayı oynayın
- Boyutlar: Küçük (~420 il) · Normal (~900) · Büyük (~1600) · Devasa (~2600)

### ⚔️ Oynanış
- **10 senaryo**: Medeniyetin Şafağı (MÖ 3000) → İmparatorluklar → Orta Çağ → Sömürge → Büyük Savaş →
  Modern Dünya → Gelecek → Kaos (her il bağımsız) → Düello (iki süper güç) → Boş Harita
- Sıra tabanlı ordu hareketi ve savaş: saldırı gücü × askeri teknoloji × yönetim biçimi vs.
  arazi savunması × kale seviyesi × savunanın teknolojisi
- Ekonomi: nüfus, gelişmişlik, arazi, kaynak ve **10 yapı** üzerinden gelir; ordu + idare bakımı;
  hazine eksiye düşerse askerler firar eder
- **İl geliştirme**: altın karşılığı gelişmişlik seviyesi (0–10) satın alınır — gelir ve nüfus
  artışı yükselir, maliyet her seviyede artar
- **4 teknoloji dalı** (İdare, Ekonomi, Askeri, Denizcilik) — kademeli maliyet artışı
- **16 gerçek din** (Paganizm, Animizm, Şamanizm, Antik Yakın Doğu, Yahudilik, Zerdüştlük,
  Hristiyanlık, İslam, Hinduizm, Budizm, Konfüçyanizm, Şintoizm, Tengricilik, Afrika
  Gelenekleri, Yerli Amerikan İnançları, Laiklik) + devlet dini, dini dönüşüm,
  dini birlik ↔ istikrar ilişkisi
- **12 yönetim biçimi**, istikrar, savaş yorgunluğu, huzursuzluk
- Diplomasi: savaş ilanı, barış, ittifak (müttefikler savaşa katılır), hediye, tabiyet, ateşkes, görüş puanı
- **Kurulabilir medeniyetler (formable)**: bölge / kıta / dünya hedeflerini tamamlayınca yeni ad,
  renk, bayrak ve teknoloji bonusu
- 7 farklı **YZ kişiliği** (saldırgan, yayılmacı, tüccar, izolasyoncu…). Yapay zekâ her tur
  cephesini okur (hangi ilinde ne kadar düşman ordusu duruyor), **kuşatmalarını birleştirir**
  — bir ili tek başına alamayan komşular birlikte saldırır —, baskı altındaki ilde garnizon
  bırakır, iç bölgedeki yedekleri en yakın sıcak cepheye doğru yürütür, **denizaşırı çıkarma**
  yapar (donanma teknolojisi varsa deniz karesine binip karşı kıyıya iner), altınını asker +
  **il geliştirme** + yapıya çevirir, savaş ilanında düşmanın müttefiklerini ve sınırındaki
  gücünü hesaba katar.

  Eski yapay zekâya karşı aynı dünyada, aynı başlangıçtan 60 tur oynatıldığında toprağını
  **%24 büyütüyor**; eski sürüm aynı sürede yerinde sayıyor (8 tohumun 7'sinde kazanıyor).
- **9 harita modu**: siyasi, arazi, din, bölge, nüfus, gelişmişlik, ordular, diplomasi, kaynak

### 🧪 Sandbox — Dünya Editörü (`F2`)
7 sekme, tam geri/ileri al desteğiyle (`Ctrl+Z` / `Ctrl+Y`, 40 adımlık geçmiş):

| Sekme | Neler yapabilirsin |
|---|---|
| **Fırça** | 11 araç: Boya · Sil · Damlalık · Bölge/Kıta/Ülke doldur · Arazi · Asker · Din · **Çorak** · **Seç**; 0–5 halkalık fırça boyutu; hedef ülke; **il arama** (yazdıkça listeler, tıklayınca oraya uçar); deniz illerini boyama anahtarı |
| **Seçim** | Haritadan topladığın illeri **topluca düzenle**: sahip ata, arazi/din, asker/kale/gelişmişlik ata, nüfusu çarp, yapı ekle-kaldır, çorak yap/kaldır, sahipsizleştir. Seçimi genişlet/daralt/tersine çevir, ülkenin–bölgenin–kıtanın tamamını seç. Seçili illerin sahiplerini tek tuşla **ittifak yap / savaştır / barıştır**. Seçimi **yeni bir devlet olarak serbest bırak** |
| **İl** | Ad, sahip, arazi, din, nüfus, gelişmişlik, asker, kale, huzursuzluk, kaynak, tek tek yapılar, başkent yap, çorak yap, seçime ekle, ortala, sıfırla |
| **Ülke** | **Bayrak tasarımcısı** (16 desen × 3 renk, canlı önizleme, ya da 269 gerçek bayraktan seç), ad, renk, yönetim, din, YZ kişiliği, altın, istikrar, 4 teknoloji dalı; kimliği rastgele üret, illerini seç, oynanan ülkeyi değiştir, YZ aç/kapa, **bölgeyi bağımsız devlet yap**, ülkeyi yok et |
| **İlişki** | İki ülke seç → savaş / barış / ittifak / tabiyet / ilhak; görüş kaydırıcısı (−200…+200); küresel: herkes barışsın, herkes savaşsın, tüm ittifakları boz, ilişkileri rastgele |
| **Dünya** | Rastgele ülkeler kur, her il bağımsız, tüm ülkeleri sil, illeri karıştır; toplu asker/kale/nüfus çarpanı; maks gelişmişlik, huzursuzluğu sıfırla, dinleri eşitle; yıl ve tur uzunluğu; yeni harita üret |
| **Senaryo** | 5 kayıt yuvası (kaydet/yükle/sil), JSON dışa aktar (panoya kopyala veya dosya indir), JSON içe aktar |

#### ➕ Medeniyet oluşturucu
Fırça veya Ülke sekmesindeki **“Medeniyet oluştur…”** tam bir sihirbaz açar: ad, harita rengi,
bayrak tasarımı, yönetim biçimi, din, yapay zekâ kişiliği, teknoloji seviyesi (0–30) ve başlangıç
altını. Kurulduğu anda fırça hedefi o ülkeye geçer, doğrudan haritayı boyamaya başlarsın.

#### 🚩 Bayrak tasarımcısı
16 desen — yatay/dikey ikili, üç bantlı, haç, İskandinav haçı, çapraz haç, köşegen, köşe,
dörtlü, şeritli, çerçeve, üçgen, daire, güneş, hilal — üç renkle birleşiyor. Her desen kutucuğu
kendi renklerinle canlı önizleme gösteriyor. İstersen 269 gerçek bayraktan birini de seçebilirsin.

#### 🪨 Çorak arazi
Bir ili çorak yapınca kimse sahiplenemez, ordular içinden geçemez, gelir ve insan gücü üretmez.
Haritada çapraz taramalı gri olarak çizilir — Sahra'nın ortasını ya da Himalayaları gerçekten
geçilmez yapmak için.

### 💀 Hile Menüsü (`F3`)
6 sekme + komut konsolu:

- **Ekonomi** — Sonsuz Altın · Bakım Yok · Bedava İnşaat · Anında Teknoloji; +1.000 / +10.000 / +100.000 /
  +1 Milyon / +1 Milyar altın; gelir çarpanı (0–50×); tüm illere her yapıyı kur, maks gelişmişlik, nüfus 5×
- **Askeri** — Sonsuz Asker · Tanrı Modu (saldırıda kayıp yok, savunmada yenilmezsin) · Sınırsız Hareket ·
  Maksimum Kale; seçili/başkent/tüm illere asker; savaş gücü çarpanı (0.1–20×);
  hareket haklarını yenile, düşman ordularını yok et, savaştığın herkesi yen
- **Diplomasi** — Herkes Seni Sevsin · Kimse Savaş Açamaz · Her Teklif Kabul;
  tüm savaşları bitir, herkesle ittifak, herkese savaş aç, komşuları tabi kıl, görüşleri ±200;
  hedefli: ilhak et / tabi kıl / yok et / altınını al
- **Dünya** — Huzursuzluk Yok · Nüfus Patlaması · Anında Din Değişimi;
  tüm dünyayı / kıtanı / bölgeni / komşu illeri / sahipsizleri ilhak et; isyan çıkar; oyunu kazan
- **Zaman** — YZ Donduruldu · Pasif YZ; 1/5/10/25/50/100 tur atla; yıl ve tur uzunluğu
- **Meta** — Anında Zafer; teknoloji +1/+5/+10/maks; tüm formable'ları aç; istikrar 100;
  savaş yorgunluğu 0; ülkeyi yeniden adlandır; oyun istatistikleri; konsol çıktısı

Hile aktifken haritanın altında **“HİLELER AKTİF”** filigranı görünür.

#### Komut konsolu
Hile menüsünün altındaki satıra yazılır (`↑`/`↓` ile geçmiş):

```
yardım                      tüm komutları listele
gold 50000                  hazineye altın ekle
tech military 20            tech all 15
troops 500 all              troops 200 cap | troops 100 sel
annex all | neutral | neighbors | <ülke adı>
war all | war Zorinesh      peace all | peace Zorinesh
ally all | ally Zorinesh    op Zorinesh 150
skip 25                     year 1453        ypt 5
stab 90   dev 10   fort 6   pop 3
spawn 8                     playas Zorinesh
god  freeze  infgold  inftroops        (anahtarlar)
win   reset   seed   clear
```

---

## Mobil

Telefon ve tablette tam oynanabilir:

- **İki parmakla sıkıştır** → yakınlaş/uzaklaş · **iki parmakla sürükle** → kaydır
- **Tek parmakla sürükle** → kaydır · **çift dokun** → yakınlaş · **dokun** → il seç
- Paneller, sandbox ve hile menüsü alttan açılan **sayfa (bottom sheet)** olur; tutamaçlı,
  tek elle erişilebilir
- Alt bar tek satır halinde yatay kaydırılır, çentikli ekranlarda güvenli alan boşluğu bırakılır
- Ordu rozetleri ve il adları, il ekranda yeterince yer kaplamıyorsa gizlenir; adlar
  çakışma ızgarasıyla üst üste binmez

## Kısayollar

| Tuş | İşlev |
|---|---|
| `Space` | Turu bitir |
| `M` / `1`–`9` | Harita modu |
| `F` | Haritayı ekrana sığdır |
| `C` | Başkente git |
| `T` | Tam ekran (üst çubuktaki ⛶ düğmesi de aynı işi yapar) |
| `W A S D` / oklar / sürükle | Kaydır |
| Tekerlek / `+` `−` | Yakınlaş–uzaklaş |
| `F2` | Sandbox editörü |
| `F3` | Hile menüsü |
| `Ctrl+Z` / `Ctrl+Y` | Sandbox geri / ileri al |
| Sağ tık / `Esc` | Seçimi iptal · menü |

**Ordu göndermek:** kendi ilini seç → panelin en üstündeki kaydıraçtan kaç asker gideceğini ayarla
(%25 / %50 / %75 / Tümü kısayolları var) → altın çerçeveyle işaretlenen komşu ile tıkla. Askerler o
anda gider, düşman iliyse savaş anında çözülür ve sonuç bildirim olarak düşer. İl hâlâ asker
barındırıyorsa seçili kalır, arka arkaya saldırabilirsin. Savaşta olmadığın bir devletin iline
tıklarsan tek onayla savaş ilan edip saldırırsın.

---

## Proje yapısı

```
index.html          uygulama iskeleti
css/style.css       tüm arayüz teması (koyu + altın, açık/koyu bağımsız, mobil uyumlu)
js/rng.js           deterministik RNG (mulberry32) + sayı/renk yardımcıları
js/flags.js         269 gerçek bayrak (tek sprite) + ülke/dönem eşlemeleri (~109 KB gzip)
js/world-data.js    paketlenmiş gerçek dünya: 3.301 il, gerçek sınır yayları, 19 dönem (~816 KB)
js/worldmap.js      paketi çözer: ızgara + yay topolojisi -> motorun harita yapısı
js/realgame.js      dönem devletlerini kurar: renk, başkent, yönetim, din, tarihsel formable'lar
js/data.js          arazi, din, ideoloji, kaynak, yapı, teknoloji, senaryo tabloları + isim üretici
js/mapgen.js        gürültü, kıta maskesi, il büyütmesi, sınır izleme (marching-edge), Chaikin, k-means
js/game.js          durum, ekonomi, savaş, diplomasi, teknoloji, formable, tur döngüsü, kayıt/yükleme
js/ai.js            YZ: cephe/baskı analizi, cepheye uzaklık haritası, birleşik taarruz,
                    garnizon, yedek sevki, denizaşırı çıkarma, bütçe, savaş/barış, diplomasi
js/render.js        canvas çizimi, kamera, harita modları, ülke sınırları, etiketler, raster önbellek
js/ui.js            HUD, il paneli, yan paneller, girdi, modal, bildirim
js/sandbox.js       dünya editörü (fırça, il, ülke, ilişki, dünya, senaryo) + geri/ileri al
js/cheats.js        hile menüsü + komut konsolu
js/main.js          önyükleme, ana menü, dünya kurulumu, ülke seçimi, oyun sonu
build.js            hepsini tek HTML dosyasına gömen derleyici
dist/               tek dosyalık çıktı
tools/              gerçek dünya verisini üreten Python hattı (bkz. tools/README.md)
tools/borders.py    gerçek il sınırları: paylaşımlı yay topolojisi + sadeleştirme
tools/flags/        bayrak paketleyici (bkz. tools/flags/README.md)
ATTRIBUTION.md      veri kaynakları ve lisanslar — okumadan dağıtmayın
```

Hiçbir dış bağımlılık yok (yalnızca isteğe bağlı Google Fonts; çevrimdışıysa sistem fontlarına düşer).
Tüm dosyalar klasik `<script>` olarak yüklenir, bu yüzden `file://` üzerinden de sorunsuz çalışır.

## Performans

Chromium'da 1600×900, `deviceScaleFactor=1` ile ölçülmüştür:

| Harita | İl | Kurulum | 5 tur (mantık) | Tur sonrası kare | FPS |
|---|---|---|---|---|---|
| Gerçek Dünya | 3.701 | ~290 ms | ~172 ms | 178 ms (önce 396) | 61 her seviyede |
| Prosedürel Normal | 1.026 | ~360 ms | ~40 ms | 76 ms (önce 189) | 61 her seviyede |
| Prosedürel Devasa | 2.964 | ~650 ms | ~124 ms | 151 ms (önce 416) | 61 her seviyede |

Yakınlaşmışken tur sonu kareleri **11–21 ms**'ye iner: değişen illerin dikdörtgenleri
tutulduğu için, ekranda görünmeyen bir cephedeki savaş rasteri yeniden kurdurmaz.
Retina/telefon ekranında (dpr 2) tur sonrası kare ~230 ms, kaydırma 61 fps.

Her kare, görünen alanı + %45 pay kapsayan önbelleğe alınmış bir rasterden tek `drawImage`
ile çizilir; kaydırma ve yakınlaştırma binlerce il yolunu yeniden çizmez. Raster **ekranın
kendi çözünürlüğünde** (dpr) tutulur ve tam piksel hizasında kopyalanır: hiç yeniden
örnekleme olmadığı için il hatları çizildiği keskinlikte kalır — kenar enerjisi ölçümünde
%32 artış. Piksel bütçesi önce keskinliğe gider; raster fazla büyükse çözünürlük değil
kaydırma payı kısılır. Yakınlaştırma sırasında ölçek tutmadığı sürece esnetilmiş kopya
kullanılır (her karede yeniden kurmak hareketi takardı), kamera 150 ms durunca keskin
sürüm geri gelir. Ordu rozetleri
sahip rengine göre gruplanıp toplu `Path2D` ile basılır ve 420 ile sınırlanır.

Raster yeniden kurulurken **sahiplikten bağımsız olan katmanlar ayrı tutulur**: okyanus +
kara kütlesinin gölgesi bir katmanda, il sınırları başka bir katmanda önbelleğe alınır.
Bir tur bittiğinde yalnızca il dolguları ve ülke sınırları yeniden çizilir; gölgenin
bulanıklığı (tek başına yeniden kurulumun ~%40'ı) ve 326 bin parçalık sınır çizgisi
hazır dokudan geri basılır. Katmanlar birebir aynı ölçek ve konumda geri konur (zemin
opak bir kopya, sınırlar saydam bir bindirme) ve sonuç tam çizimle **piksel piksel
aynıdır** — 1600×900 ekran görüntüsü karşılaştırmasında fark 0 pikseldir.

Ülke sınırı gerçek sınır yaylarından geliyor: iki yakası farklı sahibe düşen yaylar uç
uca eklenip tek çizgi olarak çiziliyor. Bu çizgi ekranda 2–3 piksellik bir bant olduğu
için yarım pikselden yakın noktaları atılıyor (yakınlaşınca detay geri geliyor) — kıyının
tam çözünürlüğünü üç kez çizmek tur sonrası kareyi 295 ms yapıyordu, 173 ms'ye indi.
Sahiplik değişince yalnızca toprak kazanan/kaybeden devletlerin sınırı yeniden kuruluyor;
kalanlar önbellekteki yolu koruyor. Ayrıca değişen her ilin dikdörtgeni tutulur:
hiçbiri rasterin kapsadığı alana değmiyorsa kare hiç yeniden kurulmaz — dünyanın öbür
ucundaki savaş, kendi sınırına yakınlaşmış oyuncuya hiçbir şeye mal olmaz. Bu bir yama
değil: ya tam çizim yapılır ya da hiç, dolayısıyla sonuç yine birebir aynı. Rasterin *değişen kısmını* yamamak da denendi
ama tam çizimle asla birebir örtüşmedi (küçük bir il için ~277 piksel sapma), bu yüzden
geri alındı: sessizce kayan bir harita, yavaş bir haritadan kötüdür.

## Lisans

Kod bu depo altında serbestçe kullanılabilir. **Ancak gerçek dünya dönem sınırları GPL-3.0
lisanslı bir veri setinden türetilmiştir** — dağıtmadan önce [`ATTRIBUTION.md`](ATTRIBUTION.md)
dosyasındaki uyarıyı okuyun; orada bu modu kaldırma seçeneği de anlatılıyor.

Age of History™ ve Age of History II™ adları Łukasz Jakowski Games'e aittir; bu proje
onlarla ilişkili değildir.
