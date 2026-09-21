# Türkçe Yerelleştirme Kuralları

## 1. V1 dil kapsamı

V1 yalnızca Türkçe kullanıcı arayüzü sunar. Dil seçici veya gereksiz kapsamlı
i18n altyapısı bulunmaz.

Türkçe olması zorunlu alanlar:

- Navigasyon ve sayfa başlıkları
- Butonlar
- Form label ve validation mesajları
- Hata/başarı mesajları
- Empty state ve notification metinleri
- Authentication ekranları
- Attendance, shift ve correction durumları
- Rapor başlıkları ve CSV kolonları
- Mobil uygulama metinleri

## 2. Kod dili

Aşağıdakiler İngilizce olur:

- Variable ve function adları
- TypeScript type/interface adları
- Database table/column adları
- Enum ve API endpoint'leri
- Dosya ve klasör adları
- Test ve teknik yorumlar

Örnek domain identifier'ları:

- `employee`
- `branch`
- `shiftAssignment`
- `attendanceSession`
- `correctionRequest`

## 3. Metin organizasyonu

Tam i18n framework kurulmasa da user-facing string'ler bileşenlere kontrolsüz
dağıtılmaz. Özellik bazlı Türkçe message catalog veya typed constants kullanılır.

API:

- Stable English error code döndürür.
- Güvenli structured metadata sağlayabilir.
- Ham exception veya database mesajı döndürmez.

Web ve mobil:

- Aynı error code'u tutarlı Türkçe mesaja eşler.
- Teknik ayrıntıyı kullanıcı metnine sızdırmaz.

Örnekler:

- `INVALID_QR` → “QR kod geçersiz.”
- `QR_EXPIRED` → “QR kodun süresi dolmuş. Lütfen güncel kodu tekrar okutun.”
- `BRANCH_NOT_AUTHORIZED` → “Bu şubede işlem yapma yetkiniz yok.”
- `ACTIVE_SESSION_EXISTS` → “Zaten açık bir çalışma kaydınız var.”
- `NETWORK_ERROR` → “İnternet bağlantısı kurulamadı. İşleminiz kaydedilmedi.”
- `EMPLOYEE_INACTIVE` → “Hesabınız aktif değil.”
- `RATE_LIMITED` → “Çok fazla deneme yapıldı. Lütfen kısa bir süre sonra tekrar deneyin.”

## 4. Domain durumlarının Türkçe karşılıkları

- `NOT_CHECKED_IN` → “Giriş Yapılmadı”
- `WORKING` → “Çalışıyor”
- `ON_BREAK` → “Molada”
- `CHECKED_OUT` → “Çıkış Yaptı”
- `MISSING_CHECKOUT` → “Çıkış Eksik”
- `UNSCHEDULED` → “Plansız Çalışma”
- `NO_SHOW` → “İşe Gelmedi”
- `EXCUSED_ABSENCE` → “Mazeretli Gelmedi”
- `CHECK_IN_DELAYED` → “Girişi Gecikti”

## 5. Tarih, saat ve sayı

- Date: `21.09.2026`
- Time: `08:42`
- Date/time: `21.09.2026 08:42`
- Hafta pazartesi başlar.
- Organization default timezone: `Europe/Istanbul`
- Database formatted Türkçe tarih string'i saklamaz.
- Gerçek timestamp'ler UTC saklanır ve presentation katmanında formatlanır.
- İş kuralları user device timezone veya saatine güvenmez.

## 6. Ton

Mesajlar kısa, doğrudan ve suçlayıcı olmayan bir Türkçe kullanır. Başarısız
attendance işleminde kullanıcının işlemin kaydedilip kaydedilmediği açıkça
belirtilir. Güvenlik nedeniyle kesin nedeni açıklamaması gereken login hataları
genel mesaj kullanır.
