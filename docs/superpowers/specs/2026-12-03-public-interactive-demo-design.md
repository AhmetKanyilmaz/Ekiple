# Public Interactive Demo Design

## Intent

Ekiple'nin GitHub README'sinden açılan canlı demosu, ürünü değerlendiren bir
ziyaretçiye hazır ve gerçekçi bir kafe zincirini `OWNER` rolüyle sunmalıdır.
Ziyaretçi yalnızca ekranları görmekle kalmamalı; çalışan ekleme, manager yetkisi
verme, vardiya planlama, izin ve düzeltme inceleme, duyuru, belge, QR ve rapor
akışlarını gerçekten kullanabilmelidir.

Repository'yi indirip kendi ortamında kuran kullanıcı ise demo verisiyle değil,
`/register` üzerinden oluşturacağı temiz bir işletmeyle başlamalıdır.

## Goals

- README'den tek tıkla açılan, sentetik verilerle dolu bir canlı demo sağlamak.
- Paylaşılan demo owner hesabına ürün içindeki bütün yönetim özelliklerini açmak.
- Demo verisini ayrı bir Supabase projesi/ortamında tutmak.
- Demo ortamını belirli aralıklarla bilinen başlangıç durumuna geri döndürmek.
- Normal self-host ve yerel kurulumları demo şirketi oluşturmadan temiz başlatmak.
- Demo hesaplarını, sentetik olduklarını ve sıfırlama davranışını açıkça belirtmek.

## Non-goals

- Her ziyaretçi için ayrı tenant üretmek.
- Demo ortamını gerçek müşteri verisi için kullanılabilir hale getirmek.
- Demo içinde gerçek e-posta, SMS veya push teslimatı yapmak.
- Demo reset mekanizmasını normal production kurulumlarına taşımak.

## Selected approach

### Dedicated mutable demo environment with scheduled reset

Canlı demo, normal dağıtımdan ayrı bir web deployment ve yalnızca demo için
kullanılan throwaway bir Supabase projesi kullanır. Ortak owner hesabı bütün
işletme özelliklerini değiştirebilir. Demo projesi saatlik olarak başlangıç
durumuna döndürülür. Arayüzde demo verisinin geçici olduğu ve bir sonraki
sıfırlamanın zamanı görünür.

Bu yaklaşım salt okunur demodan daha güçlüdür çünkü ziyaretçi gerçek iş akışlarını
deneyebilir. Ziyaretçi başına tenant yaklaşımından daha basit ve daha düşük
maliyetlidir. Paylaşılan verinin bozulma riski periyodik reset ve hesap korumalarıyla
sınırlandırılır.

## Environment separation

### Normal installation

- Migration'lar yalnızca şema, fonksiyon, RLS ve sistem tanımlarını kurar.
- Varsayılan `supabase db reset` hiçbir organizasyon, kullanıcı, şube veya çalışan
  oluşturmaz.
- İlk kullanıcı `/register` üzerinden owner ve organizasyonunu oluşturur.
- Demo kimlik bilgileri normal environment dosyalarında bulunmaz.

### Public demo

- Ayrı Supabase URL, publishable key ve secret key kullanır.
- Ayrı web deployment'ı `DEMO_MODE=true` ile çalışır.
- Demo seed/reset yalnızca bu environment'ta çalıştırılabilir.
- Demo için kullanılan service-role ve reset secret'ları repository'ye yazılmaz.
- `/register` hem UI hem server tarafında kapalıdır; ziyaretçiler demo dışında
  kalıcı tenant veya auth hesabı oluşturamaz.

## Demo dataset

Başlangıç verisi `Demo Kafe Zinciri` adlı tek sentetik organizasyon oluşturur.

- Owner: ortak canlı demo hesabı.
- İki aktif şube: Kadıköy ve Beşiktaş.
- Her şubede bir manager ve birkaç çalışan.
- Ana ve destek şube atamaları; birden fazla şubeye yetkili manager örneği.
- Gündüz ve gece vardiyası şablonları.
- Bugün, geçmiş ve gelecek tarihli vardiyalar.
- Çalışıyor, molada, tamamlanmış, plansız ve şube uyumsuz attendance örnekleri.
- Giriş yapmama ve eksik çıkış operasyon kayıtları.
- Bekleyen, onaylanan, reddedilen ve iptal edilen izin talepleri.
- Yıllık izin bakiyeleri ve örnek izin belgesi metadata'sı.
- Bekleyen ve sonuçlanmış düzeltme talepleri.
- Organizasyon ve şube hedefli duyurular; okunma örnekleri.
- Geçerli ve süresi yaklaşan çalışan belgeleri.
- Okunmuş ve okunmamış bildirimler.
- Rapor ve puantaj ekranlarını dolduracak geçmiş kayıtlar.

Tarihe bağlı kayıtlar sabit tarihler yerine reset anına göre üretilir; böylece
dashboard, Operasyon Merkezi ve yaklaşan işler her zaman anlamlı görünür.

## Reset behavior

- Scheduler/CI işi, yalnızca dedicated demo project ref'i hedefleyen
  `supabase db reset --remote --yes --sql-paths ...` akışını saatte bir çalıştırır.
- Remote reset bütün kullanıcı şemalarını düşürür ve migration'ları yeniden
  uygular. Ardından Auth kullanıcıları reconcile edilir; onların sabit kimliklerine
  bağlı ayrı demo tenant seed'i transaction içinde yüklenir. Böylece foreign-key
  sırası korunur ve attendance/audit değişmezlik trigger'larını bypass eden
  uygulama içi bir silme kapısı oluşturulmaz.
- Hedef project ref ve database parolası yalnız CI secret'larında tutulur. İş,
  production project ref'iyle eşleşirse çalışmayı reddeder.
- CI concurrency kilidi aynı anda yalnız bir reset çalışmasına izin verir.
- Database resetinden sonra server-side reconcile script'i Supabase Auth Admin
  API ile ortak demo kullanıcılarını bilinen e-posta, parola, metadata ve aktif
  durumuna getirir; demo sırasında oluşmuş işaretli auth hesaplarını temizler.
  Tenant seed'i ancak bu adım başarıyla tamamlandıktan sonra çalışır.
- Storage nesneleri SQL ile silinmez. Reconcile script'i Storage API ile yalnız
  demo prefix'indeki nesneleri temizler ve örnek PDF/görselleri yeniden yükler.
- DB, Auth ve Storage tek transaction olamadığı için reset boyunca demo bakım
  durumundadır. Web uygulaması backend geçici olarak erişilemezken “Demo
  yenileniyor” ekranı gösterir; reconcile ve doğrulama tamamlanınca normal akış
  yeniden açılır.
- Her adım tekrar çalıştırılabilir/idempotent olur. Bir adım başarısızsa job
  başarısız sayılır ve aynı reset güvenle yeniden çalıştırılabilir.
- UI, demo verisinin saatlik sıfırlandığını, paylaşılan hesabı başka kişilerin de
  aynı anda kullanabileceğini ve değişikliklerin kalıcı olmadığını bildirir.

## Demo safeguards

Ziyaretçi işletme özelliklerini serbestçe kullanır. Ancak ortak demoyu başkalarına
kapatabilecek altyapısal işlemler demo modunda engellenir:

- Demo owner hesabının e-posta/parolasını değiştirmek veya hesabı silmek.
- Son demo owner membership'ini kapatmak.
- Demo organizasyonunu silmek.
- Demo reset job'ı veya server/CI secret'larına istemciden erişmek.
- Gerçek e-posta, SMS ve push teslimatı.

Bu korumalar yalnız UI'da değil ilgili Route Handler/RPC/Auth yollarında da
uygulanır. Paylaşılan hesabın mevcut access token'ları kısa ömürlü tutulur ve
reset sonrasında yeniden giriş gerekebilir.

Demo ziyaretçisi çalışanı e-postasız oluşturabilir veya uygulama içi aktivasyon
QR'ı üretebilir. Demo modunda dış adrese gerçek invite e-postası gönderilmez;
e-posta gerektiren sentetik hesaplar kontrollü `.invalid` adreslerle oluşturulur
ve reset envanterine işaretlenir.

Çalışan, şube, manager yetkisi, vardiya, izin, düzeltme, belge, duyuru, QR ve
raporlama işlemleri açık kalır. Rate limit'ler demo için makul seviyede korunur.

## Repository and README experience

- Mevcut otomatik `supabase/seed.sql` normal kurulumdan ayrılır.
- Demo dataset ayrı, açıkça sentetik bir seed/reset kaynağı olur.
- README'de `Canlı Demo` bağlantısı, owner hesabı ve parolası yer alır.
- README, demo verisinin saatlik sıfırlandığını ve gerçek veri girilmemesi
  gerektiğini belirtir.
- Normal kurulum adımları `/register` ile temiz işletme oluşturmayı anlatır.
- İsteğe bağlı geliştirici demo seed komutu ayrıca belgelenebilir; varsayılan
  kurulum bunu çalıştırmaz.
- Canlı demo domain'i, scheduler sağlayıcısı ve yayımlanacak ortak demo giriş
  bilgileri deployment aşamasında seçilip README placeholder'larının yerini alır.

## Failure handling

- Demo seed/reset doğrulaması her vitrin senaryosu için sabit minimum sayıları,
  referential bütünlüğü, bilinen Auth kullanıcılarını ve indirilebilir Storage
  fixture'larını kontrol eder.
- Reset endpoint'i güvenli hata döndürür ve secret/veri ayrıntısı loglamaz.
- Demo web uygulaması backend'e ulaşamazsa demo banner'ı yanlış bir başarı durumu
  göstermez.
- Reset sırasında kısa süreli istek hataları kullanıcıya demo ortamının
  yenilendiği mesajıyla açıklanır.

## Verification

- Temiz kurulum testinde migration sonrasında organizasyon ve demo kullanıcı
  bulunmadığı doğrulanır.
- Demo seed testinde iki şube, roller ve bütün vitrin senaryoları doğrulanır.
- Reset ikinci kez çalıştırıldığında aynı başlangıç durumunu üretmelidir.
- Reset komutu demo project ref dışındaki bir hedefle çalışmayı reddetmelidir.
- Demo modunda registration ve gerçek dış e-posta teslimatı reddedilmelidir.
- Owner E2E testi çalışan ekleme, manager atama ve vardiya oluşturma gibi temsilci
  mutasyonları gerçek demo dataset'i üzerinde çalıştırmalıdır.
- Reset sonrasında dashboard ve Operasyon Merkezi'nin bütün vitrin kategorileri
  E2E ile dolu olarak doğrulanmalıdır.
- Normal `pnpm check`, pgTAP ve production build kapıları korunur.

