# Tasarım Dokümantasyonu

Bu klasör, workforce management ve employee attendance platformunun V1 ürün,
domain ve mimari kararlarını içerir. Belgeler uygulama geliştirmesine başlamadan
önce üzerinde uzlaşılan kararların kaynak kaydıdır.

## Belgeler

- [Canlı Demo ve paylaşılan sentetik ortam](../README.md#canlı-demo) — saatlik
  sıfırlama, yayın durumu ve temiz kurulumdan farkı
- [Windows ZIP ve Android APK sürüm bölümü](../README.md#windows-zip-ve-android-apk)
  — gelecekteki indirme şablonları; henüz yayımlanmış paket yok
- [Self-hosting ve temiz kurulum](self-hosting.md)
- [Demo operasyonları](demo-operations.md) — yalnız ayrı demo ortamı için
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
