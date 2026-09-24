# Web ve mobil arayüz modernizasyonu

Tarih: 24 Eylül 2026

Durum: Tasarım yönü kullanıcı tarafından onaylandı

## Amaç

Yönetim paneli ile çalışan mobil uygulamasını aynı ürün ailesine ait hissettiren, günlük kullanımda hızlı ve okunabilir bir arayüze dönüştürmek. Görsel yenileme mevcut iş akışlarını, API sözleşmelerini, yetkilendirme kurallarını ve attendance durum makinesini değiştirmeyecek.

Başarı ölçütleri:

- Yönetici, bugünün operasyon durumunu ve müdahale gerektiren kayıtları ilk bakışta ayırt edebilmeli.
- Çalışan, o anki attendance durumunu ve kullanabileceği ana eylemi mobil uygulamada tereddüt etmeden bulabilmeli.
- Web ve mobil aynı ikon, renk, durum ve metin dilini kullanmalı.
- Hareket yalnızca navigasyon, durum değişimi ve kullanıcı eylemine geri bildirim vermeli; düşük güçlü cihazlarda akıcılığı bozmamalı.
- Klavye kullanımı, ekran okuyucu etiketleri, renk kontrastı ve azaltılmış hareket tercihleri korunmalı.

## Kapsam

### Dahil

- Web yönetim kabuğu, navigasyon ve genel bakış ekranı
- Web’deki kimlik doğrulama, onboarding, liste, form, tablo, boş durum, modal ve durum bileşenlerinin ortak görsel dili
- QR eşleştirme ve QR gösterim ekranlarının görsel uyumu
- Mobil uygulama kabuğu, üst bar, alt navigasyon ve altı çalışan ekranı
- Gerçek SVG ikonlar, ortak tasarım tokenları ve ölçülü mikro animasyonlar
- Responsive davranış, erişilebilir odak stilleri ve azaltılmış hareket desteği

### Hariç

- Yeni ürün özelliği veya ekran akışı
- API, veritabanı, RLS, authentication veya attendance kurallarında değişiklik
- Karanlık tema
- Grafik/analitik kütüphanesi
- Sürekli çalışan dekoratif animasyonlar
- Ağdan çalışma zamanında indirilen font veya görsel varlıklar

## Tasarım yönü: Operasyon Masası

Arayüz, küçük işletmenin günlük vardiya akışını yöneten sakin ve güvenilir bir operasyon aracı gibi davranacak. Ayırt edici unsur; kart koleksiyonu yerine zaman, durum ve istisnaları öne çıkaran operasyon şeritleri, satırlar ve net bölümlendirme olacak.

### Öz eleştiri ve revizyon

İlk mevcut tasarım çok sayıda eş biçimli beyaz kart, yüksek border radius ve genel amaçlı zümrüt tonları kullanıyor. Bu, tipik bir hazır SaaS paneli görünümü oluşturuyor. Yeni tasarımda:

- Her içerik karta alınmayacak; tablo, liste satırı, bölünmüş panel ve metrik şeridi kullanılacak.
- Gradient, dekoratif ışık lekesi ve gereksiz gölge kullanılmayacak.
- Büyük pazarlama başlıkları ve her bölümde büyük harfli üst etiketler kaldırılacak.
- Tekrarlanan `fade + slide-up` girişleri yerine yalnızca bir sayfa geçişi ve kullanıcı eylemine bağlı hareket kullanılacak.
- Köşe yarıçapı hiyerarşik olacak: kontroller 8–10 px, yüzeyler 12–16 px, yalnızca modal ve mobil ana durum yüzeyi 18–20 px.

## Tasarım tokenları

### Renkler

| Token     | Değer     | Kullanım                                           |
| --------- | --------- | -------------------------------------------------- |
| `ink`     | `#172321` | Ana metin ve yüksek kontrastlı içerik              |
| `spruce`  | `#123F38` | Web navigasyonu, ana eylem ve marka yüzeyi         |
| `signal`  | `#087A70` | Seçili durum, bağlantı, odak ve olumlu canlı durum |
| `canvas`  | `#F3F6F5` | Ana çalışma zemini                                 |
| `line`    | `#D7E0DD` | Ayırıcılar ve kontrol sınırları                    |
| `warning` | `#C47420` | Gecikme, plansız giriş ve inceleme gereken durum   |

Kritik hata ve reddetme durumlarında `#B54747`; başarı arka planında `#E8F4F0`; uyarı arka planında `#FFF4E5` kullanılacak. Renk tek başına anlam taşımayacak; ikon ve metin etiketi eşlik edecek.

### Tipografi

- Birincil yazı ailesi: yerel olarak paketlenen **IBM Plex Sans**.
- Gövde metni: 14–16 px, 400/500 ağırlık.
- Başlıklar: 20–32 px, 600/700 ağırlık; dar harf aralığı yalnızca büyük başlıklarda.
- Saat, süre ve puantaj rakamlarında `tabular-nums` kullanılacak.
- Arayüz etiketleri sentence case olacak; dekoratif büyük harf ve geniş tracking kullanılmayacak.
- Mobil uygulama fontları uygulama paketiyle gelecek; çalışma zamanında ağ isteği yapılmayacak.

### Boşluk ve yüzey

- Temel boşluk birimi 4 px; ana ritim 8/12/16/24/32 px.
- İçerik satırları ve tablolarda yoğunluk, büyük kart boşluklarına tercih edilecek.
- Gölge yalnızca modal, açılır yüzey ve mobilde zeminden gerçekten ayrılması gereken katmanda kullanılacak.
- Masaüstü içerik genişliği yaklaşık 1440 px ile sınırlandırılacak; tablo ekranları mevcut alanı daha verimli kullanacak.

## İkon sistemi

Web’de `lucide-react`, mobilde `lucide-react-native` ve `react-native-svg` kullanılacak. İkonlar genel paket girişinden dinamik adla çağrılmayacak; her ikon kendi modülünden import edilerek bundle boyutu sınırlandırılacak.

Temel eşlemeler:

| Kavram               | İkon                  |
| -------------------- | --------------------- |
| Genel bakış          | `LayoutDashboard`     |
| Şubeler              | `MapPin`              |
| Çalışanlar           | `UsersRound`          |
| Vardiya planı        | `CalendarDays`        |
| QR ekranları / devam | `ScanLine`            |
| Düzeltme talepleri   | `ClipboardPenLine`    |
| İzin                 | `CalendarOff`         |
| Raporlar             | `ChartNoAxesCombined` |
| Bildirimler          | `Bell`                |
| Profil               | `UserRound`           |
| Çıkış                | `LogOut`              |

İkonlar yalnızca tanıma ve taramayı hızlandırdığı yerde kullanılacak. Metinsiz butonlarda erişilebilir ad zorunlu olacak; dekoratif ikonlar erişilebilirlik ağacından çıkarılacak.

## Web deneyimi

### Yönetim kabuğu

- Masaüstünde 248 px koyu petrol navigasyon rayı kullanılacak.
- Organizasyon adı ve oturum bilgisi navigasyonun üst ve alt bölümlerine yerleşecek.
- Aktif menü öğesi dolu bir kart yerine sol durum çizgisi, yüksek kontrastlı metin ve sınırlı ton farkıyla belirtilecek.
- Küçük ekranlarda navigasyon yatay taşan düğmeler yerine açılır mobil menüye dönüşecek.
- Navigasyon rotası istemci tarafında okunarak `aria-current="page"` üretilecek.

### Genel bakış

- Altı ayrı metrik kart yerine tek bir operasyon şeridi kullanılacak.
- Canlı çalışanlar ana panelde satır tabanlı gösterilecek; durum, şube ve giriş saati aynı görsel hiyerarşide okunacak.
- “İnceleme gerekenler” paneli sayı, neden ve doğrudan eylem bağlantısını birlikte gösterecek.
- Plansız giriş ve şube uyumsuzluğu gibi istisnalar amber durum diliyle, eksik çıkış kritik durum diliyle gösterilecek.

### Diğer yönetim ekranları

- Sayfa başlığı, açıklama ve birincil eylem için ortak `PageHeader` düzeni kullanılacak.
- Form kontrolleri, butonlar, bildirimler, boş durumlar, durum rozetleri ve modal yüzeyleri ortak sınıflara taşınacak.
- Listeler varsayılan olarak satır/tablo yapısı kullanacak; yalnızca tekil özet veya eylem grupları yüzey olacak.
- QR gösterim ekranında 60 saniyelik yenilenme göstergesi korunacak ve daha okunabilir bir zaman göstergesine dönüştürülecek.

## Mobil deneyim

### Uygulama kabuğu

- Üst bar şirket adı, bildirim ikonu ve profil erişimini taşıyacak.
- Alt navigasyondaki Unicode semboller gerçek Lucide ikonlarla değiştirilecek.
- Seçili sekme yalnızca renkle değil, üst gösterge çizgisi ve metin ağırlığıyla da belirtilecek.
- Profil sekmesi alt navigasyonda kalacak; bildirimler üst bardan açılacak.

### Devam ekranı

- En üstte mevcut attendance durumunu, geçen süreyi, şubeyi ve ana eylemi bir araya getiren canlı durum yüzeyi yer alacak.
- QR okutma, mola başlatma/bitirme ve çıkış eylemleri durum makinesine uygun tek birincil eylem olarak sunulacak.
- Vardiyasız veya farklı şubede giriş gibi izin verilen uyumsuzluklar işlem öncesi/sonrası açık metinli uyarı olarak gösterilecek.
- Sonraki vardiya ve yakın geçmiş, ana eylemden görsel olarak daha düşük öncelikte kalacak.

### Diğer mobil ekranlar

- Vardiyalar tarih gruplarıyla; geçmiş attendance kayıtları zaman çizgisi mantığıyla sunulacak.
- Talep ve izin akışları aynı form, ek dosya ve durum bileşenlerini paylaşacak.
- Profil ekranı kimlik, çalışan numarası, görev ve hesap durumunu düzenli bir bilgi listesi halinde gösterecek.
- Boş ve hata durumları kullanıcıya bir sonraki uygulanabilir adımı söyleyecek.

## Hareket sistemi

### Web

- CSS `transform` ve `opacity` özellikleri kullanılacak; layout tetikleyen animasyonlardan kaçınılacak.
- Etkileşim geçişleri 140–180 ms, panel/sayfa geçişleri 180–220 ms olacak.
- Buton basma, navigasyon seçimi, modal açılması ve başarı/hata geri bildirimi hareket alacak.
- `motion-safe` ile opt-in yapılacak; `prefers-reduced-motion` durumunda süreler sıfırlanacak.
- Sürekli dekoratif animasyon ve her karta ayrı giriş animasyonu olmayacak.

### Mobil

- React Native `Animated` kullanılacak; ek animasyon kütüphanesi eklenmeyecek.
- Sekme içeriği değişiminde 8 px’den kısa translate ve opacity geçişi uygulanacak.
- Basılabilir ana eylemde küçük ölçek/opacity geri bildirimi kullanılacak.
- `useNativeDriver: true` ile yalnızca `transform` ve `opacity` canlandırılacak.
- `AccessibilityInfo.isReduceMotionEnabled()` sonucu hareket yardımcı bileşenine aktarılacak; azaltılmış harekette içerik doğrudan son durumunda gösterilecek.

## Bileşen sınırları

### Web

- `DashboardShell`: masaüstü/mobil kabuk ve organizasyon bağlamı
- `DashboardNavigation`: rol tabanlı menü, aktif rota ve ikonlar
- `PageHeader`: başlık, açıklama ve birincil eylem alanı
- `StatusBadge`: semantik attendance/izin/talep durumları
- `MetricStrip`: yoğun operasyon özeti
- `IconButton`: erişilebilir ikon düğmesi
- `MotionSurface`: azaltılmış hareketi gözeten sınırlı giriş/etkileşim yüzeyi

Sunucu bileşenleri veri yüklemeye devam edecek. Yalnızca aktif rota ve etkileşim gereken küçük kabuk parçaları istemci bileşeni olacak.

### Mobil

- `AppHeader`: şirket, bildirim ve profil erişimi
- `BottomNavigation`: ikonlu sekmeler ve erişilebilir seçili durum
- `MotionView`: native-driver tabanlı kısa geçiş ve azaltılmış hareket davranışı
- `PressableSurface`: tutarlı basma geri bildirimi
- `StatusBadge`, `InfoRow` ve `EmptyState`: ekranlar arası ortak bilgi dili

Ekranların veri yükleme ve iş kuralı fonksiyonları bu sunum bileşenlerinden ayrı kalacak.

## Bağımlılık kararı

Eklenecek üretim bağımlılıkları yalnızca ortak ikon ve yerel font ihtiyaçlarıyla sınırlı olacak:

- Web: `lucide-react`, yerel IBM Plex Sans paketi
- Mobil: `lucide-react-native`, `react-native-svg`, `expo-font`, yerel IBM Plex Sans font paketi

Framer Motion, React Native Reanimated veya hazır dashboard tema paketi eklenmeyecek.

## Erişilebilirlik

- Tüm etkileşimli öğelerde görünür klavye odağı olacak.
- İkon düğmeleri erişilebilir ad taşıyacak; sekmeler `selected` durumunu bildirecek.
- Minimum dokunma hedefi mobilde 44×44 px olacak.
- Metin ve ana kontroller WCAG AA kontrastını hedefleyecek.
- Durumlar renk yanında ikon ve metinle belirtilecek.
- Hata mesajları sorunu ve düzeltme yolunu açıkça söyleyecek.
- Azaltılmış hareket tercihi web ve mobilde uygulanacak.

## Test ve doğrulama

- Navigasyon yapılandırmasının role göre doğru öğeleri üretmesi unit test ile korunacak.
- Aktif web rotasının `aria-current` üretmesi ve mobil sekmenin erişilebilir seçili durum bildirmesi test edilecek.
- Hareket yardımcılarının azaltılmış hareket tercihinde animasyonu atlaması test edilecek.
- Mevcut iş mantığı testleri değiştirilmeden çalıştırılacak.
- `pnpm format:check`, `pnpm lint`, `pnpm typecheck`, `pnpm test` ve `pnpm build` çalıştırılacak.
- Expo iOS ve Android export adımlarıyla ikon/font/native bağımlılık çözümlemesi doğrulanacak.
- Web kritik ekranları masaüstü ve mobil genişliklerde; mobil ekranlar en az bir iPhone ve Android görünümünde görsel olarak incelenecek.

## Uygulama sırası

1. Tasarım tokenları, fontlar ve ikon bağımlılıkları
2. Web yönetim kabuğu ve ortak bileşenler
3. Web genel bakış ve yönetim ekranlarının ortak görsel dile geçirilmesi
4. Login, onboarding, davet, eşleştirme ve QR gösterim ekranları
5. Mobil tokenlar, hareket yardımcıları, üst bar ve alt navigasyon
6. Mobil devam, vardiya, geçmiş, talep, bildirim ve profil ekranları
7. Erişilebilirlik, reduced-motion, responsive ve performans kontrolü
8. Tam test/build/export ve görsel kalite incelemesi

## Korunacak davranışlar

- QR kodu 60 saniyede bir yenilenmeye devam edecek.
- Vardiyasız girişe izin verilecek ve uyumsuzluk yönetici tarafında görünür kalacak.
- Başka şubede çalışma tek attendance akışı içinde işaretlenecek.
- AttendanceSession üzerindeki tarihsel branch bilgisi ve raporlama davranışı değişmeyecek.
- İzin, düzeltme, puantaj, branch yetkisi ve multi-tenant güvenlik kuralları aynen korunacak.
