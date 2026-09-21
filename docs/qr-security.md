# Dinamik QR Güvenliği

## 1. V1 modeli

V1 statik veya basılı QR kullanmaz. Her `QrEntryPoint` için canlı QR:

- 60 saniyelik zaman penceresinde gösterilir.
- Süre sonunda otomatik değişir.
- Önceki pencere yalnızca 15 saniyelik ağ toleransıyla kabul edilir.
- Check-in ve check-out işlemlerinde kullanılır.
- Break işlemlerinde kullanılmaz.

Dinamik QR ekran görüntüsü paylaşımını zorlaştırır ancak canlı ekran aktarımını
ve hızlı relay saldırısını tamamen engellemez. V1 GPS, selfie veya device
fingerprinting kullanmaz.

## 2. QR payload ilkeleri

- Cryptographically secure, yüksek entropili opaque challenge kullanılır.
- Payload içindeki organization/branch/employee alanları authorization kanıtı
  olarak kabul edilmez.
- Challenge entry point, security version ve geçerlilik penceresine bağlıdır.
- Plaintext challenge database'de kalıcı tutulmaz.
- Kalıcı doğrulama verileri hash/digest veya server-side HMAC yaklaşımıyla
  korunur.
- Karşılaştırmalar uygun olduğunda constant-time yapılır.
- Token hiçbir log, audit kaydı veya analytics payload'ına yazılmaz.

Kesin kriptografik encoding uygulama planında güncel platform dokümantasyonu ve
threat model ile doğrulanacaktır.

## 3. Display device eşleştirme

QR göstermek için özel donanım gerekmez; tarayıcılı tablet, bilgisayar veya
ekran kullanılabilir.

Akış:

1. Owner/yetkili manager admin panelinde entry point seçer.
2. Kısa ömürlü, tek kullanımlık eşleştirme bağlantısı üretir.
3. Bağlantı display device'da açılır ve bir kez tüketilir.
4. Device yalnızca ilgili entry point ekranını açabilen sınırlı, iptal edilebilir
   credential alır.
5. Normal owner/manager session'ı display device'da tutulmaz.

Credential güvenli hash ile saklanır. Tarayıcı verisi silinirse cihaz yeniden
eşleştirilir. Owner/yetkili manager bağlı cihazları görüp tek tek iptal edebilir.

Aynı entry point birden fazla display device'a sahip olabilir; aynı zaman
penceresinde cihazlar aynı mantıksal QR challenge'ını gösterir.

## 4. Doğrulama

QR attendance request'inde server:

- Access token ve employee bağlantısını doğrular.
- Entry point ve branch'in aktif olduğunu doğrular.
- Display/entry point security version'ını doğrular.
- Mevcut 60 saniyelik pencereyi veya önceki pencerenin 15 saniyelik toleransını
  doğrular.
- Employee'in branch assignment'ını doğrular.
- Attendance state transition ve idempotency'yi doğrular.

Mobil cihazın tarama zamanı veya saati güvenilir kabul edilmez; server receive
time esas alınır.

## 5. İptal ve security rotation

- Entry point pasif yapılırsa QR anında geçersiz olur.
- Display credential iptal edilirse yalnızca ilgili cihaz bağlantısı kapanır.
- Entry point security rotation mevcut ve eski challenge'ları anında geçersiz
  kılar.
- Manual revoke/rotation audit edilir.
- Her 60 saniyelik normal dönüş için audit log üretilmez.

## 6. Replay ve duplicate protection

Dinamik QR birçok employee tarafından aynı pencere içinde kullanılabilir; token
tek kullanımlık değildir. Replay protection şu katmanlardan oluşur:

- Kısa validity window
- Kullanıcı bazlı rate limit
- Request idempotency key
- Attendance state machine
- Tek aktif session constraint'i
- Event unique constraint'leri
- Geçersiz QR denemeleri için güvenlik gözlemi

Aynı QR'ın tekrar taranması geçerli olmayan ikinci state transition üretmez.

## 7. Kullanıcı deneyimi

- Ekran branch ve entry point adını gösterir.
- 60 saniyelik geri sayım gösterilir.
- Son saniyelerde "QR yenileniyor" durumu gösterilebilir.
- Ekran çevrim dışıysa QR geçerliymiş gibi göstermemelidir.
- Employee cihazı çevrim dışıysa işlem kaydedilmez.
- Rate limit ve geçersiz QR hataları Türkçe ve güvenli mesajlarla gösterilir.
