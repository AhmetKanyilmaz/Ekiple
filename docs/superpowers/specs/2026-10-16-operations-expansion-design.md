# Ekiple Operasyon Genişletmesi Tasarımı

**Tarih:** 16 Ekim 2026  
**Durum:** Kullanıcı incelemesinde

## Amaç

Ekiple'nin mevcut vardiya, devam, izin, puantaj ve uygulama içi bildirim
altyapısını altı üretim özelliğiyle tamamlamak:

1. Vardiyası başladığı halde giriş yapmayan çalışan uyarısı
2. Uygulama içi bildirimlere ek olarak isteğe bağlı telefon push bildirimi
3. Şube ve ay bazında puantaj kapatma ve kontrollü yeniden açma
4. Excel ile uyumlu CSV dosyasından toplu çalışan aktarımı
5. Şirket veya şube hedefli duyurular ve okunma takibi
6. Çalışan belgeleri, son geçerlilik tarihi ve yaklaşan süre uyarıları

Bu kapsam mevcut roller, tarihçeli şube atamaları, RLS ve audit ilkelerini
değiştirmez. Yeni veriler her zaman organizasyonla ilişkilendirilir; manager
erişimi atandığı şubelerle, employee erişimi kendi verileriyle sınırlıdır.

## Ortak mimari

Özellikler dikey dilimler halinde uygulanır. Her dilim migration, RLS,
contract, Route Handler, web/mobil arayüz ve testlerini birlikte içerir. Ortak
bildirim üretimi PostgreSQL'deki `notifications` tablosunu kullanır. İş kuralı
başarılı olduğunda uygulama içi bildirim aynı transaction içinde yazılır.
Telefon push gönderimi sonradan çalışan ve başarısızlığı ana işlemi geri
almayan ayrı bir teslimat katmanıdır.

Zamanlanmış işler taşınabilir bir bakım komutuyla çalışır. Komut mevcut Next.js
internal job uçlarını `INTERNAL_JOB_SECRET` ile çağırır. Docker kurulumunda ayrı
worker süreci, Windows kurulumunda Görev Zamanlayıcı bu komutu her dakika
çalıştırabilir. Veritabanı fonksiyonları ve bildirim anahtarları idempotent
olduğu için aynı pencerenin yeniden çalışması çift kayıt üretmez. Hosted
Supabase kullananlar isterse aynı uçları pg_cron/pg_net ile çağırabilir; bu,
varsayılan kurulum için zorunlu değildir.

## Bildirim teslimatı

`push_devices` tablosu kullanıcı, organizasyon, platform, Expo push token,
cihaz etiketi, son görülme ve iptal zamanını saklar. Token yalnızca oturum açmış
kullanıcı tarafından kendi hesabı için kaydedilebilir veya iptal edilebilir.
Başka organizasyona taşınmış ya da üyeliği pasif kullanıcıya teslimat yapılmaz.

`notification_push_deliveries` tablosu bildirim-cihaz çifti için tek kayıt,
deneme sayısı, durum, sonraki deneme zamanı, sağlayıcı bileti ve son hatayı
tutar. Worker yeni bildirimleri teslimat kuyruğuna alır, Expo Push API'ye küçük
gruplar halinde gönderir ve geçici hatalarda sınırlı exponential backoff
uygular. Geçersiz token cihaz kaydını iptal eder. Push gövdesi hassas belge,
rapor veya kişisel ayrıntı içermez; yalnızca başlık, kısa açıklama ve uygulama
içi hedef taşır.

Push yapılandırılmamışsa uygulama içi bildirimler eksiksiz çalışır. Yönetim
paneli push özelliğini kurulum ayarı olarak "etkin değil" gösterir; vardiya,
izin veya devam işlemleri bundan etkilenmez. Expo Go geliştirmesinde uygulama
içi bildirimler kullanılabilir. Gerçek uzaktan push Android APK veya imzalı iOS
development/ad-hoc build ve kurulum sahibine ait Expo/Firebase/Apple bilgileri
gerektirir. Hiçbir sağlayıcı anahtarı repoya girmez.

V1'de `SCHEDULED` durumundaki vardiya için çalışana planlanan başlangıçtan 60
dakika önce tek bir `SHIFT_REMINDER` bildirimi üretilir. Vardiya iptal edilmişse
veya hatırlatma anından önce başka bir saate taşınmışsa eski zaman için bildirim
gönderilmez; güncel zaman yeni hesaplamanın kaynağı olur. Vardiya atama/değişiklik
bildirimleri ve izin sonucu bildirimleri de aynı teslimat katmanından isteğe
bağlı push olarak iletilebilir. Bildirim türü ve vardiya kimliğinden oluşturulan
deduplikasyon anahtarı, bakım işi tekrar çalışsa bile çift hatırlatmayı önler.

## Giriş yapmayan çalışan uyarısı

Bir `SCHEDULED` vardiyanın `planned_start_at + late_tolerance` zamanı geçmiş,
vardiyaya bağlı attendance session oluşmamış ve çalışanın o yerel tarihte
vardiya saatini kapsayan onaylı izni yoksa kayıt `NO_SHOW_PENDING` olur.
Vardiyanın bitmesini beklemeden owner ve o şubeye yetkili manager'lara tek bir
uyarı gönderilir. Çalışan daha sonra giriş yaparsa uyarı geçmişi silinmez;
durumu `ARRIVED_LATE` olarak güncellenir. Vardiya iptal edilirse veya geriye
dönük onaylı izin verilirse durum `RESOLVED` olur.

`shift_attendance_alerts` tablosu vardiya başına tek kayıt tutar. Dashboard'da
"Giriş beklenenler" kartı çalışan, şube, planlanan saat ve gecikme süresini
gösterir. Manager yalnızca yetkili şubelerini görür. Uyarıdan vardiya ve çalışan
detayına gidilebilir. İlk sürüm çalışana no-show push göndermez; yanlış baskıyı
önlemek için uyarı yönetici odaklıdır.

## Puantaj dönemini kapatma

Puantaj kapatma bir organizasyonun tek ayı yerine her şube ve takvim ayı için
ayrı yapılır. `timesheet_periods` tablosunun anahtarı
`organization_id + branch_id + period_month` olur. Durum `OPEN` veya `CLOSED`,
kapatma zamanı/kullanıcısı ve yeniden açma gerekçesi tutulur.

Manager yalnızca yetkili şubeyi kapatabilir. Owner bütün şubeleri kapatabilir ve
kapalı dönemi en az 10 karakterlik gerekçeyle yeniden açabilir. Kapatma öncesi
eksik çıkışlar, açık düzeltme talepleri ve bekleyen izin talepleri kontrol
edilir; bunlar varsa kapatma reddedilir ve kullanıcıya maddeler halinde
gösterilir. No-show kaydı kapatmayı engellemez, sonuç olarak puantaja girer.

Kapatma transaction'ı o şube-ay için çalışan bazlı puantaj özetini
`timesheet_snapshots` tablosuna yazar ve bir içerik hash'i üretir. Kapalı dönem
raporu canlı hesap yerine snapshot'tan okunur. Attendance düzeltmesi, vardiya
değişikliği, izin onayı/iptali ve ilgili kayıtları değiştiren tüm server-side
fonksiyonlar kapalı dönemi denetler ve reddeder. Yeniden açma audit log üretir;
eski snapshot saklanır, yeni kapatmada yeni sürüm oluşur.

## Toplu çalışan aktarımı

İlk sürüm UTF-8 CSV kabul eder. Verilen şablon Excel, LibreOffice ve Google
Sheets ile açılıp kaydedilebilir. `.xlsx` ayrıştırıcısı eklenmez; böylece yeni
bir yüksek riskli dosya ayrıştırma bağımlılığı oluşmaz.

Şablon sütunları: `employee_number`, `full_name`, `email`, `job_title`,
`branch_name`, `assignment_type`, `assignment_start_date`. E-posta isteğe
bağlıdır; varsa organizasyon içinde benzersiz olmalıdır. Çalışan numarası ve
şube adı organizasyon içinde tam eşleşir. `assignment_type` yalnızca `PRIMARY`
veya `SUPPORT` olabilir.

Akış iki aşamalıdır: dosya yükleme yalnızca önizleme ve doğrulama yapar; hiçbir
veri yazmaz. Kullanıcı satır bazlı hata, uyarı ve oluşturulacak kayıtları görür.
Hata bulunan dosya commit edilemez. Onaylanan import tek transaction içinde
çalışan ve tarihçeli şube atamalarını oluşturur. Aynı içerik hash'i ikinci kez
işlenemez. `employee_import_batches` ve `employee_import_rows` sonuç ve audit
özetini tutar; ham dosya kalıcı saklanmaz. Bir dosyada en fazla 500 satır ve
2 MB kabul edilir.

## Duyurular

Owner bütün organizasyona veya seçili şubelere, manager yalnızca yetkili
şubelere duyuru yayınlayabilir. İlk sürüm taslak ve zamanlı yayın içermez;
başlık, gövde, hedef şubeler ve isteğe bağlı son görünme tarihi vardır.

`announcements` ana kaydı, `announcement_branches` hedefleri ve
`announcement_recipients` yayın anındaki kullanıcı listesini tutar. Alıcıların
yayın anında sabitlenmesi, çalışanın daha sonra şube değiştirmesinin geçmiş
duyuru erişimini değiştirmesini önler. Her alıcı için uygulama içi bildirim
üretilir; push açıksa aynı kayıt push katmanından gönderilir.

Web paneli yayınlama ve okunma sayısını, mobil uygulama duyuru listesi ve detayını
gösterir. `read_at` yalnızca alıcı tarafından yazılabilir. Süresi dolan duyuru
geçmişte kalır ancak yeni bildirim olarak öne çıkarılmaz. Yayınlanmış duyuru
silinmez; owner gerekçeyle geri çekebilir ve audit kaydı oluşur.

## Çalışan belgeleri ve süre takibi

`employee_documents` tablosu çalışan, belge türü, görünen ad, dosya yolu,
düzenlenme/son geçerlilik tarihi, yükleyen kullanıcı ve durum bilgisini tutar.
Dosyalar public olmayan `employee-documents` bucket'ında
`organization/employee/document/version` yolu altında saklanır. Kabul edilen
türler PDF, JPEG ve PNG; sınır dosya başına 5 MB'dir.

Owner tüm belgeleri, manager yalnızca şu anda yetkili olduğu şubelerdeki
çalışanların belgelerini, employee yalnızca kendi belgelerini görebilir.
Manager veya owner yükleyebilir. Employee ilk sürümde yalnızca görüntüler ve
indirir. Dosya indirme kısa ömürlü signed URL üzerinden yapılır. API yanıtları
storage path veya sağlayıcı anahtarı sızdırmaz.

Belge türleri serbest metin yerine organizasyon kapsamlı `document_types`
tablosunda tutulur. Tür, son geçerlilik tarihi gerektirip gerektirmediğini ve
hatırlatma günlerini belirler; varsayılan hatırlatmalar 30, 7 ve 1 gündür.
Worker yaklaşan ve süresi geçmiş belgeler için owner/yetkili manager'lara
deduplikasyonlu bildirim üretir. Yeni sürüm yüklenince eski dosya silinmez,
`superseded` olur ve audit geçmişinde kalır.

## Kullanıcı deneyimi

- Dashboard: mevcut canlı operasyon özetinin altında giriş bekleyenler ve
  yaklaşan belge süreleri yer alır.
- Çalışanlar: "CSV ile içe aktar" eylemi, şablon indirme, önizleme ve hata
  tablosu eklenir.
- Raporlar: seçili ay/şube için açık-kapalı durumu, engeller, kapat ve owner'a
  özel yeniden aç eylemi eklenir.
- Yeni web sayfaları: `Duyurular` ve `Belgeler`.
- Mobil: bildirim hedefinden ilgili vardiya/izin/duyuruya geçiş, ayrı duyuru
  listesi ve profil altında belgeler.
- Push izni kullanıcı ilk giriş yaptığı anda zorla istenmez. Bildirim ekranında
  açıklamalı bir eylemle istenir; reddedilirse uygulama içi bildirim sürer.

Boş durumlar kullanıcıya sonraki eylemi söyler. Toplu import, dönem kapatma,
duyuru yayınlama ve belge sürümleme işlemlerinde başarı/başarısızlık açıkça
gösterilir. Tasarım Ekiple'nin mavi/turkuaz sistemi, koyu mod, 320 px web
yerleşimi ve mevcut mobil erişilebilirlik hedefleriyle uyumlu olur.

## Yetkilendirme ve güvenlik

- Organization, branch, employee veya role bilgisi istemciden güvenilir kabul
  edilmez; authenticated kullanıcı ve server-side ilişkilerden türetilir.
- Yeni bütün tablolarda RLS etkin, doğrudan yazma kapalıdır. Hassas değişiklikler
  security-definer fonksiyon veya yetkili Route Handler üzerinden yapılır.
- Manager branch kapsamı hem uygulama katmanında hem RLS/fonksiyon içinde
  doğrulanır.
- Import formül enjeksiyonuna karşı CSV hücrelerini nötralize eder; exportlar da
  aynı korumayı kullanır.
- Push payload ve loglar kişisel belge adı, rapor sonucu veya gizli token
  içermez. Expo token'ı loglanmaz.
- Belge yükleme MIME, uzantı ve boyutu doğrular. Signed URL kısa ömürlüdür.
- Dönem kapatma/reopen, import commit, duyuru yayınlama/geri çekme, belge
  yükleme/sürümleme audit log üretir.
- Rate limit import önizleme/commit, duyuru yayınlama, belge yükleme ve push
  cihaz kaydı uçlarında uygulanır.

## Hata ve tekrar deneme davranışı

Ana iş kuralı ile uygulama içi notification aynı transaction içindedir. Push
harici ve tekrar denenebilir olduğundan sağlayıcı kesintisi kullanıcı işlemini
başarısız yapmaz. Worker kalıcı hatayı görünür `FAILED` durumunda bırakır.
Import commit tamamen atomiktir. Dosya yüklemede storage başarılı fakat metadata
kaydı başarısızsa nesne temizlenir veya bakım işi tarafından orphan olarak
işaretlenir. Dönem kapatma snapshot yazımı tamamlanmadan status `CLOSED` olmaz.

## Test ve kabul ölçütleri

Her dilim TDD ile geliştirilir. PostgreSQL testleri tenant izolasyonu, manager
şube sınırı, employee self-access, idempotency, kapalı dönem mutasyon reddi,
duyuru alıcı snapshot'ı ve belge storage politikalarını kapsar. Contract ve
service testleri CSV ayrıştırma, tarih hesapları, no-show sınıflandırması,
snapshot toplamları ve push retry kararlarını kapsar.

Playwright testleri owner/manager görünürlüğü, import önizleme-commit, dönem
kapatma-reopen, duyuru yayınlama-okunma ve belge yükleme/indirme akışlarını
kapsar. Mobil testler push izin fallback'i, bildirim hedefleme, duyuru ve belge
sunumunu doğrular. Fiziksel cihaz kabulünde Android APK ve iOS imzalı build ayrı
kontrol edilir; push yapılandırması olmayan kurulum ayrıca test edilir.

Her aşamada `pnpm check`, ilgili `supabase test db`, hedefli Playwright testleri
ve iOS/Android Expo export çalışır. Yeni özellik tamamlanırken uygulama
çalışabilir kalır ve mevcut attendance state machine davranışı değişmez.

## Uygulama sırası

1. Ortak bakım işi, vardiya hatırlatması ve isteğe bağlı push teslimat temeli
2. Giriş bekleyenler/no-show uyarısı
3. Puantaj dönemi kapatma ve snapshot
4. CSV çalışan aktarımı
5. Duyurular ve okunma takibi
6. Çalışan belgeleri ve süre uyarıları
7. Self-host dokümantasyonu, gerçek cihaz kabulü ve uçtan uca regresyon

Bu sıra önce ortak teslimat altyapısını kurar, ardından mevcut attendance ve
rapor akışlarını tamamlar; daha bağımsız içerik özelliklerini sonradan ekler.
