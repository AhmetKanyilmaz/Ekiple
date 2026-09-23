# V1 Uygulama Planı

## 1. Amaç ve durum

Bu belge, kabul edilmiş ürün ve mimari kararlarını küçük, test edilebilir ve
review edilebilir geliştirme fazlarına böler. Bu planın hazırlanması uygulama
implementasyonunu başlatmaz.

Mevcut durum:

- Workspace yalnızca `docs/` içermektedir.
- Git repository henüz başlatılmamıştır.
- Application scaffold ve dependency bulunmamaktadır.
- Database migration veya Supabase projesi oluşturulmamıştır.
- `pnpm` mevcut değildir; Corepack mevcuttur.
- Docker CLI/Compose mevcuttur fakat Docker engine çalışmamaktadır.
- Git ve authenticated GitHub CLI mevcuttur.
- Android SDK ve Java mevcuttur; Android komutlarının PATH yapılandırması
  doğrulanmalıdır.
- Windows ortamında yerel iOS Simulator kullanılamaz.

İlk uygulama değişikliği ancak ayrıca onaylandıktan sonra yapılmalıdır.

## 2. Uygulama ilkeleri

Her dikey özellik şu döngüyü izler:

```text
Requirements
  -> Design/ADR
  -> Test cases
  -> Minimal implementation
  -> Automated verification
  -> Manual verification
  -> Review
```

Genel kurallar:

- Ana branch sürekli çalışabilir durumda kalır.
- Büyük toplu kod üretimi yapılmaz.
- Her PR tek bir anlaşılır amaç taşır.
- Kritik business rule önce test vakasına dönüştürülür.
- Migration ileri yönlü ve review edilebilir olur.
- Tenant isolation her tenant özelliğinde tekrar test edilir.
- User-facing bütün metinler Türkçedir.
- Kod, schema ve teknik identifier'lar İngilizcedir.
- Feature tamamlanmadan authorization, audit ve hata davranışı değerlendirilir.
- Secret hiçbir zaman repository'ye eklenmez.

## 3. Faz bağımlılıkları

```text
Faz 0: Karar ve güvenlik tabanı
  -> Faz 1: Repository ve tooling
    -> Faz 2: Supabase/Auth/tenant çekirdeği
      -> Faz 3: Organization, branch ve employee
        -> Faz 4: Shift planlama
          -> Faz 5: Dinamik QR ve display pairing
            -> Faz 6: Attendance state machine
              -> Faz 7: Correction ve absence workflow
                -> Faz 8: Dashboard, rapor ve notification
                  -> Faz 9: Mobile employee deneyimi
                    -> Faz 10: Güvenlik, demo ve release hazırlığı
```

Web ve mobil shell Faz 1'de birlikte oluşturulur; business ekranları ilgili
dikey fazlarda eklenir.

## 4. Faz 0 — Uygulama öncesi karar tabanı

### Hedef

Kod yazılmadan önce implementasyonu etkileyen kuralları test edilebilir
sözleşmelere dönüştürmek.

### İş paketleri

1. Mevcut dokümanlar için tutarlılık review'u
2. Role/permission matrisi
3. Attendance transition tablosu
4. Tenant veri sözlüğü
5. Stable API error-code kataloğu
6. Threat model
7. İlk ADR seti
8. Deployment-independent scheduler sözleşmesi

### Threat model kapsamı

- Cross-tenant IDOR
- Manager branch privilege escalation
- Client-supplied identity/role manipulation
- Service-role misuse
- QR relay/replay ve revoked display credentials
- Duplicate/concurrent attendance operations
- CSV formula injection
- Secret ve kişisel veri logging
- Owner self-correction abuse

### Çıkış kriteri

- Bütün kritik invariant'lar en az bir test vakasıyla eşleştirilmiş olmalı.
- Permission matrisi owner/manager/employee ve özel durumları kapsamalı.
- Uygulamaya başlamayı engelleyen açık domain sorusu kalmamalı.

## 5. Faz 1 — Repository ve tooling temeli

### Hedef

Her iki istemcinin ve ortak paketlerin çalıştığı minimum monorepo oluşturmak.

### Ön kontroller

1. Güncel resmi Next.js, Expo, Supabase, Vitest ve Playwright dokümantasyonunu
   doğrula.
2. Uyumlu Node ve pnpm sürümlerini seç ve pinle.
3. Docker Desktop engine'i çalıştır ve erişimi doğrula.
4. Android SDK/ADB PATH durumunu doğrula.
5. iOS doğrulaması için physical device/EAS/macOS yolunu belgeye yaz.

### Planlanan repository bileşenleri

- `apps/web`: Next.js App Router
- `apps/mobile`: Expo React Native
- `packages/contracts`: API/domain contracts ve Zod şemaları
- `packages/config`: paylaşılan TypeScript/lint ayarları
- `supabase`: config, migrations, seed ve database tests
- `docs`: mevcut tasarım belgeleri

Kesin isimler scaffold öncesi güncel tooling kısıtlarıyla doğrulanır.

### Temel dosyalar

- Root package manifest ve pnpm workspace tanımı
- Pinned package-manager alanı
- Node version/engine tanımı
- `.gitignore`
- `.env.example`
- Root development commands
- License ve contribution taslağı
- CI başlangıç workflow'u

### Test/verification

- Clean install başarılı
- Web development server açılıyor
- Expo development server açılıyor
- Typecheck/lint/unit placeholder suite başarılı
- Secret dosyaları Git'e dahil değil
- CI aynı kontrolleri temiz ortamda çalıştırıyor

### Çıkış kriteri

Monorepo business logic olmadan çalışır ve yeni bir geliştirici belgelenmiş tek
akışla development ortamını açabilir.

## 6. Faz 2 — Supabase, Auth ve tenant çekirdeği

### Hedef

Authentication ile organization isolation temelini business modüllerinden önce
kurmak.

### İlk schema dilimi

- User profile bağlantısı
- Organization
- OrganizationMembership
- Role ve membership status
- Organization timezone/settings
- Temel audit altyapısı

### API dilimi

- Doğrulanmış e-posta ile owner self-registration ve atomik organization
  bootstrap
- Session doğrulama helper'ı
- Authorization context loader
- Standard success/error response convention
- Request/correlation ID
- Zod input validation
- Güvenli error mapping

### RLS ve constraint testleri

- Organization A, Organization B'yi okuyamaz.
- Bir user V1'de ikinci aktif organization membership oluşturamaz.
- Client farklı `organizationId` göndererek scope genişletemez.
- Pasif membership business API'ye erişemez.
- Service-role olmayan request RLS'yi atlayamaz.
- Doğrulanmamış kullanıcı organization oluşturamaz.
- Mevcut aktif/bekleyen membership ikinci tenant oluşturamaz.

### Seed

Sentetik demo organization, owner ve temel organization settings. Gerçek kişi
ve secret kullanılmaz.

### Çıkış kriteri

Web ve mobil authentication yapabilir; protected API tenant context'i güvenli
biçimde üretir. Henüz attendance özelliği bulunmaz.

## 7. Faz 3 — Branch, employee ve tarihçeli assignments

Bu faz küçük PR'lara bölünür.

### 3.1 Branch yönetimi

- Branch create/read/update/deactivate
- Owner ve manager visibility kuralları
- Pasif branch davranışı
- Türkçe form validation ve empty states

### 3.2 Employee profili ve davet

- Employee create
- Tek kullanımlık aktivasyon QR'ı ve mobil şifre oluşturma
- Token hashing, expiry, revocation ve replay koruması
- Pending activation state
- Employee number uniqueness
- Owner ve primary-manager kapsamı
- Pasif employee'in read-only mobil erişimi

### 3.3 EmployeeBranchAssignment

- Primary/support assignment
- Bir aktif primary constraint'i
- Geçici başlangıç/bitiş tarihleri
- Kalıcı transfer akışı
- Geçmiş atama görünümü

### 3.4 ManagerBranchAssignment

- Owner tarafından tarihçeli yetki verme/bitirme
- Birden fazla branch desteği
- Yetki bittiğinde açık session ile erişim reddi
- Manager self-assignment engeli

### Testler

- Cross-tenant ve cross-branch erişim
- Tarih aralığı sınırları
- Birden fazla primary assignment rejection
- Pasif employee attendance authorization rejection
- Role değişiminin employee geçmişini değiştirmemesi
- Davet token/secret'ın loglanmaması

### Çıkış kriteri

Owner organization personel yapısını kurabilir; manager yalnızca yetkili
branch'inde çalışabilir; employee güvenli davetle hesabını aktifleştirebilir.

## 8. Faz 4 — Shift planlama

### 4.1 ShiftTemplate

- Organization-wide template: owner yönetimi
- Branch-specific template: yetkili manager yönetimi
- Overnight, break ve tolerance alanları
- Deactivation; hard delete yok

### 4.2 ShiftAssignment

- Template'ten veya ad hoc oluşturma
- Plan snapshot
- Açık branch seçimi
- Aynı gün birden fazla non-overlapping shift
- Overnight overlap kontrolü
- Cancelled status

### 4.3 Tek akışlı geçici görevlendirme

- Employee target branch'te değilse açık uyarı
- Yetkili actor için support assignment + shift tek transaction
- Yetersiz branch scope durumunda owner gereksinimi

### 4.4 Bulk ve takvim

- Haftalık görünüm
- Aylık görünüm
- Employee/branch bulk assignment
- Template değişikliğini gelecek vardiyalara önizlemeli uygulama
- Bulk conflict sonuçları

### Testler

- Time-range overlap
- Overnight shift
- Cancelled shift'in no-show dışı kalması
- Template update'in snapshot'ı sessizce değiştirmemesi
- Başlamış attendance'a bulk update uygulanmaması
- Branch-scoped manager yetkileri

### Çıkış kriteri

Planlanan çalışma güvenli biçimde oluşturulabilir ve employee mobilde bugünkü/
yaklaşan vardiyaları görebilir.

## 9. Faz 5 — Dinamik QR ve display pairing

### 5.1 QrEntryPoint

- Branch kapsamında create/update/deactivate
- Multiple entry point
- Security version
- Owner/manager authorization

### 5.2 Display pairing

- Kısa ömürlü tek kullanımlık pairing link
- Hashed pairing token
- Sınırlı ve hashed display credential
- Full-screen QR sayfası
- Device list ve revoke

### 5.3 Rotating challenge

- 60 saniyelik window
- 15 saniyelik previous-window grace
- Server receive time
- Plaintext token'ın kalıcı saklanmaması
- Multiple display için aynı logical challenge
- Security rotation ile anlık revoke

### 5.4 Abuse protection

- Kullanıcı bazlı rate limiting
- Geniş IP saldırı limiti
- Invalid-token deneme gözlemi
- Secret-safe logging

### Testler

- Current/previous/expired window
- Clock-boundary request
- Revoked display ve entry point
- Reused pairing link
- Cross-branch token
- Token'ın log/audit/database plaintext olarak görünmemesi
- Shared workplace IP altında normal eşzamanlı kullanım

### Çıkış kriteri

Normal browser/tablet güvenli biçimde entry point ekranına bağlanır ve 60
saniyelik canlı QR gösterir. Henüz attendance mutation eklenmiş olmak zorunda
değildir; challenge validation bağımsız test edilir.

## 10. Faz 6 — Attendance çekirdeği

Her transition ayrı dikey PR olarak uygulanır.

### 6.1 Session ve event temeli

- AttendanceSession schema
- AttendanceEvent schema
- Current-state projection
- Tek aktif session constraint'i
- Transaction/RPC sınırı
- Idempotency store

### 6.2 Check-in

- QR zorunluluğu
- Active employee/branch assignment
- Early window ve shift matching
- Plansız çalışma onayı
- Shift branch mismatch uyarısı
- Plan snapshot

### 6.3 Break start/end

- Birden fazla sequential break
- Aynı anda tek açık break
- Server state restore
- Expected break warning

### 6.4 Check-out

- QR zorunluluğu
- Break açıkken rejection
- Farklı yetkili branch'te check-out
- Effective/materialized projection
- Late/early ve tolerance değerleri

### 6.5 Missing checkout

- Planlı shift end + 2 saat uyarısı
- Plansız check-in + 16 saat uyarısı
- 15 dakikalık idempotent scheduled detection
- Yeni check-in sırasında stale session'ı sahte zaman olmadan kapatma
- Açık break'in incomplete kalması

### Test öncelikleri

- Transition table'ın her valid/invalid kenarı
- Eşzamanlı double check-in
- Eşzamanlı double break
- Retry/idempotency
- App kapanıp state yenileme
- Multiple daily shifts
- Overnight shift
- Branch mismatch
- Pasif employee ve expired QR

### Çıkış kriteri

Mobil ve web API üzerinden bütün normal state transition'lar güvenli, atomik ve
test edilmiş biçimde çalışır.

## 11. Faz 7 — Correction, adjustment ve absence

### 7.1 Employee correction request

- Time correction
- Missing checkout correction
- Previous/requested values
- Pending/approved/rejected states
- Manager comment ve notification

### 7.2 Immutable adjustment

- Before/after values
- Actor ve reason
- Effective projection recomputation
- Adjustment chain
- Calculation rule version

### 7.3 Admin correction ve self-correction

- Branch-scoped manager correction
- Manager self-correction rejection
- Owner reviewer lookup
- Zorunlu ve açık `SELF_CORRECTION` audit istisnası

### 7.4 Absence excuse

- Shift-targeted request
- Belge dosyası olmadan açıklama/doğrulama
- `EXCUSED_ABSENCE` outcome
- Sahte AttendanceSession oluşturmama

### Testler

- Manager'ın yetkisiz branch correction'ı
- Manager'ın kendi talebini approve etmesi
- Adjustment sonrası deterministic projection
- İkinci adjustment'ın ilkini değiştirmemesi
- No-show/absence dönüşümü
- Employee notification

### Çıkış kriteri

Geçmiş veri değiştirilmeden düzeltilebilir ve her değişiklik denetlenebilir.

## 12. Faz 8 — Dashboard, notification, report ve CSV

### 8.1 In-app notification

- Type + structured payload
- Read/unread
- Deduplication reference
- Correction, shift, missing checkout ve account events
- Push/e-posta yok

### 8.2 Dashboard

- Working/on-break
- Check-in delayed
- Potential missing checkout
- Unscheduled work
- Branch mismatch
- Pending requests
- Metric tanımlarının UI'da anlaşılır açıklaması

### 8.3 Reports

- Daily/weekly/monthly
- Employee/branch
- Late/early/missing checkout/break
- No-show/excused absence
- Corrected/unscheduled/mismatch filters

### 8.4 CSV

- UTF-8 BOM
- Semicolon delimiter
- Turkish headers/date formatting
- Formula-injection protection
- Maximum 12-month range
- Server-side authorization

### Testler

- Dashboard metric fixtures
- Manager branch filtering
- Historical branch accuracy
- Corrected projection
- CSV escaping/encoding/formula protection
- Large but bounded export

### Çıkış kriteri

Owner ve manager operasyonu doğru metriklerle izleyebilir ve güvenli CSV export
alabilir.

## 13. Faz 9 — Mobile employee deneyimini tamamlama

### Akışlar

- Authentication ve invitation completion
- Ana sayfa current-state kartı
- QR scan ve server-confirmed success
- Break start/end
- QR check-out
- Offline/error state; başarılı gibi göstermeme
- Bugünkü/yaklaşan shift'ler
- Attendance/break history
- Correction ve absence request
- Notification list
- Pasif employee read-only state
- Profile, password change ve sign out

### Manuel cihaz matrisi

- Android emulator
- En az bir physical Android cihaz
- Uygun physical iOS/EAS build
- Kamera izni denied/granted
- Ağ kesintisi ve slow network
- QR window boundary
- App background/restore during break

### Çıkış kriteri

Employee'in bütün V1 günlük akışı gerçek cihazda Türkçe ve tutarlı biçimde
tamamlanır.

## 14. Faz 10 — Hardening, demo ve release hazırlığı

### Güvenlik ve dayanıklılık

- Tenant isolation regression suite
- RLS policy review
- Service-role usage inventory
- Rate-limit/load smoke test
- Secret scan
- Dependency/security scan
- Log redaction review
- Backup/restore ve migration rollback prosedürü

### Açık kaynak teslimleri

- Yüksek kaliteli root README
- Architecture diagram
- Local development instructions
- Environment variable documentation
- Seed/demo data
- Güvenli demo credentials süreci
- Screenshots
- Contribution guide
- License
- Code of Conduct ve security reporting yolu
- GitHub Actions CI
- Docker/local Supabase instructions

### Demo kabul testi

1. Owner organization ve branch oluşturur.
2. Employee davet eder ve branch'e atar.
3. Shift planlar.
4. QR display eşleştirir.
5. Employee mobilde check-in, break ve check-out yapar.
6. Plansız ve branch mismatch senaryosu görünür.
7. Missing checkout correction edilir.
8. Report ve CSV alınır.
9. Cross-tenant erişim testleri başarısız olur.

## 15. Önerilen PR sırası

Her satır ayrı review edilebilir PR hedefidir:

1. Repository/tooling foundation
2. CI ve environment contract
3. Supabase/Auth/organization membership
4. Tenant RLS test harness
5. Branch management
6. Employee invite/profile
7. Employee branch assignment
8. Manager branch authorization
9. Shift templates
10. Shift assignments ve conflict rules
11. Weekly/monthly scheduling
12. QR entry point
13. Display pairing
14. Rotating QR validation
15. Attendance session/event foundation
16. Check-in vertical slice
17. Break vertical slice
18. Check-out vertical slice
19. Missing checkout jobs
20. Correction request
21. Adjustment/recalculation
22. Absence excuse
23. Notifications
24. Dashboard
25. Reports/CSV
26. Mobile UX completion
27. Security hardening
28. Public demo/release documentation

PR'lar gerektiğinde daha küçük parçalara ayrılır; birkaç büyük faz tek PR'a
dönüştürülmez.

## 16. Her PR için Definition of Done

- Gereksinim ve kapsam açık
- İlgili ADR/domain belgesi güncel
- Unit/integration testleri mevcut
- Tenant ve branch authorization test edilmiş
- Input validation ve güvenli error response mevcut
- User-facing metinler Türkçe
- Audit/notification gereksinimi değerlendirilmiş
- Typecheck/lint/test/build başarılı
- Gerekli manuel browser/device doğrulaması kaydedilmiş
- Secret veya kişisel demo verisi eklenmemiş
- Değişiklik küçük ve review edilebilir

## 17. İlk uygulama onayı sonrasında yapılacaklar

İlk implementation turn'ü yalnızca Faz 1 ile sınırlı olmalıdır:

1. Güncel resmi framework/tooling dokümantasyonunu doğrulamak
2. Node ve pnpm sürüm kararını kaydetmek
3. Docker engine ve Android tooling kontrolünü tamamlamak
4. Git repository'yi başlatmak
5. Minimal monorepo scaffold'u oluşturmak
6. Temel CI/typecheck/lint/test komutlarını çalıştırmak
7. Sonucu review için durdurmak

Bu ilk turn'de business schema, attendance kodu veya bütün V1 özellikleri
üretilmemelidir.
