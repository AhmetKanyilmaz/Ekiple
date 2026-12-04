# Ekiple

Küçük işletmeler için açık kaynak, çok kiracılı (multi-tenant) iş gücü ve
personel devam yönetimi platformu. Yönetim paneli Next.js, çalışan uygulaması
Expo/React Native, veri ve kimlik katmanı Supabase PostgreSQL/Auth ile çalışır.

> Proje V1 özelliklerini içerir ve yerel geliştirme/kabul testi için hazırdır.
> Kullanıcı arayüzü Türkçedir; kod ve teknik tanımlayıcılar İngilizcedir.

## Canlı Demo

Canlı demo henüz yayımlanmadı. Bağlantı şablonu: `<DEMO_WEB_URL>`.
Task 8 kabul kontrolleri ve ayrı demo ortamı için dış hesap/dağıtım yetkisi
tamamlanınca doğrulanmış HTTPS adresi ve giriş yönergesi burada yayımlanacak.

Demo, `Demo Kafe Zinciri` adlı sentetik işletmede paylaşılan `OWNER` hesabıyla
ürünü denemek içindir. Sabit sentetik owner e-postası
`owner@workforce-demo.invalid` adresidir; yayımlanmış bir giriş parolası henüz
yoktur. Normal kurulum için bu hesabı kullanmayın.

Demo verisi saatlik olarak sıfırlanır; değişiklikler kalıcı değildir. Başka
ziyaretçiler aynı hesabı ve verileri eşzamanlı kullanabilir. **Gerçek veri girmeyin**;
kişisel bilgi veya gerçek belge yüklemeyin. Reset sırasında kısa süreli bakım ve
yeniden giriş gerekebilir. Demoda yeni şirket kaydı ve gerçek e-posta/SMS/push
teslimatı kapalıdır.

Kendi işletmeniz için [Windows ZIP](#windows-zip-ve-android-apk) ve
[Android APK](#windows-zip-ve-android-apk) sürüm bölümüne bakın. İndirilen self-host
paketi temiz başlar; paylaşılan demo şirketini, verisini veya hesabını içermez.
Demo işletimi için [ayrı operasyon kılavuzu](docs/demo-operations.md) bulunur.

## Windows ZIP ve Android APK

Bu bölüm gelecekteki GitHub Release indirmeleri için ayrılmıştır; Windows paketi
ve APK henüz yayımlanmış veya kabul testinden geçmiş ürünler olarak sunulmaz.
Planlanan varlık adları ve **çalışan indirme bağlantısı olmayan** URL şablonları:

```text
https://github.com/<OWNER>/<REPO>/releases/download/vX.Y.Z/Ekiple-Windows-x64-vX.Y.Z.zip
https://github.com/<OWNER>/<REPO>/releases/download/vX.Y.Z/Ekiple-Android-vX.Y.Z.apk
https://github.com/<OWNER>/<REPO>/releases/download/vX.Y.Z/SHA256SUMS.txt
```

`<OWNER>`, `<REPO>` ve `vX.Y.Z` yayımlanan sürümün gerçek değerleriyle değiştirilecek.
Windows 10/11 x64 için planlanan ZIP, Docker Desktop/WSL2 tabanlı temiz kurulum
yapar; demo seed'i yüklemez. İlk işletme sahibi, kurucunun açacağı tek kullanımlık
kurulum bağlantısıyla kendi şirketini oluşturur. Genel Android APK ise kurulum
QR'ı veya sunucu adresiyle işletmenin kendi sunucusuna bağlanır.
Bu dağıtım, aşağıdaki mevcut kaynak koddan geliştirme kurulumundan ayrıdır.
[Self-hosting kılavuzu](docs/self-hosting.md) mevcut sunucu işletimini anlatır.

## Öne çıkan özellikler

- Şirket sahibinin doğrulanmış e-postasıyla güvenli self-service kayıt ve
  otomatik `OWNER` çalışma alanı kurulumu
- Owner, manager ve employee rolleri; organization ve şube kapsamlı yetki
- Tarihçeli primary/support çalışan–şube ve manager–şube atamaları
- Şablonlu veya ad hoc, gece vardiyası ve toplu vardiya planlama
- Her tarayıcı/tableti QR ekranına dönüştüren tek kullanımlık display pairing
- 60 saniyede yenilenen, 15 saniye toleranslı, HMAC imzalı canlı QR
- Sunucuda atomik attendance state machine: giriş, mola, dönüş ve çıkış
- Vardiyasız çalışmaya açık onay ve yönetici panelinde görünür uyarı
- Eksik çıkış, geç kalma, erken ayrılma, mola aşımı ve şube uyumsuzluğu
- Değişmez önce/sonra kayıtlarıyla düzeltme ve hastalık/mazeret iş akışı
- Canlı operasyon dashboard'u, bildirimler ve güvenli CSV raporları
- Expo mobil uygulamasında QR tarama, vardiya, geçmiş, talep ve profil akışları

## Mimari

```mermaid
flowchart LR
  Mobile[Expo çalışan uygulaması] -->|Bearer token + REST| Next[Next.js Web + Route Handlers]
  Admin[Web yönetim paneli] --> Next
  Display[Tarayıcı / tablet QR ekranı] --> Next
  Next -->|Kullanıcı JWT'si| DB[(Supabase PostgreSQL + RLS)]
  Next -->|Auth hesapları / sınırlı işler| Auth[Supabase Auth]
  Jobs[1 dakikalık bakım workerı] -->|INTERNAL_JOB_SECRET| Next
```

Kritik kurallar Route Handler'da doğrulanır ve transaction/RPC sınırında tekrar
uygulanır. RLS ikinci güvenlik katmanıdır. İstemciden gelen `organizationId`,
rol veya çalışan kimliği yetki kaynağı kabul edilmez. Attendance geçmişindeki
şube session üzerinde snapshot olarak saklanır; sonraki çalışan transferleri
geçmiş raporları değiştirmez.

Ayrıntılar: [architecture](docs/architecture.md),
[authorization](docs/authorization.md), [attendance rules](docs/attendance-rules.md),
[QR security](docs/qr-security.md), [self-hosting](docs/self-hosting.md) ve
[implementation plan](docs/implementation-plan.md).

## Ekran görüntüleri

| Canlı operasyon                                           | Vardiya planlama                                   |
| --------------------------------------------------------- | -------------------------------------------------- |
| ![Canlı operasyon paneli](docs/screenshots/dashboard.png) | ![Vardiya planlama](docs/screenshots/schedule.png) |

| QR giriş noktaları                                         | Devam raporları                                  |
| ---------------------------------------------------------- | ------------------------------------------------ |
| ![QR ekran yönetimi](docs/screenshots/qr-entry-points.png) | ![Devam raporları](docs/screenshots/reports.png) |

Ekran görüntülerini güncellemek için yerel web sunucusu ve seed verisi çalışırken
`pnpm screenshots` komutunu kullanın.

## Gereksinimler

- Node.js 22.20.x
- pnpm 12.5.1 (Corepack ile)
- Docker Desktop
- Android geliştirme için Android SDK/ADB; iOS için fiziksel cihaz/EAS veya macOS

## Yerel kurulum

```bash
corepack enable
pnpm install --frozen-lockfile
pnpm supabase:start
pnpm db:reset
pnpm db:verify-clean
```

Supabase değerlerini görmek için:

```bash
pnpm supabase:status
pnpm exec supabase status -o env
```

`apps/web/.env.example` dosyasını `apps/web/.env.local`,
`apps/mobile/.env.example` dosyasını `apps/mobile/.env.local` olarak kopyalayın.
Yerel `PUBLISHABLE_KEY` ve `SECRET_KEY` değerlerini ilgili alanlara yazın.
Web ortamında `DEMO_MODE=false` bırakın. Varsayılan sıfırlama hiçbir şirket,
kullanıcı veya demo kaydı oluşturmaz; `supabase/demo/seed.sql` yüklenmez.
`QR_SIGNING_SECRET` ile `INTERNAL_JOB_SECRET` için birbirinden farklı, en az 32
karakterlik rastgele değerler kullanın. Gerçek secret'ları commit etmeyin.

```bash
pnpm dev:web
pnpm dev:mobile
```

- Web: `http://127.0.0.1:3000`
- Supabase Studio: `http://127.0.0.1:55323`
- Android Emulator API adresi: `http://10.0.2.2:3000`
- Fiziksel cihaz: bilgisayarın LAN IP adresini kullanır; aynı ağda olmalıdır.

Yeni bir işletme sahibi `http://127.0.0.1:3000/register` adresinden şirket
hesabını oluşturabilir. Yerel geliştirmede e-posta doğrulaması kapalıdır;
yayınlanan ortamda doğrulama ve production SMTP zorunlu tutulmalıdır.

## QR ekranı ve kabul akışı

1. Owner/manager, **QR ekranları** sayfasında giriş noktası için “Ekran bağla”
   seçer.
2. Tek kullanımlık bağlantıyı girişte kullanılacak çevrim içi tarayıcı/tablette
   açar.
3. Ekran, 60 saniyede bir yenilenen QR'ı tam ekran gösterir; özel kiosk cihazı
   gerekmez.
4. Çalışan mobil uygulamada QR'ı tarar. Vardiya yoksa ikinci onaydan sonra giriş
   kabul edilir ve yönetici panelinde “plansız” olarak işaretlenir.

## Bakım görevleri

Bir scheduler aşağıdaki komutu dakikada bir çalıştırmalıdır:

```bash
pnpm jobs:run
```

Bakım komutu vardiya hatırlatmalarını, giriş yapmayanları, eksik çıkışları ve
opsiyonel telefon bildirimlerini işler. Self-host kurulumunda dakikada bir
çalıştırılmalıdır. Windows Task Scheduler ve Docker worker örnekleri için
[self-hosting kılavuzuna](docs/self-hosting.md#one-minute-maintenance-worker)
bakın. Expo kimlik bilgileri yoksa uygulama içi bildirimler çalışmaya devam eder.

Görevler idempotenttir. Eksik çıkış denetimi planlı vardiya bitiminden 2 saat,
plansız girişten 16 saat
sonra açık session'ı uyarı olarak işaretler; sahte çıkış zamanı üretmez.

## Test ve kalite

```bash
pnpm db:test       # pgTAP: RLS, tenant, vardiya, QR, attendance, correction
pnpm check         # format, lint, typecheck, unit test ve production build
pnpm e2e           # Playwright Chromium web kabul testleri
```

Mobil Android bundle smoke testi:

```bash
pnpm --filter @workforce/mobile exec expo export --platform android
```

CI aynı migration/RLS testlerini, kalite kapısını ve Playwright testlerini temiz
ortamda çalıştırır.

## Docker

Web production image'i repository kökünden oluşturulur:

```bash
docker build \
  --build-arg NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co \
  --build-arg NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=your-publishable-key \
  -t calisan-yonetimi-web .
docker run --rm -p 3000:3000 --env-file apps/web/.env.local calisan-yonetimi-web
```

Supabase yerel geliştirmede kendi Docker Compose stack'ini CLI üzerinden
yönetir. Production Supabase, scheduler ve HTTPS sonlandırması deployment
sağlayıcısına özgüdür.

`NEXT_PUBLIC_*` değerleri image build sırasında browser bundle'ına yazıldığı
için production adresi ve publishable key build argümanı olarak verilmelidir.
Secret key hiçbir zaman build argümanı veya image katmanı olarak eklenmemelidir.

## Güvenlik ve veri ilkeleri

- QR pairing token'ı ve display credential'ı plaintext saklanmaz.
- Çalışan aktivasyon QR'ı tek kullanımlık ve sürelidir; yalnız token özeti saklanır.
- Attendance transition'ları yalnız sunucu/RPC tarafından uygulanır.
- Aynı çalışan için birden fazla aktif session veritabanı constraint'iyle engellenir.
- Attendance event ve adjustment kayıtları değişmezdir.
- CSV hücreleri formül enjeksiyonuna karşı nötralize edilir.
- Log ve API hataları secret/PII ayrıntısı döndürmez.

Güvenlik açığı bildirimleri için [SECURITY.md](SECURITY.md), katkı süreci için
[CONTRIBUTING.md](CONTRIBUTING.md) ve davranış kuralları için
[CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md) belgelerine bakın.

## Lisans

[MIT](LICENSE)
