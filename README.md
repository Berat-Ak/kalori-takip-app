# Makro Takip Pro v8

Modüler **Vite + Vanilla ES Modules + Capacitor 8** mimarisiyle yeniden tasarlanmış kalori, makro, plan ve kilo takip uygulaması.

## Özellikler
- **4 Sekmeli Mobil Düzen:** `Günlük` | `Takvim` | `Planlar` | `Profil` (`Ağırlık` + `Beslenme` raporları ve sağ üstte mini `⚙️` Tercihler ekranı)
- **Atletik Koyu & Açık Tema:** Koyu antrasit `#121212`, neon yeşil `#00E676` ve canlı turuncu `#FF5722` (Ayarlar'dan Koyu / Açık / Sistem)
- **İlk Kurulum & Süre Hesaplayıcı:** Boy, kilo, yaş, cinsiyet, aktivite; mezura ölçüsü bilmeyenler için **tahmini vücut tipi seçimi** ve **gün/hafta slider'ı** ile canlı güvenlik rozeti (🟢 İdeal / 🟡 Hızlı / 🔴 Ekstrem)
- **Beslenme Planları:** Dengeli, Yüksek Protein, Düşük Karbonhidrat, Ketojenik (Keto), Akdeniz, Aralıklı Oruç (16:8), Özel Oran — her plan için rehber ve özelleştirilebilir makro yüzdeleri
- **Yenilenen Yemek Ekleme:** Geçmiş arama & favoriler (`0.5x–2x` çarpan), **Barkod okuyucu** (OpenFoodFacts ücretsiz veritabanı + canlı kamera), **Gemini AI fotoğraf & akıllı metin**, 100g etiket, manuel giriş, tarif CRUD (ekleme/silme)
- **Günlük Takip Ekstraları:** Su sayacı, egzersiz / harcanan kalori, dünü kopyalama, istisna günü, offline fotoğraf kuyruğu, yerel bildirim hatırlatıcıları
- **Kayıpsız Migration:** Önceki `makro_takip_master_v7` verileri otomatik olarak v8'e taşınır.

## PC'de Test Etme (Hızlı Önizleme)
Proje klasöründe PowerShell açıp çalıştır:

```powershell
cd C:\Users\Casper\.gemini\antigravity\scratch\makro-takip
npm run dev
```

1. **Bilgisayarda:** Tarayıcıdan `http://localhost:5173` adresini aç. Mobil telefon görünümü için `F12` → sol üstteki telefon/tablet simgesine (`Ctrl+Shift+M`) bas.
2. **Telefonda (APK kurmadan):** Aynı Wi-Fi ağındaysan terminalde çıkan `Network: http://192.168.x.x:5173` adresini telefon tarayıcısında aç.
3. **Production build kontrolü:** `npm run build` (`dist/` klasörüne hatasız derlendiğini doğrular).
4. **Kapatmak için:** Terminalde `Ctrl+C`.

> Not: Bildirimler ve yerel dosya paylaşımı yalnızca APK içinde tam çalışır; arayüz, hesaplamalar, AI Asistan, Akıllı Yemek ve önbellek PC'de birebir test edilebilir.

## Yerel Geliştirme
```bash
npm install
npm run dev
npm run build
```

## GitHub Actions ile Kalıcı İmzalı APK (Önemli)
Her yeni APK güncellemesinde telefonda imza çakışması yaşayıp **verileri kaybetmemek** için bir kez keystore oluşturup GitHub repo **Settings → Secrets and variables → Actions** altına ekle:

```bash
keytool -genkey -v -keystore release.keystore -alias makro -keyalg RSA -keysize 2048 -validity 10000
base64 -w 0 release.keystore
```

Eklenecek Secret isimleri:
- `ANDROID_KEYSTORE_BASE64` (yukarıdaki base64 çıktısı)
- `ANDROID_KEYSTORE_PASSWORD`
- `ANDROID_KEYSTORE_ALIAS` (örn. `makro`)
- `ANDROID_KEY_PASSWORD`

Secret'lar eklenmezse workflow otomatik olarak fallback **debug APK** üretir ve uyarı verir.
