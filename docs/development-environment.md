# Geliştirme Ortamı

Bu belge Faz 1 sırasında doğrulanan yerel geliştirme araçlarını ve tekrar
üretilebilir başlangıç akışını kaydeder.

## Sabitlenen sürümler

- Node.js: `22.20.0`
- pnpm: `12.5.1`
- Next.js: `16.3.5`
- Expo SDK: `57.0.24`
- TypeScript: `6.0.3`

Node sürümü `.nvmrc` ve `.node-version` ile, pnpm sürümü root `package.json`
ile sabitlenmiştir. `engine-strict=true`, uyumsuz Node sürümüyle kurulumu
engeller.

## Doğrulanan yerel araçlar

- Git `2.49.0.windows.1`
- GitHub CLI kurulu ve oturumu açık
- Docker Engine `29.8.0`
- Docker Compose `5.5.1`
- Android Debug Bridge `35.0.2`
- Android sanal cihazları: `Pixel`, `Pixel_3a`

Docker Desktop Faz 1 doğrulaması sırasında başlatılmış ve engine erişimi test
edilmiştir. Supabase yerel stack'i henüz kurulmamış veya başlatılmamıştır.

`adb.exe` bu makinede aşağıdaki konumda bulunur ancak mevcut shell `PATH`
değerinde değildir:

```text
%LOCALAPPDATA%\Android\Sdk\platform-tools\adb.exe
```

Android komutlarını her shell'de doğrudan kullanmak için bu klasör daha sonra
kullanıcı `PATH` değerine eklenebilir; Faz 1 sırasında sistem ayarı
değiştirilmemiştir.

## İlk kurulum ve doğrulama

```bash
pnpm install --frozen-lockfile
pnpm check
```

Geliştirme sunucuları ayrı terminallerde çalıştırılır:

```bash
pnpm dev:web
pnpm dev:mobile
```

## iOS doğrulama yolu

Windows üzerinde yerel iOS Simulator çalışmaz. Erken geliştirme sırasında
uyumlu Expo Go sürümü bulunan fiziksel iOS cihaz kullanılabilir. Native iOS
build doğrulaması gerektiğinde macOS runner/makine veya EAS Build kullanılacak;
release öncesi gerçek iOS cihaz testi ayrıca zorunlu olacaktır.

## Sonraki altyapı adımı

Supabase CLI proje bağımlılığı olarak eklenecek ve yerel stack Docker üzerinden
başlatılacaktır. Bu işlem business schema ve migration tasarımıyla birlikte,
Faz 2 onayı sonrasında yapılacaktır.
