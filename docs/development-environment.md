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
edilmiştir. Supabase yerel stack'i bu repository için `55320`–`55329` port
aralığında çalışır. Varsayılan port aralığı başka yerel projelerle çakışmaması
için kullanılmaz.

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
pnpm supabase:start
pnpm db:reset
pnpm db:test
pnpm check
```

`apps/web/.env.example` ve `apps/mobile/.env.example`, kendi klasörlerinde
`.env.local` adıyla kopyalanır. Yerel `PUBLISHABLE_KEY` değeri
`pnpm exec supabase status -o env` çıktısından alınır. Secret/service-role
anahtarı normal web, mobil veya request authorization yolunda kullanılmaz.

Sentetik yerel demo hesabı:

- E-posta: `owner@demo.local`
- Parola: `CalisanDemo!2026`

Bu bilgiler yalnızca yerel seed içindir ve deploy edilen ortamlarda kullanılmaz.

Geliştirme sunucuları ayrı terminallerde çalıştırılır:

```bash
pnpm dev:web
pnpm dev:mobile
```

Android Emulator içinden host makineye erişirken `.env.local` içindeki Expo
URL'lerinde `127.0.0.1` yerine `10.0.2.2` kullanılır:

```dotenv
EXPO_PUBLIC_SUPABASE_URL=http://10.0.2.2:55321
EXPO_PUBLIC_API_URL=http://10.0.2.2:3000
```

## iOS doğrulama yolu

Windows üzerinde yerel iOS Simulator çalışmaz. Erken geliştirme sırasında
uyumlu Expo Go sürümü bulunan fiziksel iOS cihaz kullanılabilir. Native iOS
build doğrulaması gerektiğinde macOS runner/makine veya EAS Build kullanılacak;
release öncesi gerçek iOS cihaz testi ayrıca zorunlu olacaktır.

## Supabase doğrulaması

Migration'lar ve sentetik seed `pnpm db:reset` ile sıfırdan tekrar oynatılır.
Tenant isolation ve constraint testleri `pnpm db:test` ile pgTAP üzerinde
çalışır. `db reset` yalnızca bu repository'nin yerel ve atılabilir verisini
siler; linked/remote projelerde çalıştırılmaz.
