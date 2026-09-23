# Authentication ve Authorization

## 1. Sorumluluk ayrımı

Supabase Auth yalnızca authentication ve session/token yaşam döngüsünden
sorumludur. Uygulama rolleri, tenant sınırı, branch kapsamı ve resource
ownership kontrolleri uygulamanın business authorization katmanına aittir.

Bir access token aşağıdaki bilgileri tek başına kanıtlamaz:

- Organization
- Employee
- Business role
- Branch assignment
- Employee active state

Bu bilgiler her kritik request'te server-side ilişkilerden türetilir.

## 2. Authorization context

API, doğrulanmış Auth user kimliğinden aşağıdaki bağlamı oluşturur:

- Aktif organization membership
- Membership role
- Optional employee profile ve durumu
- Aktif employee branch assignments
- Aktif manager branch assignments

Client'ın gönderdiği `organizationId`, `employeeId`, `role` veya branch listesi
bu bağlamı genişletemez.

## 3. Owner yetkileri

Owner:

- Organizasyon ve bütün branch kayıtlarını yönetir.
- Employee oluşturur, davet eder, aktif/pasif yapar.
- Rol ve manager branch assignment değiştirir.
- Organization genelinde shift, attendance, correction, report ve audit
  kayıtlarına erişir.
- Bütün QR entry point ve display device bağlantılarını yönetir.

Owner employee profiline sahipse kendi attendance düzeltmesinde normalde başka
bir reviewer gerekir. Başka yetkili reviewer yoksa zorunlu gerekçeli işlem
`SELF_CORRECTION` olarak audit edilir.

## 4. Manager yetkileri

Manager yalnızca işlem anında aktif `ManagerBranchAssignment` bulunan branch'ler
için yetkilidir.

Ana branch manager'ı:

- Employee'in temel operasyonel profilini yönetebilir.
- Yetkili branch'teki vardiya, attendance ve correction işlemlerini yönetebilir.
- Organization rolünü veya membership'i değiştiremez.
- Employee'i organizasyon genelinde aktif/pasif yapamaz.

Destek/geçici branch manager'ı:

- Employee hakkında yalnızca operasyon için gerekli temel bilgileri görür.
- Kendi branch'indeki shift, attendance ve correction işlemlerini yönetir.
- Başka branch kayıtlarını veya employee'in organization kapsamındaki durumunu
  değiştiremez.

Cross-branch tek akışlı görevlendirme ancak actor gerekli branch kapsamlarına
sahipse yapılabilir. Aksi durumda owner gerekir. Manager kendisine yetki
veremez ve kendi attendance düzeltmesini onaylayamaz.

## 5. Employee yetkileri

Aktif employee:

- Yalnızca kendi vardiya, attendance, break, correction ve notification
  kayıtlarına erişir.
- Kendi employee kimliğini request parametresiyle değiştiremez; bağlantı Auth
  user üzerinden bulunur.
- Başka employee veya branch yönetim verisine erişemez.

Pasif employee:

- Yeni attendance işlemi yapamaz.
- Gelecek vardiya alamaz.
- Kendi geçmiş attendance kayıtlarını ve correction sonuçlarını görebilir.
- Geçmiş kayıtları için correction request oluşturabilir.
- Temel profilini görebilir, parola değiştirebilir ve çıkış yapabilir.

Organization membership ayrıca devre dışı bırakılırsa organization verisine
erişim tamamen kesilir.

## 6. İşletme sahibi kaydı

- Yeni işletme sahibi şirket adı, kendi adı, e-posta adresi ve parolasıyla
  kayıt olur.
- Yayınlanan ortamda e-posta doğrulanmadan organization oluşturulamaz.
- Organization ve aktif `OWNER` membership tek bir transaction/RPC içinde
  oluşturulur.
- `userId`, `organizationId` ve `role` istemciden alınmaz; sahiplik doğrulanmış
  Auth oturumundan türetilir.
- Aktif veya bekleyen membership'i bulunan kullanıcı ikinci tenant kuramaz.

## 7. Employee oluşturma ve davet

- Owner veya yetkili ana branch manager'ı employee profili oluşturabilir.
- Manager yalnızca kendi yetki kapsamındaki başlangıç branch'i ve `EMPLOYEE`
  rolüyle davet oluşturabilir.
- Yönetim paneli 24 saat geçerli, tek kullanımlık aktivasyon QR'ı gösterir.
- Aktivasyon token'ı plaintext saklanmaz; yalnız SHA-256 özeti tutulur.
- Employee kendi parolasını belirler; yönetici parolayı görmez.
- Employee profili davet kabul edilmeden vardiyalandırılabilir.
- Authentication aktivasyonu tamamlanmadan attendance işlemi yapılamaz.
- QR yeniden üretildiğinde önceki kullanılmamış token iptal edilir.

## 8. Branch kapsamlı özel durumlar

### Planlanan ve gerçekleşen branch farklıysa

- Attendance gerçek check-in branch'ine aittir.
- Planlanan branch manager'ı vardiya uyuşmazlığını kendi kapsamında görebilir.
- Gerçek attendance kaydını değiştirme yetkisi gerçekleşen branch manager'ında
  ve owner'dadır.

### Farklı branch'te check-out

- Employee'in check-out branch'inde aktif assignment'ı olmalıdır.
- Check-out event'i kendi branch ve entry point bilgisini taşır.
- İlgili manager'lar yalnızca kendi branch kapsamındaki bilgiyi görür.

## 8. RLS ilkeleri

- Bütün tenant politikaları aktif membership kontrolüyle başlar.
- Employee politikaları resource'un kendi employee bağlantısını doğrular.
- Manager politikaları aktif manager branch assignment ile sınırlandırılır.
- Owner politikaları organization membership ile sınırlandırılır.
- Cross-tenant insert/update yalnızca RLS ile değil composite constraint'lerle de
  engellenir.
- Pasif veya süresi bitmiş assignment anında authorization dışı kalır.

## 9. Yetki değişikliklerinin oturumlara etkisi

Rol, branch yetkisi veya employee durumu access token içinde güvenilir ve uzun
ömürlü business claim olarak kullanılmaz. Değişiklikten sonra açık session
bulunsa bile sonraki API request'i güncel database ilişkileriyle değerlendirilir.

Auth session'ını global olarak iptal etmek ile organization içi business
erişimini kapatmak ayrı işlemlerdir.
