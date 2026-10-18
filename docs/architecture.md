# Mimari

## Employee documents

Employee document metadata is tenant-scoped in PostgreSQL and bytes stay in the
private `employee-documents` bucket. Clients never receive an object path: an
authorized request creates a 60-second signed URL on demand. Replacement keeps
the prior version as `SUPERSEDED`; the maintenance worker emits deduplicated
30/7/1-day and expired alerts only to the owner and currently scoped managers.

## 1. Sistem bağlamı

```text
Next.js Web (Owner / Manager)
             |
             v
     Next.js Route Handlers
             |
             v
Supabase PostgreSQL + Auth + RLS
             ^
             |
Expo Mobile (Employee)
```

Supabase Auth authentication'dan, uygulama ise business authorization'dan
sorumludur. Web ve mobil istemciler domain verilerine Next.js API üzerinden
erişir. Kritik iş kuralları istemciye bırakılmaz.

## 2. Monorepo hedefi

Uygulama aşamasında monorepo aşağıdaki mantıksal bileşenleri taşıyacaktır;
kesin klasör yapısı uygulama planında belirlenecektir:

- Web uygulaması
- Expo mobil uygulaması
- Paylaşılan API/domain contracts
- Paylaşılan validation şemaları
- Veritabanı migration ve yerel Supabase kaynakları
- Test ve tooling yapılandırması

Paylaşılan paketler sunucu secret'larını veya server-only kodu istemci
bundle'larına taşımamalıdır.

## 3. API güven sınırı

- İstemciler Supabase Auth ile oturum açabilir ve access token alabilir.
- Domain request'i Next.js Route Handler'a token ile gönderilir.
- API token'ı doğrular ve kullanıcı kimliğini elde eder.
- Organization membership, employee bağlantısı, rol ve branch yetkileri
  veritabanından yüklenir.
- Request içindeki `organizationId`, `employeeId`, `role` veya `branchId`
  authorization kanıtı sayılmaz.
- API yalnızca türetilen authorization context içindeki kaynaklarda işlem yapar.
- Zod ile bütün untrusted input doğrulanır.
- API güvenli, kararlı hata kodları döndürür; iç hataları ve secret'ları sızdırmaz.

## 4. Veritabanı savunma katmanları

Tenant kapsamındaki ana tablolar doğrudan `organizationId` taşır. Bu alan
client değerinden değil doğrulanmış üyelik ve ilişkilerden belirlenir.

Savunma katmanları:

1. API authentication ve application authorization
2. Organization ve branch kapsamlı sorgular
3. PostgreSQL RLS
4. Composite foreign key ve unique constraint'ler
5. Attendance transaction ve row locking
6. Bir employee için tek aktif session constraint'i
7. Audit log ve güvenlik gözlemleri

Service-role anahtarı genel request yolu olarak kullanılmaz. Gerçekten gerekli
sunucu operasyonlarına dar biçimde ayrılır. Kullanıldığı her sorguda tenant
kapsamı açık olmalı ve bu kod yolları ayrı test edilmelidir.

## 5. Kritik attendance işlemleri

Route Handler aşağıdaki kontrolleri yapar:

1. Authentication
2. Aktif organization membership
3. Employee bağlantısı ve employee durumu
4. Branch assignment ve QR entry point yetkisi
5. Dinamik QR geçerlilik penceresi
6. Idempotency
7. Aktif session ve current state
8. Vardiya eşleştirme ve snapshot
9. Business invariant'ları

Event ekleme, session state güncelleme ve materialized projection değişikliği
tek transaction içinde gerçekleşir. Eşzamanlı istekler session satırı üzerinde
kilit veya sürüm kontrolü kullanır. Uygun transaction sınırı için kontrollü bir
PostgreSQL fonksiyonu/RPC kullanılabilir; işleme çağıran kullanıcı ve tenant
bağlamı yine doğrulanmalıdır.

## 6. RLS sorumluluğu

RLS tek authorization mekanizması değildir. Amaç, yanlışlıkla doğrudan tablo
erişimi veya hatalı sorgu durumunda ikinci bir izolasyon katmanı sağlamaktır.

- Employee politikaları yalnızca kendi employee bağlantısına izin verir.
- Manager politikaları aktif branch assignment kapsamını uygular.
- Owner politikaları organization membership kapsamını uygular.
- Tenant tablolarında başka organizasyonun foreign key'leriyle kayıt
  oluşturulması constraint'lerle engellenir.
- Security-definer fonksiyonlar gerekiyorsa minimum kapsam, sabit `search_path`
  ve açık authorization kontrolleriyle tasarlanır.

## 7. Rate limiting ve idempotency

- Attendance endpoint'leri için kullanıcı ağırlıklı limit uygulanır.
- Başlangıç hedefi kullanıcı başına dakikada 10 attendance request'idir.
- Geçersiz QR denemeleri daha sıkı ve kısa süreli sınırlanır.
- Ortak işyeri Wi-Fi adreslerini etkilememek için IP limiti yalnızca geniş
  saldırı koruması olarak kullanılır.
- QR entry point toplamına düşük limit konmaz; çok sayıda çalışan aynı kodu
  aynı anda tarayabilir.
- Mobil request'ler idempotency key taşır.
- Aynı key ile yinelenen logical işlem ikinci event üretmez.
- V1'de ek Redis servisi zorunlu değildir; sınırlama durumu PostgreSQL tabanlı
  uygulanabilir.

## 8. Scheduled jobs

Eksik çıkış adaylarının tespiti için yaklaşık 15 dakikada bir çalışan,
idempotent bir job bulunur. Job:

- Planlı session için vardiya bitişi + organizasyon eşiğini kontrol eder.
- Plansız session için maksimum açık kalma eşiğini kontrol eder.
- Session'ı otomatik kapatmaz; yalnızca uyarı/projection ve notification üretir.
- Tekrarlı çalışmada yinelenen notification üretmez.

İş mantığı korumalı bir internal job endpoint'i veya eşdeğer server operation
olarak taşınır. Scheduler adapter'ı deployment sağlayıcısına göre seçilir; core
domain belirli bir hosting sağlayıcısına bağlanmaz.

## 9. Güvenli logging

Log'larda aşağıdakiler bulunmaz:

- Parola veya authentication secret
- Access/refresh/session token
- Plaintext QR token veya display credential
- Gereksiz kişisel veri
- Ham sağlık belgesi

Correlation/request ID kullanılabilir. Kullanıcıya dönen hata ile dahili log
detayı birbirinden ayrılır.

## 10. Referans teknoloji sınırları

- Next.js App Router ve Route Handlers
- TypeScript
- Expo ve React Native
- Supabase PostgreSQL/Auth/RLS
- Zod
- Tailwind CSS ve shadcn/ui
- Vitest ve Playwright
- pnpm
- Docker
- GitHub Actions

NestJS, Express, Fastify veya başka bir backend framework somut ve onaylanmış
bir gereksinim olmadan eklenmez.
