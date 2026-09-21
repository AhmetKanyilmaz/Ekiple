# Düzeltmeler, Mazeretler ve Audit

## 1. Temel ilke

Employee geçmiş attendance verisini doğrudan değiştiremez. Normal
`AttendanceEvent` kayıtları değişmezdir. Düzeltme, talep ve onaylanmış
`AttendanceAdjustment` üzerinden uygulanır.

## 2. Employee correction akışı

Employee:

1. Kendi attendance session veya shift kaydını seçer.
2. Talep türünü ve istediği yeni değeri belirtir.
3. Zorunlu açıklama girer.
4. Talebi gönderir.

Talep en az şunları korur:

- Original/effective eski değerler
- Requested yeni değerler
- Requester
- Request timestamp
- Employee açıklaması
- Reviewer
- Review timestamp
- Manager yorumu
- Final outcome

Manager talebi olduğu hâliyle approve veya reject eder. Talepteki değeri sessizce
değiştiremez. Başka bir değer gerekiyorsa talebi reddeder ve yetkili yönetici
düzeltmesi oluşturur.

## 3. Yönetici kaynaklı düzeltme

Owner veya gerçekleşen branch'in yetkili manager'ı, employee talebi olmadan da
zorunlu gerekçeyle düzeltme başlatabilir.

- Normal event güncellenmez.
- Immutable adjustment oluşturulur.
- Session effective projection'ı transaction içinde yeniden hesaplanır.
- Employee uygulama içi notification alır.
- Bütün before/after değerleri audit edilir.

Manager kendi attendance kaydını düzeltemez veya kendi talebini onaylayamaz.
Owner için başka reviewer yoksa zorunlu gerekçeli `SELF_CORRECTION` istisnası
uygulanabilir ve raporda ayırt edilir.

## 4. Adjustment modeli

Adjustment:

- Correction request'e veya yönetici işlemine referans verir.
- Hangi effective alanları değiştirdiğini açıkça belirtir.
- Önceki ve yeni değerleri korur.
- Actor ve server timestamp taşır.
- Gerekçe taşır.
- Silinmez veya üzerine yazılmaz.

Sonraki bir düzeltme önceki adjustment'ı değiştirmez; yeni bir adjustment
oluşturur. Effective projection, sıralı ve onaylanmış adjustment zincirinden
yeniden üretilebilir olmalıdır.

## 5. Attendance plan düzeltmesi

Attendance başladıktan sonra ShiftAssignment düzenlemesi session plan snapshot'ını
değiştirmez. Yanlış planı düzeltmek için ayrı, açık ve audit edilen plan
adjustment işlemi gerekir.

Bu işlem:

- Eski/yeni planned start/end, branch, break ve tolerance değerlerini korur.
- Late/early projection'larını yeniden hesaplar.
- Normal shift edit ekranından ayrı bir niyet olarak sunulur.

## 6. Absence excuse

Employee, session oluşmamış bir ShiftAssignment için `ABSENCE_EXCUSE` talebi
oluşturabilir.

Örnek kategoriler:

- Sağlık raporu
- Hastalık/sağlık mazereti
- Yetkili tarafından kabul edilen diğer mazeret

V1:

- Belge dosyasını saklamaz.
- Employee açıklamasını saklar.
- Reviewer'ın "Belge görüldü/doğrulandı" işaretini ve notunu saklar.
- Onaylandığında shift outcome `EXCUSED_ABSENCE` olur.
- Sahte check-in/check-out veya AttendanceSession oluşturmaz.

## 7. Audit kapsamı

Audit edilen başlıca işlemler:

- Organization ayarı değişikliği
- Employee oluşturma, aktivasyon ve pasifleştirme
- Role değişikliği
- Employee branch assignment oluşturma/bitirme
- Manager branch assignment oluşturma/bitirme
- Shift oluşturma, toplu değiştirme ve iptal
- Shift plan adjustment
- QR entry point oluşturma/pasifleştirme
- Display device eşleştirme/iptal
- QR security rotation
- Correction approve/reject
- Yönetici adjustment'ı
- Owner self-correction

Normal check-in, break ve check-out ayrıca genel audit log'a kopyalanmaz;
`AttendanceEvent` bunların değişmez operasyonel geçmişidir.

## 8. Audit veri güvenliği

AuditLog en az şunları cevaplar:

- Kim?
- Ne yaptı?
- Hangi kaynağa?
- Ne zaman?
- Gerekliyse ne değişti?

Audit'e yazılmaz:

- Password
- Auth/session/access/refresh token
- Plaintext QR token
- Display credential
- Gereksiz hassas kişisel veri
- Sağlık belgesi

Owner organization genelindeki audit kayıtlarını görür. Manager yalnızca branch
kapsamlı ve rolüne uygun audit kayıtlarını görür. Employee genel audit log'a
erişmez.
