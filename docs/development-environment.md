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
pnpm db:verify-clean
pnpm db:test
pnpm check
```

`apps/web/.env.example` ve `apps/mobile/.env.example`, kendi klasörlerinde
`.env.local` adıyla kopyalanır. Yerel `PUBLISHABLE_KEY` değeri
`pnpm exec supabase status -o env` çıktısından alınır. Secret/service-role
anahtarı normal web, mobil veya request authorization yolunda kullanılmaz.

`pnpm db:reset` varsayılan olarak boş bir veritabanı oluşturur; kullanıcı veya
tenant verisi eklemez. İsteğe bağlı demo verileri `supabase/demo/` altında ayrı
tutulur ve normal sıfırlama sırasında yüklenmez.

Geliştirme sunucuları ayrı terminallerde çalıştırılır:

```bash
pnpm dev:web
pnpm dev:mobile
```

Mobil uygulama bağlantıyı açılışta QR kodu veya sunucu adresinden alır;
derleme sırasında `EXPO_PUBLIC_*` sunucu ayarları kullanılmaz. Android
emülatörünün host makineye erişebilmesi için sunucunun bağlantı bildiriminde
uygun erişilebilir adresler yapılandırılmalıdır.

## iOS doğrulama yolu

Windows üzerinde yerel iOS Simulator çalışmaz. Erken geliştirme sırasında
uyumlu Expo Go sürümü bulunan fiziksel iOS cihaz kullanılabilir. Native iOS
build doğrulaması gerektiğinde macOS runner/makine veya EAS Build kullanılacak;
release öncesi gerçek iOS cihaz testi ayrıca zorunlu olacaktır.

## Supabase doğrulaması

Migration'lar `pnpm db:reset` ile sıfırdan tekrar oynatılır; varsayılan seed veri
eklemez. Sıfırlamanın hemen ardından, demo veya başka geliştirme verisi
yüklemeden önce `pnpm db:verify-clean` çalıştırılır. Bu kontrol `auth.users`,
`public.organizations`, `public.organization_memberships`, `public.branches` ve
`public.employees` tablolarının boş olduğunu pgTAP ile doğrular.

Tenant isolation ve constraint testleri `pnpm db:test` ile pgTAP üzerinde
çalışır. `db reset` yalnızca bu repository'nin yerel ve atılabilir verisini
siler; linked/remote projelerde çalıştırılmaz.
