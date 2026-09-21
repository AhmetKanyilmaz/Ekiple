# Mimari Karar Kayıtları

Bu klasör, uygulama planı hazırlanırken ayrı ADR belgelerine dönüştürülecek
önemli kararların indeksidir. Henüz numaralı ADR dosyaları oluşturulmamıştır.

Planlanan ADR başlıkları:

1. Next.js API üzerinden domain erişimi ve RLS savunma katmanı
2. Tenant tablolarında doğrudan `organizationId`
3. Tarihçeli employee ve manager branch assignment modeli
4. Immutable attendance event + session projection
5. Immutable adjustment + effective correction projection
6. 60 saniyelik dinamik QR ve display-device pairing
7. Organization seviyesinde tek timezone
8. Shift snapshot ve kontrollü future bulk update
9. Uygulama içi notification; e-posta/push ertelemesi
10. Türkçe-only V1 ve merkezi message catalog

Her ADR şu bölümleri içermelidir:

- Context
- Decision
- Alternatives considered
- Consequences
- Security impact
- Status
