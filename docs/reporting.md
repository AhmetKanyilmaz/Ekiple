# Raporlama ve CSV Export

## 1. Kaynak ilkeleri

- Plan bilgisi ShiftAssignment snapshot'ından alınır.
- Gerçek attendance bilgisi AttendanceSession effective projection'ından alınır.
- Tarihsel branch, güncel EmployeeBranchAssignment'dan türetilmez.
- Approved adjustment'lar projection'a dahildir.
- Raw event ve adjustment geçmişi gerektiğinde denetim detayında gösterilebilir.

## 2. V1 raporları

- Günlük attendance
- Haftalık attendance
- Aylık attendance
- Employee bazlı attendance
- Branch bazlı attendance
- Geç girişler
- Erken çıkışlar
- Eksik check-out
- Break raporu
- Plansız çalışmalar
- Planlanan/gerçekleşen branch uyuşmazlıkları
- Devamsızlık ve mazeretli devamsızlık
- Düzeltilmiş kayıtlar

## 3. Yetki kapsamı

- Owner organization genelinde rapor alır.
- Manager yalnızca aktif yetkili branch'leri için rapor alır.
- Employee yalnızca kendi geçmişini görür; yönetim raporu veya toplu export
  alamaz.
- Export endpoint'i ek yetki yolu değildir; ekrandaki raporla aynı authorization
  filtresini kullanır.

## 4. Durumların anlamı

- `PLANNED`: Vardiya henüz başlamadı.
- `AWAITING_CHECK_IN`: Başlangıç toleransı sürüyor.
- `CHECK_IN_DELAYED`: Vardiya devam ediyor ve giriş gecikti.
- `LATE_CHECK_IN`: Geç giriş gerçekleşti.
- `NO_SHOW`: Vardiya tamamlandı ve session oluşmadı.
- `EXCUSED_ABSENCE`: Onaylı mazeret var.
- `UNSCHEDULED`: Shift olmadan attendance oluştu.
- `MISSING_CHECKOUT`: Kesin çıkış zamanı bulunmuyor.
- `CORRECTED`: Effective değerler approved adjustment içeriyor.

## 5. Süre hesapları

- Total break yalnızca tamamlanmış break çiftlerinden hesaplanır.
- Net çalışma, effective check-in/check-out aralığından tamamlanmış break'lerin
  çıkarılmasıyla hesaplanır.
- Missing checkout varsa kesin net çalışma süresi gösterilmez.
- Late ve early için gerçek fark ile tolerance dışı fark ayrı raporlanabilir.
- Plansız session için late/early üretilmez.

## 6. CSV biçimi

V1 CSV export:

- UTF-8 BOM kullanır.
- Türkçe Excel uyumluluğu için noktalı virgül ayırıcı kullanır.
- Metin alanlarını gerektiğinde quote eder.
- Formül enjeksiyonuna karşı `=`, `+`, `-`, `@` başlangıçlarını güvenli hâle
  getirir.
- Organization timezone ve Türkçe presentation formatını kullanır.
- Bir request için en fazla 12 aylık tarih aralığına izin verir.

Önerilen sütunlar:

- Çalışan
- Çalışan Numarası
- Planlanan Şube
- Gerçekleşen Giriş Şubesi
- Çıkış Şubesi
- Tarih
- Planlanan Başlangıç
- Planlanan Bitiş
- Giriş Saati
- Çıkış Saati
- Toplam Mola
- Toplam Çalışma
- Gerçek Geç Kalma
- Tolerans Dışı Geç Kalma
- Gerçek Erken Çıkma
- Tolerans Dışı Erken Çıkma
- Durum
- Plansız mı?
- Şube Uyuşmazlığı
- Düzeltildi mi?
- Mazeretli mi?

PDF export V1 kapsamında değildir.

## 7. Dashboard metrikleri

Canlı dashboard metrikleri organization timezone'a göre hesaplanır:

- Toplam aktif employee
- Şu anda working
- Şu anda on break
- Girişi geciken
- Olası missing checkout
- Plansız çalışan
- Branch mismatch
- Bekleyen correction/absence request

"İşe gelmedi" canlı vardiya sırasında kullanılmaz; yalnızca vardiya bittikten
sonra kesinleşen günlük sonuç olarak gösterilir.

## 8. Puantaj dönemini kapatma

- Dönem, şube ve `Europe/Istanbul` takvim ayı birlikte seçilerek kapatılır.
- Eksik çıkış, hâlâ çalışıyor/molada görünen tamamlanmamış oturum, bekleyen
  düzeltme veya bekleyen izin varsa kapatma yapılmaz.
- Kapatma anında çalışan özetleri değişmez ve sürümlü bir snapshot olarak
  saklanır. No-show kaydı kapatmayı engellemez; özete dahil edilir.
- Tam bir kapalı şube-ayı raporu ve CSV çıktısı canlı tablolar yerine en son
  snapshot sürümünü kullanır. Kısmi, çok aylı veya tüm şubeleri içeren sorgular
  canlı kalır ve arayüzde kaynak açıkça gösterilir.
- Kapalı dönemde attendance, vardiya, düzeltme, izin ve tarihçeli şube ataması
  değiştirilemez. Kontrol PostgreSQL tetikleyicilerinde de uygulanır.
- Kapatma işlemi ile aynı döneme gelen eşzamanlı değişiklikler veritabanı
  kilitleriyle sıraya alınır; snapshot arada kalmış bir veri durumundan üretilmez.
- Yalnızca owner, en az 10 karakterlik gerekçeyle dönemi yeniden açabilir.
  Gerekçe ve işlem audit kaydına girer; eski snapshot silinmez.
- Düzeltme tamamlandıktan sonra dönem tekrar kapatılırsa sürüm numarası artar.

Bir dönem yanlışlıkla kapatıldıysa veritabanında elle değişiklik yapılmamalıdır.
Owner arayüzde **Dönemi yeniden aç** eylemini kullanmalı, düzeltmeyi yapmalı ve
dönemi yeniden kapatmalıdır.
