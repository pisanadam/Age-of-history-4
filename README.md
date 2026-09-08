# Age of Civilizations — Definitive HTML Edition

**Age of History II: Definitive Edition**'dan ilham alan, sıfırdan yazılmış, tarayıcıda çalışan
sıra tabanlı büyük strateji oyunu. Kurulum yok, derleme yok, bağımlılık yok — `index.html`'i aç, oyna.

> ⚠️ Bu bağımsız bir projedir. Resmî Age of History II / Definitive Edition ile bir bağlantısı yoktur.
> Orijinal oyunun haritası, sanat varlıkları, bayrakları ve kodu telifli olduğu için burada
> **hiçbiri kullanılmamıştır** — dünya, iller, ülkeler, isimler ve bayraklar her oyunda
> prosedürel olarak üretilir.

```
git clone <repo> && cd Age-of-history-4
# 1) doğrudan aç:
xdg-open index.html         # veya dosyaya çift tıkla
# 2) ya da yerel sunucu (önerilen, font/CORS sorunsuz):
npx serve .                 # http://localhost:3000
```

**Tek dosya sürümü:** `dist/age-of-civilizations.html` — CSS ve tüm JS içine gömülü,
~229 KB, tek başına çalışır. Arkadaşına yollamak veya bir yere yüklemek için bunu kullan.
Kaynak dosyaları değiştirdikten sonra `node build.js` ile yeniden üret.

---

## Ne var?

### 🌍 Prosedürel dünya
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
- **4 teknoloji dalı** (İdare, Ekonomi, Askeri, Denizcilik) — kademeli maliyet artışı
- **9 din** + devlet dini, dini dönüşüm, dini birlik ↔ istikrar ilişkisi
- **12 yönetim biçimi**, istikrar, savaş yorgunluğu, huzursuzluk
- Diplomasi: savaş ilanı, barış, ittifak (müttefikler savaşa katılır), hediye, tabiyet, ateşkes, görüş puanı
- **Kurulabilir medeniyetler (formable)**: bölge / kıta / dünya hedeflerini tamamlayınca yeni ad,
  renk, bayrak ve teknoloji bonusu
- 7 farklı **YZ kişiliği** (saldırgan, yayılmacı, tüccar, izolasyoncu…) — sınır analizi, cephe takviyesi,
  fırsatçı saldırı, barış/ittifak kararları
- **9 harita modu**: siyasi, arazi, din, bölge, nüfus, gelişmişlik, ordular, diplomasi, kaynak

### 🧪 Sandbox — Dünya Editörü (`F2`)
6 sekme, tam geri/ileri al desteğiyle (`Ctrl+Z` / `Ctrl+Y`, 40 adımlık geçmiş):

| Sekme | Neler yapabilirsin |
|---|---|
| **Fırça** | Boya · Sil · Damlalık · Bölge doldur · Kıta doldur · Ülke doldur · Arazi · Asker · Din fırçaları; 0–5 halkalık fırça boyutu; hedef ülke seçimi; anında yeni ülke oluşturma; "bu ülkeyi oyna"; deniz illerini boyama anahtarı |
| **İl** | Ad, sahip, arazi, din, nüfus, gelişmişlik, asker, kale, huzursuzluk, kaynak, tek tek yapılar, başkent yap, ortala, sıfırla |
| **Ülke** | Ad, renk seçici, rastgele bayrak, yönetim biçimi, din, YZ kişiliği, altın, istikrar, 4 teknoloji dalı; oynanan ülkeyi değiştir, YZ aç/kapa, başkente git, ülkeyi yok et |
| **İlişki** | İki ülke seç → savaş / barış / ittifak / tabiyet / ilhak; görüş kaydırıcısı (−200…+200); küresel: herkes barışsın, herkes savaşsın, tüm ittifakları boz, ilişkileri rastgele |
| **Dünya** | Rastgele ülkeler kur, her il bağımsız, tüm ülkeleri sil, illeri karıştır; toplu asker/kale/nüfus çarpanı; maks gelişmişlik, huzursuzluğu sıfırla, dinleri eşitle; yıl ve tur uzunluğu; yeni harita üret |
| **Senaryo** | 5 kayıt yuvası (kaydet/yükle/sil), JSON dışa aktar (panoya kopyala veya dosya indir), JSON içe aktar |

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

## Kısayollar

| Tuş | İşlev |
|---|---|
| `Space` | Turu bitir |
| `M` / `1`–`9` | Harita modu |
| `F` | Haritayı ekrana sığdır |
| `C` | Başkente git |
| `W A S D` / oklar / sürükle | Kaydır |
| Tekerlek / `+` `−` | Yakınlaş–uzaklaş |
| `F2` | Sandbox editörü |
| `F3` | Hile menüsü |
| `Ctrl+Z` / `Ctrl+Y` | Sandbox geri / ileri al |
| Sağ tık / `Esc` | Seçimi iptal · menü |

**Ordu göndermek:** kendi ilini seç → *Ordu gönder* → altın çerçeveyle işaretlenen komşu ile tıkla →
asker miktarını kaydır → *Gönder* / *Saldır*.

---

## Proje yapısı

```
index.html          uygulama iskeleti
css/style.css       tüm arayüz teması (koyu + altın, açık/koyu bağımsız, mobil uyumlu)
js/rng.js           deterministik RNG (mulberry32) + sayı/renk yardımcıları
js/data.js          arazi, din, ideoloji, kaynak, yapı, teknoloji, senaryo tabloları + isim üretici
js/mapgen.js        gürültü, kıta maskesi, il büyütmesi, sınır izleme (marching-edge), Chaikin, k-means
js/game.js          durum, ekonomi, savaş, diplomasi, teknoloji, formable, tur döngüsü, kayıt/yükleme
js/ai.js            YZ: cephe analizi, bütçe, savaş kararları, taarruz, takviye, diplomasi
js/render.js        canvas çizimi, kamera, harita modları, ülke sınırları, etiketler, raster önbellek
js/ui.js            HUD, il paneli, yan paneller, girdi, modal, bildirim
js/sandbox.js       dünya editörü (fırça, il, ülke, ilişki, dünya, senaryo) + geri/ileri al
js/cheats.js        hile menüsü + komut konsolu
js/main.js          önyükleme, ana menü, dünya kurulumu, ülke seçimi, oyun sonu
build.js            hepsini tek HTML dosyasına gömen derleyici
dist/               tek dosyalık çıktı
```

Hiçbir dış bağımlılık yok (yalnızca isteğe bağlı Google Fonts; çevrimdışıysa sistem fontlarına düşer).
Tüm dosyalar klasik `<script>` olarak yüklenir, bu yüzden `file://` üzerinden de sorunsuz çalışır.

## Performans

Chromium'da 1600×900, `deviceScaleFactor=1` ile ölçülmüştür:

| Harita | İl | Üretim | 5 tur | Uzak FPS | Yakın FPS |
|---|---|---|---|---|---|
| Normal | 1.026 | ~390 ms | ~66 ms | 61 | 43–61 |
| Büyük | 1.824 | ~490 ms | ~58 ms | 61 | 55+ |
| Devasa | 2.964 | ~815 ms | ~85 ms | 61 | 26–55 |

Uzak plandaki kareler dünyanın önbelleğe alınmış rasterinden çizilir; yakınlaşınca görünür iller
doğrudan çizilir. Ordu rozetleri sahip rengine göre gruplanıp tek `Path2D` ile toplu çizilir.

## Lisans

Kod bu depo altında serbestçe kullanılabilir. Age of History™ ve Age of History II™ adları
Łukasz Jakowski Games'e aittir; bu proje onlarla ilişkili değildir.
