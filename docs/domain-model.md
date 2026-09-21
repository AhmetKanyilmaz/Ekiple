# Domain Modeli

## 1. Temel kavramlar

### User

Supabase Auth kimliğidir. Tenant rolü veya employee bilgisi doğrudan Auth
kaydına gömülmez.

### Organization

Tenant sınırıdır. V1'de tek organizasyon saat dilimi kullanır ve varsayılanı
`Europe/Istanbul` değeridir.

### OrganizationMembership

User ile Organization arasındaki ilişkidir. Rol ve üyelik durumu bu kayıttadır.
V1 iş kuralı kullanıcı başına en fazla bir aktif membership'e izin verir;
ilişkisel model gelecekte birden fazla organizasyonu destekleyebilir.

Roller:

- `OWNER`
- `MANAGER`
- `EMPLOYEE`

Yetki rolü ile attendance'a katılım farklıdır. Her membership'in isteğe bağlı
tek bir `Employee` profili olabilir.

### Employee

Organizasyon içindeki çalışma profilidir. En az şu alanları destekler:

- Full name
- Email
- Phone
- Employee number
- Position/title
- Employment start date
- Active/inactive state

Employee kayıtları kalıcı olarak silinmez. Pasiflik geçmiş attendance'ı
değiştirmez.

### Branch

Organizasyon içindeki fiziksel/operasyonel şubedir:

- Name
- Address
- Description
- Working hours metadata
- Active/inactive state

V1'de bütün branch'ler organization timezone'unu kullanır.

## 2. Tarihçeli branch ilişkileri

### EmployeeBranchAssignment

Employee ile Branch arasındaki tarihçeli ilişkidir:

- `organizationId`
- `employeeId`
- `branchId`
- assignment type: `PRIMARY` veya `SUPPORT`
- start date
- optional end date
- created/ended actor metadata

Kurallar:

- Belirli bir tarihte en fazla bir aktif `PRIMARY` assignment bulunur.
- Birden fazla `SUPPORT` assignment aynı anda aktif olabilir.
- Kalıcı transfer eski primary atamayı bitirir ve yenisini oluşturur.
- Geçici destek ataması primary atamayı kapatmaz.
- Geçmiş assignment silinmez veya başka branch ile üzerine yazılmaz.

### ManagerBranchAssignment

Manager'ın branch authorization kaydıdır:

- Başlangıç ve isteğe bağlı bitiş tarihi vardır.
- Manager aynı anda birden fazla branch'e atanabilir.
- Yetki kaldırıldığında kayıt silinmez, sona erdirilir.
- Authorization yalnızca işlem anında aktif kayıtlardan türetilir.

## 3. Shift modeli

### ShiftTemplate

Tekrar kullanılabilir vardiya tanımıdır:

- Organization ownership
- Optional branch scope
- Name
- Local start and end time
- Overnight flag/derivation
- Expected break duration
- Late tolerance
- Early-departure tolerance
- Active/inactive state

Branch scope yoksa organization genelinde paylaşılan template'tir. Branch scope
varsa yalnızca o branch'te kullanılır.

### ShiftAssignment

Belirli employee, branch ve çalışma tarihine ait planlanan vardiyadır:

- `organizationId`
- `employeeId`
- `branchId`
- optional `shiftTemplateId`
- planned local date
- exact planned start/end instants
- plan snapshot
- status, örneğin `SCHEDULED` veya `CANCELLED`

Template kullanımı zorunlu değildir; yetkili kullanıcı tek seferlik özel vardiya
oluşturabilir. Aynı employee için zaman aralıkları çakışamaz. Aynı gün içinde
birden fazla çakışmayan vardiya bulunabilir.

## 4. QR modeli

### QrEntryPoint

Organization ve Branch'e bağlı mantıksal giriş/çıkış noktasıdır. Örnek:

- Ana Giriş
- Personel Girişi
- Arka Giriş

### QrDisplayDevice

Tek kullanımlık bağlantıyla entry point'e eşleştirilen tarayıcı/ekrandır.
Normal admin session'ı taşımaz. Credential iptal edilebilir ve yalnızca canlı
QR görüntüleme yetkisine sahiptir.

Dinamik QR challenge zaman penceresi, entry point ve security version ile
ilişkilidir. Plaintext challenge kalıcı olarak saklanmaz.

## 5. Attendance modeli

### AttendanceSession

Bir kesintisiz çalışma döneminin aggregate kaydıdır:

- Employee
- Gerçek check-in branch'i
- Optional shift assignment
- Plan snapshot
- Current state
- Effective timestamps
- Materialized durations/statuses
- Warning/exception flags
- Calculation rule version

Session branch'i daha sonra employee branch assignment değişse bile değişmez.

### AttendanceEvent

Session içindeki değişmez normal olaydır:

- `CHECK_IN`
- `BREAK_START`
- `BREAK_END`
- `CHECK_OUT`

Check-in ve check-out event'leri QR entry point ve gerçekleşen branch bilgisini
taşıyabilir. Normal event'ler düzenlenmez veya silinmez.

### AttendanceAdjustment

Onaylanmış bir düzeltmenin değişmez kaydıdır. Eski/yeni effective değerler,
gerekçe, actor ve correction bağlantısını taşır. Session projection'ı adjustment
uygulandığında transaction içinde yeniden hesaplanır.

### CorrectionRequest

Employee veya yetkili yönetici tarafından başlatılabilen talep/işlem kaydıdır.
Başlıca türler:

- `TIME_CORRECTION`
- `MISSING_CHECKOUT`
- `ABSENCE_EXCUSE`

Employee kaynaklı talepler `PENDING` durumundan approve/reject edilir. Yönetici
kaynaklı doğrudan düzeltme yine adjustment ve audit üretir.

## 6. Audit ve notification

### AuditLog

Ayrıcalıklı işlemler için değişmez denetim kaydıdır:

- Actor
- Action
- Target resource
- Server timestamp
- Organization ve gerektiğinde branch scope
- Güvenli before/after özeti
- Request/correlation ID

### Notification

V1 uygulama içi bildiriminin kalıcı kaydıdır:

- Recipient
- Notification type
- Safe structured payload
- Created timestamp
- Optional read timestamp
- Deduplication reference

## 7. Temel veritabanı invariant'ları

- Cross-tenant foreign key oluşturulamaz.
- Employee başına en fazla bir aktif attendance session bulunur.
- Employee başına belirli bir tarihte en fazla bir aktif primary branch
  assignment bulunur.
- Planlanan shift aralıkları aynı employee için çakışamaz.
- Event sıralaması state machine'e uymalıdır.
- Aynı idempotency key ikinci logical attendance işlemi oluşturamaz.
- Bir normal event veya adjustment uygulama üzerinden silinemez.
- Attendance geçmişi güncel employee branch bilgisinden türetilmez.
