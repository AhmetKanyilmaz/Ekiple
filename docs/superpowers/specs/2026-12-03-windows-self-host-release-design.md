# Windows Self-Hosted Release Design

## Intent

Ekiple'nin asıl ürünü GitHub Releases üzerinden tek tıkla indirilebilir bir
Windows paketi ve kurulabilir Android APK olarak dağıtılmalıdır. Bu paket canlı
demo değildir. İşletme kendi Windows 10/11 bilgisayarında temiz bir Ekiple
kurulumu açar, kendi şirketini oluşturur ve genel APK'yı kendi sunucusuna bağlar.

## Goals

- `Ekiple-Windows-x64-vX.Y.Z.zip` adlı self-host kurulum paketi üretmek.
- ZIP içindeki tek launcher ile önkoşul kontrolü, bağımlılık kurulumu,
  yapılandırma, secret üretimi, migration ve servis başlatmayı yönetmek.
- Host'a Node, pnpm veya geliştirme toolchain'i kurdurmadan Docker tabanlı
  production servisleri çalıştırmak.
- `Ekiple-Android-vX.Y.Z.apk` adlı imzalı, doğrudan kurulabilir mobil uygulama
  üretmek.
- Aynı APK'nın kurulum QR'ı veya elle URL girişiyle farklı Ekiple sunucularına
  güvenli biçimde bağlanmasını sağlamak.
- Normal kurulumda hiçbir demo şirketi veya demo kaydı oluşturmamak.
- Tag bazlı GitHub Release işinin ZIP, APK ve checksum dosyalarını otomatik
  yayınlamasını sağlamak.

## Non-goals

- İlk sürümde macOS veya Linux masaüstü kurucusu sunmak.
- Docker olmadan native Windows PostgreSQL/Supabase kurulumu yapmak.
- Domain satın almak veya kullanıcı adına Cloudflare hesabı oluşturmak.
- Android dışındaki mobil platformlara binary yayınlamak.
- Kurulum paketine canlı demo verisi koymak.

## Selected approach

### Windows-first Docker appliance with a runtime-configurable APK

Release ZIP'i uygulama kaynak kodunu ve `node_modules` klasörlerini taşımak
yerine, pinlenmiş production Docker Compose tanımları, Windows kurulum scriptleri
ve yönetim araçlarını içerir. Launcher gerekli Docker imajlarını registry'den
indirir. Böylece paket küçük, tekrar üretilebilir ve güncellenebilir kalır.

APK build-time tek bir müşterinin URL'sine bağlanmaz. İlk açılışta sunucu
bağlantı bilgisi ister ve bu bilgiyi cihazda saklar. Bu yaklaşım her işletme için
ayrı APK üretme zorunluluğunu kaldırır.

Web image'i de belirli bir kuruluma ait `NEXT_PUBLIC_SUPABASE_*` değerlerini
build sırasında içine gömmez. Tarayıcı aynı origin altındaki Ekiple gateway'e
bağlanır; gateway Auth, REST, Storage ve Realtime yollarını iç Supabase
servislerine yönlendirir. Kuruluma özel public değerler yalnız sunucu başlangıç
ayarında üretilir. Böylece aynı immutable web image'i farklı işletmelerde
yeniden build edilmeden çalışır.

## Supported host

- Windows 10/11 x64.
- Donanım sanallaştırma ve WSL2 desteği.
- Minimum 4 GB RAM ve 40 GB boş SSD; kurucu 8 GB+ RAM ve 80 GB+ SSD önerir.
- İlk kurulum ve image indirme için internet bağlantısı.
- Docker Desktop lisans koşullarını kabul edebilen kullanıcı hesabı.
- Docker/WSL kurulumu ve service registration için gerektiğinde yönetici yetkisi.

ARM Windows, Windows Server ve kurumsal Docker lisans koşulları ilk sürümün
destek sınırı dışındadır ve kurucuda açıkça belirtilir.

## Release assets

Her `vX.Y.Z` tag'i aşağıdaki varlıkları üretir:

- `Ekiple-Windows-x64-vX.Y.Z.zip`
- `Ekiple-Android-vX.Y.Z.apk`
- `SHA256SUMS.txt`
- Sürüm notları ve migration/upgrade uyarıları

GitHub'ın otomatik source archive'ları kurulum paketi olarak sunulmaz; README
doğrudan yukarıdaki release asset'lerine bağlanır.

## Windows ZIP contents

```text
Ekiple/
  Kurulumu Baslat.bat
  Ekiple-Yonetim.ps1
  compose.yaml
  compose.production.yaml
  config/
  migrations/
  assets/
  tools/
  README-KURULUM.txt
  LICENSE
```

ZIP secret, gerçek domain, demo veri, veritabanı volume'u veya signing key
içermez.

## One-click installer flow

`Kurulumu Baslat.bat` versiyonlu ve release checksum'u doğrulanabilen PowerShell
yönetim scriptini çağırır. İlk sürümde Windows Authenticode sertifikası yoktur;
kullanıcı aynı launcher'ı yeniden çalıştırarak yarıda kalan kuruluma devam eder.

1. Windows sürümü, x64, RAM, disk, sanallaştırma, WSL2 ve portlar kontrol edilir.
2. Docker Desktop yoksa kullanıcı onayıyla `winget` üzerinden kurulur. WSL2 veya
   reboot gerekiyorsa kurulum durumu kaydedilir ve yeniden başlatma sonrası devam
   talimatı verilir.
   Docker Desktop ilk çalıştırmada lisans kabulü veya kullanıcı oturumu isterse
   kurucu bu ekranı kullanıcıya bırakır, tamamlandıktan sonra health check ile
   otomatik devam eder.
3. Docker engine sağlıklı olana kadar beklenir; host'a Node/pnpm kurulmaz.
4. Kurulum dizini ve veri/yedek dizini seçilir.
5. Yerel ağ modu veya internetten erişim modu seçilir.
6. Cryptographic random database, dashboard, API, JWT/signing ve internal-job
   secret'ları üretilir; örnek/default secret ile servis başlatılmaz.
7. Pinlenmiş Supabase self-host Compose tabanı ve Ekiple web/worker imajları
   çekilir.
8. Database health doğrulandıktan sonra migration'lar uygulanır. Demo seed
   çalıştırılmaz.
9. Web, Supabase, Storage ve tek-instance bakım worker'ı başlatılır.
10. Health check'ler geçince tek kullanımlık ilk owner kurulum adresi ve mobil
    bağlantı QR'ı açılır.
11. Windows yeniden başladığında stack'i başlatacak güvenli startup task/service
    kaydedilir.

Kurulum başarısız olursa hata hangi adımda olduğunu söyler, secret'ları loglamaz
ve aynı launcher kaldığı yerden tekrar çalıştırılabilir.

## Network modes

### Local network

- Panel ve API yalnız LAN adreslerinden erişilir.
- Mobil cihaz aynı Wi-Fi/LAN üzerinde olmalıdır.
- Kurucu HTTP kullanımının yalnız güvenilen yerel ağ için olduğunu açıklar.

### Public HTTPS

- Kullanıcı kendi domain/hostname ve Cloudflare Tunnel token bilgisini verir.
- Web ve Supabase/Auth için ayrı HTTPS hostname kullanılır.
- Tunnel container/service olarak çalışır; router portu açılmaz.
- Mobil veriyle QR ve API kullanımı ancak public HTTPS health check'i geçtikten
  sonra “hazır” sayılır.
- Domain satın alma, DNS zone sahipliği ve Cloudflare hesabı otomatik oluşturulmaz.

Public topolojide web ve API hostname'leri açık bir allowlist ile yapılandırılır;
Auth redirect URL'leri, CORS origin'leri, Storage URL'leri ve Realtime WebSocket
route'ları bu iki hostname'den türetilir. Kurucu TLS, Auth callback, dosya
yükleme/indirme ve Realtime smoke testlerinin tamamı geçmeden kurulumu internetten
erişime hazır olarak işaretlemez.

Çalışan/yönetici davetlerinde gerçek e-posta teslimatı açılacaksa SMTP ayarları
zorunlu tutulur. SMTP verilmezse kurucu yalnız ürün içi/QR aktivasyon akışlarını
açık bırakır; genel yeni-şirket kaydı hiçbir ağ modunda açılmaz.

## Clean first-run behavior

- Migration sonrasında organizasyon, membership, branch ve employee tabloları
  boştur.
- Kurucu, yüksek entropili ve tek kullanımlık bir bootstrap token içeren ilk
  yönetici oluşturma bağlantısı açar. Genel `/register` endpoint'i yeni şirket
  oluşturmak için herkese açık bırakılmaz.
- İlk owner kendi e-postası, parolası ve şirket adıyla organizasyonunu oluşturur.
- Bootstrap token; Auth kullanıcısı, organizasyon ve owner membership kayıtlarının
  tamamı tek başarılı onboarding akışında doğrulanmadan tüketilmiş sayılmaz. Yarım
  kalan veya hata veren deneme aynı bağlantıyla güvenle tekrar edilebilir.
- İlk owner ve şirket başarıyla oluşturulduğunda bootstrap token iptal edilir ve
  ilk-kurulum endpoint'i kapanır. Sonraki çalışan/yönetici hesapları ürünün davet
  ve kullanıcı yönetimi akışından oluşturulur.
- Owner erişimi kaybolursa `Ekiple-Yonetim.ps1` içindeki **Yönetici erişimini
  kurtar** işlemi yerel makinede yönetici onayı ister ve süreli, tek kullanımlık
  yeni bir kurtarma bağlantısı üretir. Bu işlem mevcut şirketi, kullanıcıları veya
  iş verilerini silmez.
- Demo credential veya sentetik işletme normal pakette bulunmaz.

## Generic Android APK

APK Expo/EAS production profiliyle `android.buildType=apk` kullanılarak imzalanır.
Signing keystore yalnız release secret'larında tutulur ve her sürüm aynı Android
application ID/signing identity ile üretilir.

İlk release için varsayılan application ID `com.ekiple.app` olur; Expo/EAS project
ID yayın hesabı oluşturulduğunda repo secret/config değerine bağlanır. Push
notification ilk APK'nın zorunlu parçası değildir; temel vardiya ve yoklama
akışları push servisi olmadan çalışır.

İlk açılışta uygulama şu seçenekleri gösterir:

```text
Ekiple sunucunuza bağlanın
[ Kurulum QR'ını Tara ]
[ Sunucu adresini elle gir ]
```

Bağlantı manifesti yalnız istemcide bulunması güvenli değerleri içerir:

- Web/API HTTPS origin
- Supabase public HTTPS origin
- Supabase publishable key
- Kurulumun görünen adı ve installation identifier
- Manifest sürümü

Secret/service-role key hiçbir zaman QR veya APK içinde bulunmaz. Uygulama,
hostname ve TLS bağlantısını kullanıcıya gösterir, manifest health/version
endpoint'ini doğrular ve uyumsuz server sürümünü reddeder. Public modda HTTP
adres kabul edilmez; LAN modu açık bir uyarıyla ayrı desteklenir.

Mevcut build-time `EXPO_PUBLIC_*` bağımlılığı runtime configuration store ve
Supabase client factory'ye dönüştürülür. URL/publishable key gizli değildir ancak
uygulama verisi olarak cihazda kalıcı saklanır. Kullanıcı profilden sunucu
bağlantısını sıfırlayabilir; bu işlem mevcut oturumu kapatır.

## Installation connection QR

Kurulum tamamlandığında web/installer, secret içermeyen versioned connection
manifestini QR olarak gösterir. Aynı QR owner panelinden tekrar açılabilir.
Çalışan aktivasyon QR'ı ve attendance QR'ı ile farklı prefix/schema kullanılır;
mobil uygulama yanlış QR türünü açık hata ile reddeder.

## Container and data architecture

- Supabase'in pinlenmiş resmi self-host Docker Compose yapısı temel alınır.
- Ekiple web image'i GHCR'da version tag ve immutable digest ile yayınlanır.
- Maintenance worker aynı image'in ayrı service/command'ı olarak çalışır.
- Postgres ve Storage persistent named volume/bind dizinlerinde tutulur.
- Studio ve database portları public internete açılmaz.
- Production health checks web, Auth, REST, Storage, Postgres ve worker durumunu
  kapsar.

Supabase self-host anahtarları kurulum sırasında aynı signing secret'tan
üretilir. Tarayıcı ve APK yalnız publishable/anon yetkili anahtarı alır;
service-role anahtarı sadece server/worker container'larında tutulur ve host
üzerinde kullanıcı ACL'leriyle korunur.

## Management and lifecycle

`Ekiple-Yonetim.ps1` aşağıdaki komutları sağlar:

- Durumu göster
- Servisleri başlat/durdur/yeniden başlat
- Logları güvenli biçimde görüntüle
- Şifreli/yetkisi sınırlı yedek oluştur
- Yedekten geri yükle
- Yeni release'e güncelle
- Mobil bağlantı QR'ını yeniden göster
- Yönetici erişimini kurtar
- Tanılama paketi oluştur
- Onaylı kaldırma

Kaldırma varsayılan olarak veriyi silmez. Volume/veri ve yedekleri silmek için
ayrı, açık ve tekrar onaylanan bir destructive seçenek gerekir.

## Updates and migrations

- Kurucu kurulu sürümü metadata dosyasında tutar.
- Güncelleme önce otomatik backup alır.
- Yeni image'ler digest doğrulamasıyla çekilir.
- Migration'lar ileri yönlü ve bir kez uygulanır.
- Health check başarısızsa web image önceki sürüme dönebilir; uygulanmış database
  migration'ı otomatik geri alınmaz ve release notunda uyumluluk belirtilir.

## GitHub release automation

Tag workflow'u:

1. `pnpm check`, pgTAP ve E2E kapılarını çalıştırır.
2. Version metadata'yı tag ile eşleştirir.
3. Multi-stage Dockerfile ile web/worker image'i üretip GHCR'a yollar.
4. Pinlenmiş Compose/config/script/assets ile Windows ZIP'i oluşturur.
5. Expo/EAS APK profilini çalıştırıp imzalı APK artifact'ini indirir.
6. ZIP ve APK SHA-256 değerlerini üretir.
7. Varlıkları GitHub Release'e yükler.

Release yalnız bütün artifact'ler ve smoke testler başarılıysa yayımlanır.

## Security boundaries

- Kullanıcı tarafından indirilen scriptlerin release checksum'u bulunur.
- İlk sürüm Authenticode sertifikası olmadan yayımlanır. README ve launcher,
  oluşabilecek Windows SmartScreen/bilinmeyen yayıncı uyarısını ve GitHub Release
  `SHA256SUMS.txt` ile doğrulama adımını açıkça anlatır; script gerçekte imzalı
  değilken "imzalı" olarak sunulmaz.
- Hiçbir server secret APK, QR, GitHub artifact veya log içine girmez.
- Installer-generated secret'lar Windows kullanıcı ACL'leriyle korunur.
- Bootstrap ve owner recovery tokenları loglanmaz, veritabanında düz metin
  tutulmaz, kısa ömürlü/tek kullanımlıdır ve yalnız yerel yönetim aracından
  üretilebilir.
- Docker/Studio/Postgres yönetim endpoint'leri public route edilmez.
- Cloudflare ve SMTP tokenları compose dosyasına gömülmez; protected env/secret
  dosyasında tutulur.
- Installer remote script pipe edip çalıştırmak yerine release içine alınmış,
  hash'i bilinen script ve pinlenmiş image'leri kullanır.

## Failure handling

- Docker Desktop kurulumu/reboot tek tık sürecini keserse resume state korunur.
- Yetersiz RAM/disk veya kapalı virtualization başlamadan bildirilir.
- Port/domain/TLS/SMTP hataları ilgili adımda düzeltilmek üzere gösterilir.
- Database migration başarısızsa owner onboarding açılmaz.
- APK yanlış veya ulaşılamayan sunucuda credential istemeden önce bağlantı
  doğrulaması yapar.

## Verification

- Temiz Windows 10 ve Windows 11 VM üzerinde ZIP'ten kurulum kabul testi.
- Docker Desktop yok, kurulu ve reboot gerekli senaryoları.
- Docker Desktop lisans/oturum ekranından sonra resume testi.
- Temiz database ve ilk owner registration testi.
- Owner onboarding yarıda kesildiğinde bootstrap bağlantısıyla tekrar deneme;
  başarı sonrasında token replay reddi ve genel kayıt kapalılığı testi.
- Mevcut veriyi değiştirmeden yerel owner recovery bağlantısı üretme ve süresi
  dolmuş/kullanılmış tokenı reddetme testi.
- Aynı web image'inin iki farklı secret/domain ile iki bağımsız kurulumda çalışma
  testi.
- LAN ve public HTTPS health/connectivity testleri.
- Public HTTPS üzerinde Auth callback, CORS, Storage ve Realtime WebSocket testi.
- APK'nın kurulum QR'ı ve elle URL ile bağlanma testi.
- APK'nın attendance/activation QR türlerini bağlantı QR'ından ayırma testi.
- Server/API version uyumsuzluğu testi.
- Backup/restore ve update smoke testi.
- APK'nın aynı application ID/signing identity ile üst sürüme güncellenme testi.
- Disk dolu, registry ulaşılamıyor ve migration yarıda kesiliyor hata testleri.
- Yeniden başlatma sonrası otomatik servis ayağa kalkma testi.
- ZIP/APK checksum ve Android signature doğrulaması.
- Authenticode sertifikası olmayan temiz Windows VM'de SmartScreen yönergesi ve
  checksum doğrulama kabul testi.

