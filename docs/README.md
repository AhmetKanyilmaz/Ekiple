# Tasarım Dokümantasyonu

Bu klasör, workforce management ve employee attendance platformunun V1 ürün,
domain ve mimari kararlarını içerir. Belgeler uygulama geliştirmesine başlamadan
önce üzerinde uzlaşılan kararların kaynak kaydıdır.

## Belgeler

- [Ürün gereksinimleri](product-requirements.md)
- [Mimari](architecture.md)
- [Domain modeli](domain-model.md)
- [Yetkilendirme](authorization.md)
- [Attendance kuralları](attendance-rules.md)
- [Vardiya kuralları](shift-rules.md)
- [QR güvenliği](qr-security.md)
- [Düzeltmeler ve audit](corrections-and-audit.md)
- [Raporlama](reporting.md)
- [Yerelleştirme](localization.md)
- [Test stratejisi](testing-strategy.md)
- [Geliştirme ortamı](development-environment.md)
- [Uygulama planı](implementation-plan.md)
- [Mimari karar kayıtları](decisions/README.md)

## Belge durumu

- Durum: Repository/tooling temeli tamamlandı; Supabase Auth ve tenant çekirdeği
  review aşamasında.
- Son karar tarihi: 21.09.2026
- V1 kullanıcı dili: Türkçe
- Kod ve teknik identifier dili: İngilizce

Bu belgeler ürün davranışları için kaynak kaydıdır. Tenant çekirdeği uygulanmış;
branch, employee, shift, QR ve attendance şemaları henüz uygulanmamıştır.

## Çalışanları CSV ile içe aktarma

Çalışanlar ekranındaki **CSV ile içe aktar** akışı, en fazla 500 çalışanı ve
başlangıç tarihli şube atamasını tek işlemde oluşturur. Önce ekrandaki şablonu
indirin; dosyayı Excel, LibreOffice veya Google Sheets ile düzenledikten sonra
**CSV UTF-8 (virgülle ayrılmış)** biçiminde kaydedin. Dosya en fazla 2 MB olabilir.

Zorunlu sütun sırası:
`employee_number, full_name, email, job_title, branch_name, assignment_type, assignment_start_date`.
`email` ve `job_title` değerleri boş bırakılabilir. `assignment_type` yalnızca
`PRIMARY` veya `SUPPORT` olabilir; şube adı Ekiple'deki şube adıyla eşleşmelidir.

Önizleme hiçbir veritabanı kaydı oluşturmaz. Hatalı satırlar düzeltilmeden toplu
aktarım başlatılamaz; uyarılar ise aktarımı engellemez. Onaylanan dosya tek bir
atomik işlemle kaydedilir ve aynı dosyanın yeniden gönderilmesi çalışanları
çoğaltmaz. E-posta yazılması kullanıcı hesabı oluşturmaz; çalışan hesabı daha
sonra tek kullanımlık aktivasyon QR'ı ile ayrıca etkinleştirilir.
