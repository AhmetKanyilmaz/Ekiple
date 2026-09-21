# Attendance Kuralları

## 1. State machine

`NOT_CHECKED_IN`, oluşturulmuş aktif session bulunmaması anlamına gelir.

```text
NOT_CHECKED_IN --CHECK_IN--> WORKING
WORKING --BREAK_START--> ON_BREAK
ON_BREAK --BREAK_END--> WORKING
WORKING --CHECK_OUT--> CHECKED_OUT
```

İstisnai terminal durum:

```text
WORKING veya ON_BREAK --stale session resolution--> MISSING_CHECKOUT
```

Geçersiz örnekler:

- Check-in olmadan break start
- Check-in olmadan check-out
- Açık break sırasında check-out
- Açık break varken ikinci break start
- Terminal session'a normal event eklemek
- Employee için ikinci aktif session oluşturmak

## 2. Transaction kuralları

Her attendance operation:

1. Auth ve güncel business authorization'ı doğrular.
2. Employee'in aktif olduğunu doğrular.
3. QR gerekiyorsa QR ve branch yetkisini doğrular.
4. Idempotency key'i kontrol eder.
5. Aktif session satırını kilitler veya güvenli sürüm kontrolü uygular.
6. State transition'ı doğrular.
7. Immutable event oluşturur.
8. Session current state/projection'ını aynı transaction içinde günceller.

Veritabanı, aynı employee için birden fazla aktif session oluşmasını ayrıca
constraint ile engeller.

## 3. Check-in

Check-in için:

- Çalışan mobil cihazı çevrim içi olmalıdır.
- Aktif organization membership ve employee gerekir.
- Geçerli dinamik QR gerekir.
- QR branch'inde aktif primary veya support assignment gerekir.
- Başka aktif attendance session bulunmamalıdır.
- Server timestamp kullanılır.

Uygun ShiftAssignment bulunursa plan snapshot'ı session'a bağlanır. Uygun shift
yoksa employee açık uyarıyı onaylayarak plansız session başlatabilir.

Plansız çalışma:

- Engellenmez.
- Admin'de görünür uyarı üretir.
- Late/early hesaplamasına girmez.
- Devamsızlık metriğini doğrudan etkilemez.

## 4. Shift eşleştirmesi

- Organization default early check-in window 60 dakikadır.
- Check-in, vardiya başlangıcından 60 dakika önce açılan pencere ile vardiya
  bitişi arasında ilgili shift'e bağlanabilir.
- Daha erken taramada kullanıcıya plansız çalışma onayı gösterilir.
- Vardiya bitiminden sonraki check-in o shift'e bağlanmaz.
- Birden fazla aday varsa en yakın uygun başlangıç seçilir.
- Shift çakışması zaten planlama aşamasında engellenir.

Planlanan branch ile gerçek QR branch'i farklı olabilir; gerçek branch'te aktif
assignment varsa işlem yapılır ve `SHIFT_BRANCH_MISMATCH` uyarısı oluşur.

## 5. Break kuralları

- Bir session içinde birden fazla break olabilir.
- Aynı anda yalnızca bir break açık olabilir.
- Break start/end için QR gerekmez.
- Uygulama kapanması break'i bitirmez; state server'dan devam eder.
- Expected break duration katı sınır değildir.
- Toplam break expected değeri aşarsa işlem engellenmez, uyarı üretilir.
- Plansız session'da break kullanılabilir ancak expected duration karşılaştırması
  yapılmaz.

## 6. Check-out

Check-out için geçerli dinamik QR gerekir. Normal check-out yalnızca `WORKING`
state'inden yapılabilir.

Check-out branch'i check-in branch'inden farklı olabilir, ancak employee'in o
branch'te aktif assignment'ı olmalıdır:

- Session ana branch'i check-in branch'i olarak kalır.
- `CHECK_OUT` event'i gerçekleşen branch ve entry point'i taşır.
- `CHECKOUT_BRANCH_MISMATCH` uyarısı oluşur.
- V1 session süresini branch'ler arasında otomatik bölmez.

## 7. Eksik check-out

Organization default eşikleri:

- Planlı session: shift end + 2 saat
- Plansız session: check-in + 16 saat

Eşik aşıldığında session `POTENTIAL_MISSING_CHECKOUT` uyarısı alır; otomatik
kapanmaz. Employee daha sonra geçerli QR ile normal check-out yapabilir ve uyarı
kalkar.

Employee yeni check-in yapmaya çalıştığında önceki session gerçekten stale ise:

- Eski session sahte check-out zamanı olmadan `MISSING_CHECKOUT` olarak kapanır.
- Açık break varsa sahte break end zamanı oluşturulmaz.
- Süreler kesinleştirilmez.
- Employee ve yetkili admin'ler bilgilendirilir.
- Yeni session aynı transaction içinde oluşturulur.

Aynı vardiya içinde yinelenen check-in bu mekanizmayı tetiklemez; geçersiz
duplicate transition olarak reddedilir.

## 8. Materialized projection

Session açıkken canlı geçen süre server zamanı ve event'lerden hesaplanır. Her
saniye database update yapılmaz.

Normal kapanışta aşağıdakiler hesaplanır:

- Effective check-in/check-out
- Toplam tamamlanmış break
- Toplam net çalışma
- Gerçek late deviation
- Tolerans dışı late duration
- Gerçek early-departure deviation
- Tolerans dışı early-departure duration
- Planlı/plansız durum
- Branch mismatch ve diğer uyarılar

Calculation rule version session'da saklanır. Adjustment uygulandığında aynı
hesaplama kontrollü olarak yeniden çalışır.

## 9. Late, early ve absence

Tolerans gerçek zamanı değiştirmez:

- Gerçek deviation ayrıca korunur.
- Toleransı aşan süre ayrıca korunur.
- Durum etiketi yalnızca tolerans aşılmışsa oluşur.

Shift attendance durumları:

- Shift öncesi: `UPCOMING`
- Başlangıç toleransı içinde: `AWAITING_CHECK_IN`
- Tolerans sonrası, shift devam ederken: `CHECK_IN_DELAYED`
- Geç girişten sonra: `LATE_CHECK_IN`
- Shift bitene kadar session yoksa: `NO_SHOW`
- Onaylanmış mazeret varsa: `EXCUSED_ABSENCE`

`NO_SHOW`, sahte AttendanceSession oluşturmaz; ShiftAssignment ile eşleşen
session olmamasından türetilir.

## 10. İstemci davranışı

- UI state machine'i kolaylaştırır ancak güvenlik için belirleyici değildir.
- Server başarı vermeden işlem tamamlanmış gösterilmez.
- Offline attendance kuyruğu yoktur.
- Türkçe hata mesajları stable API error code'dan üretilir.
- Employee başka cihazdan işlem yapmışsa güncel state server'dan yenilenir.
