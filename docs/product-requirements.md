# V1 Ürün Gereksinimleri

## 1. Ürün amacı

Ürün, Türkiye'deki küçük işletmeler için açık kaynaklı bir workforce management
ve employee attendance platformudur. Sistem iki ana istemciden oluşur:

1. Owner ve manager'lar için Next.js web yönetim paneli
2. Employee'ler için Expo React Native mobil uygulaması

Proje herkese açık GitHub portföy projesi olarak yayımlanabilir, demo ortamına
kurulabilir ve başka geliştiriciler tarafından belgelenmiş adımlarla yerelde
çalıştırılabilir olmalıdır.

## 2. V1 rolleri

### Owner

- Organizasyon bilgilerini ve ayarlarını yönetir.
- Şubeleri ve çalışanları yönetir.
- Employee aktif/pasif durumunu yönetir.
- Manager rolü ve manager şube yetkilerini yönetir.
- Organizasyon genelindeki vardiya, attendance, düzeltme, rapor ve audit
  kayıtlarına erişir.
- QR giriş noktalarını ve bağlı QR ekranlarını yönetir.

### Manager

- Yalnızca tarihsel olarak aktif atamasının bulunduğu şubelere erişir.
- Yetki kapsamındaki çalışanların operasyonel bilgilerini yönetir.
- Vardiya planlar ve atar.
- Şubeye özel shift template ve QR giriş noktalarını yönetir.
- Yetkili şubedeki attendance kayıtlarını ve düzeltme taleplerini inceler.
- Yetkili şube raporlarını görüntüler.

### Employee

- Mobil uygulamada oturum açar.
- Bugünkü ve yaklaşan vardiyalarını görür.
- Dinamik QR ile işe giriş ve işten çıkış yapar.
- Mola başlatır ve bitirir.
- Kendi attendance ve mola geçmişini görür.
- Düzeltme ve mazeret talebi oluşturur.
- Bildirimlerini ve temel profil bilgilerini görür.
- Parolasını değiştirir ve çıkış yapar.

Owner ve manager rolleri attendance takibiyle birbirini dışlamaz. Bir owner veya
manager, isteğe bağlı bağlı bir `Employee` profiline sahip olabilir.

## 3. V1 modülleri

1. Authentication
2. Organization ve organization membership
3. Branch
4. Employee
5. Tarihçeli employee branch assignment
6. Tarihçeli manager branch assignment
7. Shift template
8. Shift assignment ve toplu planlama
9. Dinamik QR entry point ve display device eşleştirme
10. Attendance session ve event
11. Break yönetimi
12. Correction ve absence excuse talepleri
13. Attendance adjustment
14. Audit log
15. Uygulama içi notification
16. Raporlar ve CSV export

## 4. Temel ürün davranışları

- V1 kullanıcı arayüzü tamamen Türkçedir.
- Kullanıcı başına V1'de en fazla bir aktif organization membership bulunur.
- Aynı organizasyon içindeki şube değişiklikleri membership'i değiştirmez.
- Employee şube atamaları tarihçelidir; geçmiş kayıtlar silinmez.
- Bir employee'in aynı anda bir ana ve birden fazla destek/geçici şube ataması
  olabilir.
- Vardiya ve gerçekleşen attendance birbirinden ayrı kavramlardır.
- Vardiyası olmayan employee yetkili şubede attendance başlatabilir; bu kayıt
  "Plansız çalışma" olarak görünür.
- Attendance işlemleri çevrim içidir ve kritik zamanlar sunucudan alınır.
- Check-in ve check-out için QR gerekir; mola işlemlerinde QR gerekmez.
- Normal attendance event'leri ve onaylanmış adjustment kayıtları değişmezdir.
- Employee ve diğer tarihsel kaynaklar kalıcı olarak silinmek yerine pasif,
  iptal veya sona ermiş duruma geçirilir.

## 5. Admin genel bakış metrikleri

Canlı gösterimler kesin iş anlamlarına sahip olmalıdır:

- Toplam aktif çalışan
- Şu anda çalışan
- Molada
- Girişi geciken
- Olası çıkış eksiği
- Plansız çalışan
- Şube uyuşmazlığı bulunan session
- Bekleyen düzeltme/mazeret talebi

Vardiya devam ederken henüz giriş yapmamış employee için "İşe gelmedi" yerine
"Girişi gecikti" kullanılır. "İşe gelmedi" yalnızca vardiya tamamlandığı hâlde
hiç session oluşmadığında kesinleşir.

## 6. Mobil ana ekran davranışı

Mobil ana ekran bugünkü durumu önceliklendirir:

- Check-in öncesi: vardiya, şube ve "QR Kod Tara"
- Çalışırken: giriş zamanı, geçen süre, "Mola Başlat" ve QR ile "İşten Çık"
- Moladayken: mola başlangıcı, geçen mola süresi ve "Molayı Bitir"
- Pasif employee: attendance işlemlerini kapatan açık durum mesajı
- Eksik geçmiş kayıt: düzeltme talebine yönlendiren uyarı

## 7. V1 dışında kalanlar

- Face recognition, fingerprint ve zorunlu selfie
- GPS doğrulaması veya sürekli konum takibi
- Payroll
- Tam izin ve sağlık raporu yönetimi
- Sağlık raporu dosyası yükleme
- AI shift optimization
- Shift marketplace ve shift swapping
- Çoklu organizasyon seçici
- Şube bazlı farklı saat dilimi
- Basılı/statik QR alternatifi
- Google veya Apple ile giriş
- Subscription/payment
- Push ve e-posta notification
- Gelişmiş analytics ve accounting entegrasyonları

Dinamik, 60 saniyede dönen QR V1 kapsamındadır ve eski statik QR kararı artık
geçerli değildir.
