# Operasyon Merkezi Tasarımı

**Tarih:** 3 Aralık 2026  
**Durum:** Uygulamaya hazır

## Amaç

Ekiple'de zaten bulunan vardiya izleme, no-show uyarıları, devam anomalileri,
izin/düzeltme talepleri, bildirimler ve puantaj kapatma özelliklerini yöneticinin
tek ekrandan takip edip çözüme götürebileceği bir operasyon akışında birleştirmek.

Başarı ölçütü, yöneticinin "bugün neye müdahale etmeliyim?" sorusunun cevabını
dashboard metriklerinden ayrı ekranlara dağılmadan görebilmesi ve her kayıttan
doğru çözüm ekranına ilerleyebilmesidir.

## Mevcut durum

- Dashboard canlı çalışanları, gecikenleri, plansız girişleri, şube
  uyuşmazlıklarını, eksik çıkışları ve no-show uyarılarını gösteriyor.
- Bildirim, isteğe bağlı Expo push, vardiya hatırlatma ve no-show worker altyapısı
  uygulanmış durumda.
- Puantaj dönemi kapatma, engel kontrolü, snapshot ve yeniden açma akışı raporlar
  ekranında uygulanmış durumda.
- Sorunlar görünür olsa da farklı ekranlara dağılmış; tek bir öncelikli iş kuyruğu
  ve bildirimden güvenli hedefe ilerleme deneyimi yok.

## Yaklaşımlar

### 1. Yeni olay/incident veri modeli

Her anomaliden kalıcı bir operasyon olayı üretmek; sahip atama, yorum ve çözüm
durumu eklemek. Uzun vadede güçlüdür ancak mevcut kaynak tablolarla ikinci bir
durum makinesi yaratır ve bu sürümün kapsamını gereksiz büyütür.

### 2. Dashboard'u büyütmek

Tüm sorunları ana dashboard'a eklemek hızlıdır fakat dashboard zaten yoğun;
filtreleme, önceliklendirme ve geçmişe dönük inceleme için zayıf kalır.

### 3. Kaynak tablolardan türetilen Operasyon Merkezi — seçilen

Mevcut no-show, attendance, correction ve leave kayıtlarını sunucu tarafında
tek bir normalize edilmiş görünümde birleştirir. Yeni iş kuralı veya kopya veri
oluşturmaz; her öğe mevcut çözüm ekranına gider. Bildirim payload'ları da izinli
uygulama içi hedeflere çevrilir. Ürün değerini en düşük veri ve güvenlik riskiyle
sağladığı için bu yaklaşım seçildi.

## Kapsam

### Operasyon Merkezi

Yeni `/dashboard/operations` ekranı owner ve manager kullanıcılarına açıktır.
Ekran aşağıdaki açık işleri tek listede gösterir:

- Girişi geciken/no-show vardiyalar
- Olası eksik çıkışlar
- Plansız girişler
- Giriş veya çıkış şubesi uyuşmazlıkları
- Bekleyen devam düzeltmeleri
- Bekleyen izin talepleri

Üst bölümde toplam açık iş ve kategori sayaçları bulunur. Liste önem derecesi,
kategori ve şubeye göre filtrelenebilir. Varsayılan sıralama önce kritik önem,
sonra en eski açık kayıt şeklindedir. Her öğe çalışan, şube, zaman, kısa neden ve
"İncele" eylemi gösterir. Eylem mevcut vardiya, rapor, düzeltme veya izin
ekranına gider; bu sürüm yeni onay/ret endpoint'i oluşturmaz.

Dashboard, ayrıntılı listeleri çoğaltmak yerine özet sayaç ve Operasyon
Merkezi'ne geçiş sunar. Mevcut no-show bölümü korunabilir ancak ana çözüm yolu
Operasyon Merkezi olur.

### Bildirim yönlendirmesi

Bildirim satırı seçildiğinde önce okundu olarak işaretlenir, ardından yalnızca
uygulamanın izin verdiği dashboard hedeflerinden birine gidilir. Payload'daki
ham URL doğrudan kullanılmaz. Bilinen bildirim türü/payload eşleşmesi yoksa
kullanıcı bildirim listesinde kalır.

### Puantaj kapatma bağlantısı

Operasyon Merkezi, ay sonu kapatma kurallarını kopyalamaz. Eksik çıkış ve bekleyen
talepler ilgili çözüm ekranlarına yönlenir; dönem kapatma ve engel listesi mevcut
Raporlar ekranında kalır. Operasyon ekranında Raporlar/Puantaj bağlantısı bulunur.

## Yetki ve güvenlik

- Employee rolü Operasyon Merkezi'ne erişemez.
- Veriler mevcut Supabase RLS kapsamından okunur; istemciden organization veya
  yetkili branch bilgisi kabul edilmez.
- Bildirim hedefleri sabit bir allowlist ile üretilir; payload kaynaklı açık
  yönlendirme yapılmaz.
- Kayıtların çözümlenmesi mevcut yetkili endpoint'ler ve ekranlarda gerçekleşir.

## Sınır dışı

- Operasyon olayına kişi atama, yorum, SLA veya ayrı çözüm durumu
- SMS/e-posta teslimatı
- Mevcut puantaj kapatma modelinin değiştirilmesi
- Yeni attendance veya izin mutasyon endpoint'leri
- Çalışan performans puanı üretmek

## Test ve kabul

- Normalize etme, önem/sıralama, filtreleme ve güvenli bildirim hedefi birim
  testleriyle doğrulanır.
- Owner/manager ekranı görebilir; employee yönlendirilir veya erişemez.
- Kategori filtreleri ve çözüm bağlantıları Playwright ile doğrulanır.
- Mevcut veritabanı, contract, mobil ve web testleri gerilemeden geçer.
- Üretim build'i ve biçim/lint/typecheck kontrolleri başarılı olur.

