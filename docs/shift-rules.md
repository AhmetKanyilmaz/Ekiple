# Vardiya Kuralları

## 1. Shift ve attendance ayrımı

`ShiftAssignment` planlanan çalışmayı, `AttendanceSession` gerçekleşen çalışmayı
temsil eder. Attendance geçmişi güncel shift veya employee branch bilgisinden
yeniden yazılmaz.

Örnek:

```text
Planlanan: 08:00 - 16:00, Merkez
Gerçekleşen: 08:12 - 16:23, AVM
```

Plan ve gerçekleşen değerler birlikte raporlanabilir.

## 2. ShiftTemplate

Template en az şunları içerir:

- Name
- Start/end local time
- Overnight bilgisi
- Expected break duration
- Late-arrival tolerance
- Early-departure tolerance
- Optional branch scope

Organization-wide template'i owner yönetir. Branch-specific template'i owner
ve yetkili branch manager'ı yönetebilir. Kullanılmayan template silinmez, pasif
yapılır.

## 3. ShiftAssignment

- Employee ve branch zorunludur.
- Template isteğe bağlıdır; ad hoc vardiya oluşturulabilir.
- Assignment oluşturulurken plan snapshot'ı alınır.
- Aynı employee için planlanan gerçek zaman aralıkları çakışamaz.
- Aynı gün birden fazla çakışmayan vardiya mümkündür.
- Overnight vardiya end instant'ı ertesi güne taşınır.
- Organization timezone `Europe/Istanbul` varsayımıyla çözülür.

## 4. Branch görevlendirmesiyle tek akış

Employee target branch'te aktif assignment'a sahip değilse, yetkili kullanıcıya
aynı akışta geçici support assignment oluşturma seçeneği sunulur.

- Branch assignment ve shift assignment ayrı domain kayıtlarıdır.
- Tek kullanıcı işlemi içinde birlikte oluşturulur veya birlikte başarısız olur.
- Actor target/source branch kapsamları için yeterli yetkiye sahip olmalıdır;
  aksi durumda owner gerekir.
- Otomatik oluşturulan geçici assignment, shift'in yerel başlangıç tarihinden
  yerel bitiş tarihine kadar geçerlidir; overnight shift ertesi günü de kapsar.

## 5. Template değişikliği

Template düzenlemesi mevcut ShiftAssignment snapshot'larını otomatik değiştirmez.
Kaydetme sonrasında sistem başlamamış uygun atamaları sayabilir ve açık toplu
güncelleme önizlemesi sunabilir.

Toplu güncelleme:

- Başlamış/tamamlanmış attendance içeren atamalara uygulanmaz.
- Çakışma oluşturacak satırları reddeder.
- Etkilenen employee ve tarihleri gösterir.
- Audit log ve notification üretir.

## 6. Attendance başladıktan sonra plan

Check-in anında vardiyanın başlangıç, bitiş, branch, break ve tolerance değerleri
AttendanceSession plan snapshot'ına alınır.

Sonraki normal shift düzenlemesi başlamış attendance'ı değiştirmez. Gerçek bir
plan hatasını düzeltmek için açık, audit edilen attendance plan adjustment
işlemi gerekir. Önceki ve yeni plan birlikte korunur ve projection kontrollü
yeniden hesaplanır.

## 7. İptal

ShiftAssignment kalıcı olarak silinmez:

- Başlamamış shift `CANCELLED` yapılabilir.
- Actor, zaman ve açıklama audit edilir.
- Employee notification alır.
- Cancelled shift absence hesabına girmez.
- Herhangi bir AttendanceSession shift'i referansladıktan sonra iptal edilemez;
  bu kural hem iptal RPC'sinde hem doğrudan yazmaları koruyan trigger'da uygulanır.
- Toplu iptalde etkilenen vardiyalar açıkça gösterilir.

## 8. Devamsızlık ve mazeret

Shift bitimine kadar session oluşmazsa sonuç `NO_SHOW` olur. Employee ilgili
shift için `ABSENCE_EXCUSE` talebi oluşturabilir.

Onaylanırsa:

- Sonuç `EXCUSED_ABSENCE` olur.
- AttendanceSession veya sahte event oluşturulmaz.
- Talep, reviewer, açıklama ve karar korunur.
- V1 sağlık belgesi dosyası saklamaz; reviewer belgeyi gördüğünü işaretleyebilir.

Bu iş akışı tam leave management değildir.
