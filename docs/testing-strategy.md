# Test Stratejisi

Employee document coverage includes private metadata/storage isolation, version
history, signed-download authorization, idempotent expiry reminders, expired
and superseded mobile labels, and HTTPS-only signed URL opening.

## 1. Test piramidi

### Unit test

Vitest ile saf domain kuralları:

- Attendance state transition tablosu
- Late/early ve tolerance hesapları
- Overnight shift zaman çözümü
- Early check-in window eşleştirmesi
- Break duration ve net work hesapları
- Shift outcome ve absence durumları
- Türkçe error code mapping

### Database/integration test

Yerel Supabase/PostgreSQL üzerinde:

- Tenant isolation ve RLS
- Cross-tenant foreign key reddi
- Manager branch scope
- Employee self-access
- Tek aktif attendance session constraint'i
- Eşzamanlı check-in ve break request'leri
- Idempotency
- Shift overlap engeli
- Bir aktif primary branch assignment kuralı
- Immutable event/adjustment davranışı
- Correction projection recomputation
- Dinamik QR time-window validation

### API integration test

- Authentication ve authorization context türetme
- Owner kayıt/bootstrap, e-posta doğrulaması ve ikinci tenant reddi
- Client-supplied organization/employee/role değerlerinin yetki vermemesi
- Validation ve güvenli error responses
- Attendance transaction'ları
- Correction/absence workflow
- CSV authorization ve formula-injection koruması
- Rate limiting

### Web E2E

Playwright ile kritik owner/manager akışları:

- Employee oluşturma, aktivasyon QR'ı ve replay reddi
- İşletme sahibi kayıt ve organization bootstrap
- Branch ve tarihçeli assignment yönetimi
- Shift oluşturma, toplu atama ve iptal
- QR display device eşleştirme/iptal
- Attendance inceleme
- Correction approve/reject
- Rapor filtreleme ve CSV export

### Mobil doğrulama

- Fiziksel/emüle Android cihazda manuel kritik akışlar
- Uygun iOS fiziksel cihaz/EAS build üzerinden doğrulama
- QR scan, network failure ve session restore senaryoları
- Unit/integration seviyesinde mobil state ve API contract testleri

V1 için ayrıca bir mobil E2E framework zorunlu tutulmaz; kritik server business
rules otomatik integration testleriyle korunur.

## 2. Zorunlu güvenlik testleri

- Organization A kullanıcısı Organization B ID'lerini deneyemez.
- Manager yetkisiz branch ID'siyle veri okuyamaz veya yazamaz.
- Employee başka employee ID'siyle kendi kapsamını genişletemez.
- Pasif employee açık token ile attendance işlemi yapamaz.
- Eski/revoked QR kabul edilmez.
- QR grace yalnızca önceki pencerenin ilk 15 saniyesinde çalışır.
- Plaintext token ve secret log/audit'e yazılmaz.
- Manager kendi correction'ını approve edemez.
- Service-role kullanılan kod yollarında tenant filtresi atlanamaz.

## 3. Kritik edge-case testleri

- Duplicate check-in
- Duplicate break start/end
- Break açıkken check-out
- App break sırasında kapanıp yeniden açılır
- Önceki stale session ile yeni check-in
- Missing checkout ve açık break
- Plansız attendance
- Planlanan ve gerçek branch farkı
- Farklı yetkili branch'te check-out
- Aynı gün iki çakışmayan shift
- Overnight shift ile ertesi gün shift overlap
- Attendance başladıktan sonra template/shift değişikliği
- Approved correction sonrası projection
- No-show sonrası approved absence excuse

## 4. CI kalite kapıları

Uygulama başladıktan sonra GitHub Actions en az şunları çalıştırmalıdır:

- Formatting/lint
- Typecheck
- Unit tests
- Database/integration tests
- Production build
- Seçilmiş Playwright smoke tests
- Migration doğrulaması
- Secret taraması ve dependency güvenlik kontrolleri

CI'da gerçek production secret kullanılmaz. Demo/seed verileri sentetik olur.

## 5. Tamamlama ölçütü

Bir özellik yalnızca kod yazıldığında tamamlanmış sayılmaz. İlgili gereksinim,
test, migration, authorization kontrolü, Türkçe kullanıcı metni, manuel
doğrulama ve dokümantasyon birlikte gözden geçirilir.
