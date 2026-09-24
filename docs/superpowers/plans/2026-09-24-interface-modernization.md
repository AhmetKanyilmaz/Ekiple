# Interface Modernization Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Web yönetim paneli ile Expo çalışan uygulamasını ortak, erişilebilir ve performanslı “Operasyon Masası” tasarım diline geçirmek.

**Architecture:** Mevcut sunucu bileşenleri, API çağrıları ve attendance iş kuralları korunacak; sunum katmanı küçük, odaklı web ve mobil UI bileşenlerine ayrılacak. Web hareketleri CSS `motion-safe`/`prefers-reduced-motion`, mobil hareketleri React Native `Animated` ve native driver ile uygulanacak; ikonlar Lucide’dan tek tek import edilecek.

**Tech Stack:** Next.js 16.3.5, React 19.2.x, Tailwind CSS 4, Expo 57, React Native 0.86.3, TypeScript 6, Lucide 1.48.0, IBM Plex Sans, Vitest 5, Playwright 1.63.

**Spec:** `docs/superpowers/specs/2026-09-24-interface-modernization-design.md`

## Global Constraints

- API, veritabanı, RLS, authentication, tenant/branch yetkisi ve attendance durum makinesi değişmeyecek.
- QR ekranı 60 saniyede bir yenilenmeye devam edecek.
- Vardiyasız giriş izinli ve işaretli; şube uyumsuzluğu görünür kalacak.
- Attendance geçmişindeki branch snapshot mevcut employee branch bilgisinden türetilmeyecek.
- Ana renkler: `ink #172321`, `spruce #123F38`, `signal #087A70`, `canvas #F3F6F5`, `line #D7E0DD`, `warning #C47420`.
- Web ve mobil fontu yerel IBM Plex Sans olacak; çalışma zamanında font ağı isteği yapılmayacak.
- Web animasyonları 140–220 ms; mobil animasyonlar yalnızca `opacity` ve `transform` ile `useNativeDriver: true` kullanacak.
- `prefers-reduced-motion` ve `AccessibilityInfo.isReduceMotionEnabled()` hareketi kapatacak.
- Mobil dokunma hedefleri en az 44×44 px; ikon düğmeleri erişilebilir ad taşıyacak.
- Framer Motion, React Native Reanimated, dashboard tema paketi veya grafik kütüphanesi eklenmeyecek.
- Kullanıcıya ait `docs/README.md` değişikliği stage edilmeyecek, değiştirilmeden korunacak.

## Review Focus

1. **Rol kapsamı:** EMPLOYEE yönetim bağlantılarını görmemeli; OWNER/MANAGER yetkili menüyü görmeli ve branch yazma yetkisi mevcut sunucu kontrolünde kalmalı. Task 1 unit testi ve Task 2 E2E testi bunu sabitleyecek.
2. **Azaltılmış hareket:** Web’de süre `0s`, mobilde duration/offset `0` olmalı. Task 3 Playwright testi ve Task 7 unit testi bunu sabitleyecek.
3. **Dar ekran ve uzun Türkçe metin:** 320 px web görünümünde yatay taşma olmamalı; uzun organizasyon adı ellipsis/wrap ile içeride kalmalı. Task 2 ve Task 6 E2E testleri bunu sabitleyecek.
4. **Pasif çalışan ve attendance state:** Pasif çalışan attendance eylemi alamamalı; `WORKING`, `ON_BREAK`, `NOT_CHECKED_IN` doğru tek birincil eylemi üretmeli. Task 9 unit testi bunu sabitleyecek.
5. **QR izin/uyumsuzluk akışı:** Kamera izni reddi, plansız çalışma onayı ve modal kapatma erişilebilir kalmalı. Task 9 sunum seçici testi ve manuel cihaz senaryosu bunu doğrulayacak.

---

## Dosya yapısı

### Oluşturulacak web dosyaları

- `apps/web/src/components/brand/brand-mark.tsx`: ortak marka işareti.
- `apps/web/src/components/dashboard/navigation.ts`: rol tabanlı saf navigasyon modeli.
- `apps/web/src/components/dashboard/navigation.test.ts`: navigasyon rol/aktif rota testleri.
- `apps/web/src/components/dashboard/dashboard-icon.tsx`: Lucide ikon anahtarını tekil importlarla eşleyen bileşen.
- `apps/web/src/components/dashboard/dashboard-navigation.tsx`: aktif rota ve mobil menü etkileşimi.
- `apps/web/src/components/dashboard/dashboard-shell.tsx`: responsive uygulama kabuğu.
- `apps/web/src/components/ui/page-header.tsx`: sayfa başlığı ve eylem yerleşimi.
- `apps/web/src/components/ui/icon-button.tsx`: erişilebilir ikon düğmesi.
- `apps/web/src/components/ui/status-badge.tsx`: semantik durum görünümü.
- `apps/web/src/components/ui/metric-strip.tsx`: dashboard operasyon şeridi.
- `e2e/design-system.spec.ts`: shell, responsive ve reduced-motion E2E kontrolleri.

### Oluşturulacak mobil dosyaları

- `apps/mobile/src/ui/tokens.ts`: renk, spacing, radius ve font tokenları.
- `apps/mobile/src/ui/navigation.ts`: saf tab modeli ve erişilebilir durum üreticisi.
- `apps/mobile/src/ui/navigation.test.ts`: tab sırası ve seçili durum testi.
- `apps/mobile/src/ui/motion.ts`: azaltılmış hareketi dinleyen hook ve saf timing seçicisi.
- `apps/mobile/src/ui/motion.test.ts`: reduced-motion testi.
- `apps/mobile/src/ui/Icon.tsx`: Lucide ikon anahtarı eşleyicisi.
- `apps/mobile/src/ui/PressableSurface.tsx`: tutarlı basma geri bildirimi.
- `apps/mobile/src/ui/MotionView.tsx`: native-driver içerik geçişi.
- `apps/mobile/src/ui/AppHeader.tsx`: organizasyon/bildirim/profil üst barı.
- `apps/mobile/src/ui/BottomNavigation.tsx`: erişilebilir alt sekmeler.
- `apps/mobile/src/ui/StatusBadge.tsx`: durum etiketi.
- `apps/mobile/src/ui/InfoRow.tsx`: bilgi listesi satırı.
- `apps/mobile/src/ui/EmptyState.tsx`: yönlendirici boş durum.
- `apps/mobile/src/features/session/attendance-presentation.ts`: attendance state → görünüm/eylem saf seçicisi.
- `apps/mobile/src/features/session/attendance-presentation.test.ts`: state, pasif hesap ve QR uyarı testleri.

### Mevcut dosyalardaki sorumluluk

- `apps/web/src/app/globals.css`: tokenlar, ortak kontrol/yüzey sınıfları ve reduced-motion.
- `apps/web/src/app/layout.tsx`: yerel web font importu ve body sınıfı.
- `apps/web/src/app/dashboard/layout.tsx`: authorization verisini `DashboardShell` bileşenine aktarır.
- `apps/mobile/App.tsx`: yerel fontların yüklenmesi ve uygulama seviyesi loading görünümü.
- `apps/mobile/src/features/session/ui.ts`: ekranlar için ortak StyleSheet, yeni tokenları tüketir.
- Ekran dosyaları veri/iş mantığını korur; yalnızca markup, ortak bileşen ve stil kullanımı değişir.

---

### Task 1: Web bağımlılıkları, tokenlar ve saf navigasyon modeli

**Files:**

- Modify: `apps/web/package.json`
- Modify: `pnpm-lock.yaml`
- Modify: `apps/web/src/app/layout.tsx`
- Modify: `apps/web/src/app/globals.css`
- Create: `apps/web/src/components/dashboard/navigation.ts`
- Create: `apps/web/src/components/dashboard/navigation.test.ts`

**Interfaces:**

- Produces: `getDashboardNavigation(role: MembershipRole): DashboardNavItem[]`
- Produces: `isDashboardRouteActive(pathname: string, href: string): boolean`
- Produces: CSS tokenları ve `.surface-panel`, `.field-input`, `.primary-button`, `.secondary-button`, `.page-enter` sınıfları.

- [ ] **Step 1: Bağımlılıkları uyumlu, sabit sürümlerle ekle**

```powershell
pnpm --filter @workforce/web add lucide-react@1.48.0 @fontsource-variable/ibm-plex-sans@5.3.0
```

Beklenen: yalnızca `apps/web/package.json` ve `pnpm-lock.yaml` değişir.

- [ ] **Step 2: Navigasyon davranışının failing testini yaz**

```ts
import { describe, expect, it } from "vitest";
import { getDashboardNavigation, isDashboardRouteActive } from "./navigation";

describe("dashboard navigation", () => {
  it("keeps employee navigation scoped to overview and notifications", () => {
    expect(getDashboardNavigation("EMPLOYEE").map((item) => item.id)).toEqual([
      "overview",
      "notifications",
    ]);
  });

  it("gives managers the operational navigation while server authorization still controls writes", () => {
    const ids = getDashboardNavigation("MANAGER").map((item) => item.id);
    expect(ids).toContain("branches");
    expect(ids).toContain("employees");
    expect(ids).toContain("schedule");
  });

  it("matches nested routes but not sibling prefixes", () => {
    expect(
      isDashboardRouteActive("/dashboard/reports", "/dashboard/reports"),
    ).toBe(true);
    expect(
      isDashboardRouteActive(
        "/dashboard/reports/monthly",
        "/dashboard/reports",
      ),
    ).toBe(true);
    expect(
      isDashboardRouteActive("/dashboard/reporting", "/dashboard/reports"),
    ).toBe(false);
  });
});
```

- [ ] **Step 3: Testi çalıştır ve doğru nedenle fail olduğunu gör**

Run: `pnpm --filter @workforce/web test -- src/components/dashboard/navigation.test.ts`

Expected: FAIL; `./navigation` henüz bulunamadı.

- [ ] **Step 4: Saf navigasyon modelini uygula**

```ts
export type DashboardIconName =
  | "overview"
  | "branches"
  | "employees"
  | "schedule"
  | "qr"
  | "corrections"
  | "leaves"
  | "reports"
  | "notifications";

export type DashboardNavItem = {
  id: DashboardIconName;
  href: string;
  label: string;
};

const operationalItems: DashboardNavItem[] = [
  { id: "branches", href: "/dashboard/branches", label: "Şubeler" },
  { id: "employees", href: "/dashboard/employees", label: "Çalışanlar" },
  { id: "schedule", href: "/dashboard/schedule", label: "Vardiya planı" },
  { id: "qr", href: "/dashboard/qr", label: "QR ekranları" },
  { id: "corrections", href: "/dashboard/corrections", label: "Talepler" },
  { id: "leaves", href: "/dashboard/leaves", label: "İzin yönetimi" },
  { id: "reports", href: "/dashboard/reports", label: "Raporlar" },
];

export function getDashboardNavigation(role: "OWNER" | "MANAGER" | "EMPLOYEE") {
  const items: DashboardNavItem[] = [
    { id: "overview", href: "/dashboard", label: "Genel bakış" },
  ];
  if (role !== "EMPLOYEE") items.push(...operationalItems);
  items.push({
    id: "notifications",
    href: "/dashboard/notifications",
    label: "Bildirimler",
  });
  return items;
}

export function isDashboardRouteActive(pathname: string, href: string) {
  return href === "/dashboard"
    ? pathname === href
    : pathname === href || pathname.startsWith(`${href}/`);
}
```

- [ ] **Step 5: Web fontunu ve tokenları bağla**

`apps/web/src/app/layout.tsx` dosyasının ilk importu:

```ts
import "@fontsource-variable/ibm-plex-sans";
```

`globals.css` içinde token ve reduced-motion temeli:

```css
@theme {
  --font-sans: "IBM Plex Sans Variable", "Segoe UI", sans-serif;
  --color-ink: #172321;
  --color-spruce: #123f38;
  --color-signal: #087a70;
  --color-canvas: #f3f6f5;
  --color-line: #d7e0dd;
  --color-warning: #c47420;
}

@media (prefers-reduced-motion: reduce) {
  *,
  *::before,
  *::after {
    scroll-behavior: auto !important;
    animation-duration: 0s !important;
    transition-duration: 0s !important;
  }
}
```

Ortak sınıflarda ring, disabled cursor, tabular number ve hiyerarşik radius kullan; mevcut `.field-input` ve `.action-button` çağrılarını kırmadan yeni tokenlara geçir.

- [ ] **Step 6: Unit test, lint ve typecheck çalıştır**

Run:

```powershell
pnpm --filter @workforce/web test -- src/components/dashboard/navigation.test.ts
pnpm --filter @workforce/web lint
pnpm --filter @workforce/web typecheck
```

Expected: üç komut da exit 0.

- [ ] **Step 7: Commit**

```powershell
git add apps/web/package.json pnpm-lock.yaml apps/web/src/app/layout.tsx apps/web/src/app/globals.css apps/web/src/components/dashboard/navigation.ts apps/web/src/components/dashboard/navigation.test.ts
git commit -m "feat(web): add operations design foundation"
```

### Task 2: Responsive web yönetim kabuğu ve ikonlu navigasyon

**Files:**

- Create: `apps/web/src/components/brand/brand-mark.tsx`
- Create: `apps/web/src/components/dashboard/dashboard-icon.tsx`
- Create: `apps/web/src/components/dashboard/dashboard-navigation.tsx`
- Create: `apps/web/src/components/dashboard/dashboard-shell.tsx`
- Create: `apps/web/src/components/ui/icon-button.tsx`
- Create: `apps/web/src/components/ui/page-header.tsx`
- Create: `apps/web/src/components/ui/status-badge.tsx`
- Modify: `apps/web/src/app/dashboard/layout.tsx`
- Modify: `apps/web/src/app/dashboard/logout-button.tsx`
- Create: `e2e/design-system.spec.ts`

**Interfaces:**

- Consumes: `DashboardNavItem[]`, `isDashboardRouteActive()` from Task 1.
- Produces: `DashboardShell({ context, children })`, `PageHeader`, `StatusBadge`, `IconButton`.

- [ ] **Step 1: Shell davranışının failing E2E testini yaz**

```ts
import { expect, test } from "@playwright/test";

async function loginAsOwner(page: import("@playwright/test").Page) {
  await page.goto("/login");
  await page.getByLabel("E-posta adresi").fill("owner@demo.local");
  await page.getByLabel("Parola").fill("CalisanDemo!2026");
  await page.getByRole("button", { name: "Giriş yap" }).click();
  await page.waitForURL("**/dashboard");
}

test("dashboard shell exposes active navigation and stays inside a narrow viewport", async ({
  page,
}) => {
  await loginAsOwner(page);
  await expect(page.getByRole("link", { name: "Genel bakış" })).toHaveAttribute(
    "aria-current",
    "page",
  );
  await page.setViewportSize({ width: 320, height: 800 });
  await page.getByRole("button", { name: "Yönetim menüsünü aç" }).click();
  await expect(
    page.getByRole("navigation", { name: "Yönetim menüsü" }),
  ).toBeVisible();
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(320);
});
```

- [ ] **Step 2: E2E testi çalıştır ve doğru nedenle fail olduğunu gör**

Run: `pnpm exec playwright test e2e/design-system.spec.ts --grep "dashboard shell"`

Expected: FAIL; aktif linkte `aria-current` ve mobil menü butonu yok.

- [ ] **Step 3: İkon eşleyicisini tekil importlarla oluştur**

```tsx
import {
  Bell,
  CalendarDays,
  CalendarOff,
  ChartNoAxesCombined,
  ClipboardPenLine,
  LayoutDashboard,
  MapPin,
  QrCode,
  UsersRound,
} from "lucide-react";

export function DashboardIcon({
  name,
  className,
}: {
  name: DashboardIconName;
  className?: string;
}) {
  const Icon = iconMap[name];
  return <Icon aria-hidden="true" className={className} strokeWidth={1.8} />;
}
```

Dinamik ikon adı veya bütün ikon namespace’i kullanılmaz; yalnızca yukarıdaki statik named importlar bundle’a aday olur ve `next build` ile çözümleme doğrulanır.

`BrandMark`, SVG benzeri dekoratif bir logo taklit etmek yerine `ScanLine` ile saat/status noktasını birleştiren kod tabanlı işaret üretir ve `role="img" aria-label="Çalışan Yönetimi"` taşır.

- [ ] **Step 4: Client navigasyon ve shell’i uygula**

```tsx
"use client";

export function DashboardNavigation({ items }: { items: DashboardNavItem[] }) {
  const pathname = usePathname();
  return (
    <nav aria-label="Yönetim menüsü">
      {items.map((item) => {
        const active = isDashboardRouteActive(pathname, item.href);
        return (
          <Link
            aria-current={active ? "page" : undefined}
            href={item.href}
            key={item.id}
          >
            <DashboardIcon name={item.id} />
            <span>{item.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
```

`DashboardShell` masaüstünde 248 px aside, mobilde 44 px hedefli menü butonu ve kontrollü drawer üretir. Uzun organizasyon adı `min-w-0`, `truncate` ve `title` ile korunur; Escape ve rota değişiminde drawer kapanır.

- [ ] **Step 5: Layout ve logout’u yeni bileşenlere geçir**

```tsx
return <DashboardShell context={context}>{children}</DashboardShell>;
```

Logout butonunda `LogOut` ikonu, loading metni ve `disabled` durumu korunur; buton adı “Çıkış yap” olarak kalır.

- [ ] **Step 6: E2E, lint ve typecheck çalıştır**

Run:

```powershell
pnpm exec playwright test e2e/design-system.spec.ts --grep "dashboard shell"
pnpm --filter @workforce/web lint
pnpm --filter @workforce/web typecheck
```

Expected: PASS ve yatay taşma yok.

- [ ] **Step 7: Commit**

```powershell
git add apps/web/src/components apps/web/src/app/dashboard/layout.tsx apps/web/src/app/dashboard/logout-button.tsx e2e/design-system.spec.ts
git commit -m "feat(web): redesign the administration shell"
```

### Task 3: Web genel bakış ve hareket erişilebilirliği

**Files:**

- Create: `apps/web/src/components/ui/metric-strip.tsx`
- Modify: `apps/web/src/app/dashboard/page.tsx`
- Modify: `e2e/admin.spec.ts`
- Modify: `e2e/design-system.spec.ts`

**Interfaces:**

- Produces: `MetricStrip({ items }: { items: MetricItem[] })`.
- Consumes: `PageHeader`, `StatusBadge` from Task 2.

- [ ] **Step 1: Dashboard ve reduced-motion failing testlerini yaz**

```ts
test("overview presents one operational summary and accessible exception links", async ({
  page,
}) => {
  await loginAsOwner(page);
  await expect(
    page.getByRole("region", { name: "Bugünün operasyonu" }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Plansız girişleri gör" }),
  ).toBeVisible();
});

test.describe("reduced motion", () => {
  test.use({ reducedMotion: "reduce" });
  test("disables page entrance animation", async ({ page }) => {
    await loginAsOwner(page);
    const duration = await page
      .locator("main")
      .evaluate((element) => getComputedStyle(element).animationDuration);
    expect(duration).toBe("0s");
  });
});
```

`e2e/admin.spec.ts` içindeki `BUGÜN · CANLI OPERASYON` beklentisini yeni erişilebilir region adına geçir.

Employee dashboard testi de dekoratif büyük harfli `ÇALIŞAN HESABI` metni yerine erişilebilir bölüm adını kullanır:

```ts
await expect(
  page.getByRole("region", { name: "Çalışan hesabı" }),
).toBeVisible();
```

- [ ] **Step 2: Yeni E2E testlerini çalıştır ve fail olduğunu gör**

Run: `pnpm exec playwright test e2e/design-system.spec.ts e2e/admin.spec.ts --grep "operasyon|reduced motion"`

Expected: FAIL; region ve page-enter davranışı henüz yok.

- [ ] **Step 3: Metrik şeridi ve yeni dashboard hiyerarşisini uygula**

```tsx
<PageHeader
  description="Yetkili olduğunuz şubelerdeki canlı durum ve istisnalar."
  title="Genel bakış"
/>
<section aria-label="Bugünün operasyonu" className="surface-panel overflow-hidden">
  <MetricStrip items={metrics} />
</section>
```

Metrikler tek yüzey içinde divider ile ayrılır. “Şu anda iş yerinde” satırları kişi, branch, giriş saati ve `StatusBadge` taşır. İstisna bağlantılarında dekoratif ok karakteri kaldırılır; anlamlı Lucide ikon kullanılır.

`EmployeeDashboard` aynı `PageHeader` dilini kullanır ve mobil uygulamaya yönlendiren içeriğini `aria-label="Çalışan hesabı"` bölgesinde tutar; erişim/işlev davranışı değişmez.

- [ ] **Step 4: Dashboard testleri ve web kontrollerini çalıştır**

Run:

```powershell
pnpm exec playwright test e2e/design-system.spec.ts e2e/admin.spec.ts --grep "operasyon|reduced motion"
pnpm --filter @workforce/web test
pnpm --filter @workforce/web lint
pnpm --filter @workforce/web typecheck
```

Expected: tüm komutlar exit 0.

- [ ] **Step 5: Commit**

```powershell
git add apps/web/src/components/ui/metric-strip.tsx apps/web/src/app/dashboard/page.tsx e2e/admin.spec.ts e2e/design-system.spec.ts
git commit -m "feat(web): modernize the live operations overview"
```

### Task 4: Şube, çalışan, vardiya ve QR yönetim ekranları

**Files:**

- Modify: `apps/web/src/app/dashboard/branches/branch-manager.tsx`
- Modify: `apps/web/src/app/dashboard/employees/employee-manager.tsx`
- Modify: `apps/web/src/app/dashboard/schedule/schedule-manager.tsx`
- Modify: `apps/web/src/app/dashboard/qr/qr-manager.tsx`
- Modify: `e2e/admin.spec.ts`

**Interfaces:**

- Consumes: `PageHeader`, `StatusBadge`, `IconButton` and global surface/form classes.
- Preserves: all existing form handlers, API requests, modal semantics and QR payload behavior.

- [ ] **Step 1: Yeni erişilebilir bölge beklentilerini E2E testine ekle**

```ts
await page.getByRole("link", { name: "Çalışanlar" }).click();
await expect(
  page.getByRole("region", { name: "Çalışan listesi" }),
).toBeVisible();
await page.getByRole("link", { name: "Vardiya planı" }).click();
await expect(
  page.getByRole("region", { name: "Vardiya takvimi" }),
).toBeVisible();
await page.getByRole("link", { name: "QR ekranları" }).click();
await expect(
  page.getByRole("region", { name: "QR giriş noktaları" }),
).toBeVisible();
```

- [ ] **Step 2: E2E testi çalıştır ve region eksikliğiyle fail olduğunu gör**

Run: `pnpm exec playwright test e2e/admin.spec.ts --grep "owner can activate"`

Expected: FAIL; yeni region adları henüz yok.

- [ ] **Step 3: Dört ekranı ortak sayfa ve yüzey düzenine geçir**

Her manager bileşeninin en üst yapısı şu sözleşmeyi izler:

```tsx
<div className="page-enter space-y-6">
  <PageHeader
    title="Çalışanlar"
    description="..."
    action={<button className="primary-button">Çalışan ekle</button>}
  />
  <section
    aria-label="Çalışan listesi"
    className="surface-panel divide-y divide-line"
  >
    {/* mevcut veri ve eylemler; handler'lar değişmez */}
  </section>
</div>
```

Şube/çalışan kartlarını masaüstünde yoğun satırlara, mobilde iki satırlı responsive yüzeylere dönüştür. Vardiya haftası sütun hiyerarşisini koru; QR eşleştirme modalında dialog adı, QR img alt metni ve kapatma butonu aynen kalsın.

- [ ] **Step 4: E2E ve web statik kontrollerini çalıştır**

Run:

```powershell
pnpm exec playwright test e2e/admin.spec.ts --grep "owner can activate"
pnpm --filter @workforce/web lint
pnpm --filter @workforce/web typecheck
```

Expected: PASS; aktivasyon QR replay testi de değişmeden geçer.

- [ ] **Step 5: Commit**

```powershell
git add apps/web/src/app/dashboard/branches/branch-manager.tsx apps/web/src/app/dashboard/employees/employee-manager.tsx apps/web/src/app/dashboard/schedule/schedule-manager.tsx apps/web/src/app/dashboard/qr/qr-manager.tsx e2e/admin.spec.ts
git commit -m "feat(web): refine workforce management screens"
```

### Task 5: Talepler, izinler, raporlar ve bildirimler

**Files:**

- Modify: `apps/web/src/app/dashboard/corrections/correction-queue.tsx`
- Modify: `apps/web/src/app/dashboard/leaves/leave-manager.tsx`
- Modify: `apps/web/src/app/dashboard/reports/reports-view.tsx`
- Modify: `apps/web/src/app/dashboard/notifications/notification-list.tsx`
- Modify: `e2e/admin.spec.ts`

**Interfaces:**

- Consumes: common page header, status badge, form and surface vocabulary.
- Preserves: approve/reject/cancel/download/read API calls and filter query strings.

- [ ] **Step 1: İnceleme ve rapor yüzeylerinin failing E2E beklentilerini ekle**

```ts
await page.getByRole("link", { name: "İzin yönetimi" }).click();
await expect(
  page.getByRole("region", { name: "İzin talepleri" }),
).toBeVisible();
await page.getByRole("link", { name: "Raporlar" }).click();
await expect(page.getByRole("region", { name: "Puantaj özeti" })).toBeVisible();
await expect(page.getByRole("link", { name: "CSV indir" })).toBeVisible();
```

- [ ] **Step 2: Testi çalıştır ve yeni region adları eksikken fail olduğunu gör**

Run: `pnpm exec playwright test e2e/admin.spec.ts --grep "owner can activate"`

Expected: FAIL; izin/puantaj region’ları yok.

- [ ] **Step 3: Onay kuyruklarını semantik liste düzenine geçir**

```tsx
<section
  aria-label="İzin talepleri"
  className="surface-panel divide-y divide-line"
>
  {items.map((item) => (
    <article
      className="grid gap-4 px-5 py-4 lg:grid-cols-[1fr_auto]"
      key={item.id}
    >
      {/* önceki/yeni değerler ve audit bilgisi */}
      <StatusBadge tone={statusTone(item.status)}>
        {statusLabel(item.status)}
      </StatusBadge>
    </article>
  ))}
</section>
```

Reddetme kırmızısını yalnızca destructive eylemde kullan; pending amber, approved signal olur. Mevcut review comment alanları ve belge bağlantıları korunur.

- [ ] **Step 4: Rapor filtreleri ve tabloları yoğun operasyon görünümüne geçir**

Filtre formu ayrı kart dizisi yerine tek toolbar olur. Puantaj tablosuna `aria-label="Puantaj özeti"`, devam tablosuna `aria-label="Devam kayıtları"` ver. Saat/süre hücrelerine `tabular-nums` uygula; horizontal scroll sadece tablo sarmalayıcısında kalır.

- [ ] **Step 5: Bildirim listesini okunmuş/okunmamış durum diliyle güncelle**

```tsx
<button
  className="notification-row"
  aria-label={`${item.title}, ${item.readAt ? "okundu" : "okunmadı"}`}
>
  <span className="notification-dot" aria-hidden="true" />
  <span>{item.title}</span>
</button>
```

- [ ] **Step 6: E2E, lint ve typecheck çalıştır**

Run:

```powershell
pnpm exec playwright test e2e/admin.spec.ts
pnpm --filter @workforce/web lint
pnpm --filter @workforce/web typecheck
```

Expected: tüm admin akışları PASS.

- [ ] **Step 7: Commit**

```powershell
git add apps/web/src/app/dashboard/corrections apps/web/src/app/dashboard/leaves apps/web/src/app/dashboard/reports apps/web/src/app/dashboard/notifications e2e/admin.spec.ts
git commit -m "feat(web): modernize review and reporting surfaces"
```

### Task 6: Web giriş, kayıt, onboarding, davet ve QR gösterim yüzeyleri

**Files:**

- Modify: `apps/web/src/app/login/page.tsx`
- Modify: `apps/web/src/app/login/login-form.tsx`
- Modify: `apps/web/src/app/register/page.tsx`
- Modify: `apps/web/src/app/register/register-form.tsx`
- Modify: `apps/web/src/app/onboarding/page.tsx`
- Modify: `apps/web/src/app/onboarding/organization-setup.tsx`
- Modify: `apps/web/src/app/invite/page.tsx`
- Modify: `apps/web/src/app/invite/invite-completion.tsx`
- Modify: `apps/web/src/app/pair/page.tsx`
- Modify: `apps/web/src/app/pair/pair-display.tsx`
- Modify: `apps/web/src/app/display/[deviceId]/page.tsx`
- Modify: `apps/web/src/app/display/[deviceId]/qr-display.tsx`
- Modify: `e2e/design-system.spec.ts`

**Interfaces:**

- Consumes: brand mark, global form/button classes, token system.
- Preserves: labels used by Playwright, QR challenge interval and pairing API behavior.

- [ ] **Step 1: 320 px auth taşma testini yaz**

```ts
test("authentication surfaces fit a 320px viewport", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 800 });
  await page.goto("/login");
  await expect(
    page.getByRole("heading", { name: "Hoş geldiniz" }),
  ).toBeVisible();
  await expect(
    page.getByRole("img", { name: "Çalışan Yönetimi" }),
  ).toBeVisible();
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(320);
  await page.goto("/register");
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(320);
});
```

- [ ] **Step 2: Testi çalıştır ve yeni responsive sözleşme kurulmadan sonucu kaydet**

Run: `pnpm exec playwright test e2e/design-system.spec.ts --grep "authentication surfaces"`

Expected: FAIL; auth yüzeyinde erişilebilir `Çalışan Yönetimi` marka işareti henüz yok.

- [ ] **Step 3: Auth sayfalarını tek bir operation giriş düzenine geçir**

```tsx
<main className="auth-shell">
  <section className="auth-context-panel">
    {/* ürünün gerçek operasyon dili */}
  </section>
  <section className="auth-form-panel">
    <BrandMark />
    {/* mevcut form; label ve handler'lar korunur */}
  </section>
</main>
```

Uppercase eyebrow, gradient ve aşırı shadow kullanma. Mobil genişlikte bağlam paneli gizlenmez; iki satırlık kısa ürün açıklamasına dönüşür.

- [ ] **Step 4: QR gösterimini performanslı yenileme göstergesiyle güncelle**

60 saniye davranışı değişmeden kalır. Progress için width yerine GPU dostu scale tercih edilir:

```tsx
<div
  className="qr-progress-track"
  aria-label={`${secondsRemaining} saniye sonra yenilenecek`}
>
  <div
    className="qr-progress-bar origin-left"
    style={{ transform: `scaleX(${secondsRemaining / 60})` }}
  />
</div>
```

QR img boyutu, challenge fetch ve revocation davranışını değiştirme.

- [ ] **Step 5: Web E2E ve build çalıştır**

Run:

```powershell
pnpm exec playwright test e2e/design-system.spec.ts e2e/admin.spec.ts
pnpm --filter @workforce/web lint
pnpm --filter @workforce/web typecheck
pnpm --filter @workforce/web build
```

Expected: tüm komutlar exit 0.

- [ ] **Step 6: Commit**

```powershell
git add apps/web/src/app/login apps/web/src/app/register apps/web/src/app/onboarding apps/web/src/app/invite apps/web/src/app/pair apps/web/src/app/display e2e/design-system.spec.ts
git commit -m "feat(web): unify public and QR display surfaces"
```

### Task 7: Mobil bağımlılıklar, fontlar, tokenlar ve test edilebilir UI temeli

**Files:**

- Modify: `apps/mobile/package.json`
- Modify: `pnpm-lock.yaml`
- Modify: `apps/mobile/App.tsx`
- Create: `apps/mobile/src/ui/tokens.ts`
- Create: `apps/mobile/src/ui/navigation.ts`
- Create: `apps/mobile/src/ui/navigation.test.ts`
- Create: `apps/mobile/src/ui/motion.ts`
- Create: `apps/mobile/src/ui/motion.test.ts`
- Create: `apps/mobile/src/ui/Icon.tsx`
- Create: `apps/mobile/src/ui/PressableSurface.tsx`
- Create: `apps/mobile/src/ui/MotionView.tsx`
- Modify: `apps/mobile/src/features/session/ui.ts`

**Interfaces:**

- Produces: `TabId`, `mobileTabs`, `getTabAccessibilityState()`.
- Produces: `getMotionTiming(reduceMotion: boolean): { duration: number; offset: number }`.
- Produces: `useReduceMotion()`, `MotionView`, `PressableSurface`, `Icon`.

- [ ] **Step 1: Expo uyumlu bağımlılıkları ekle**

```powershell
pnpm --dir apps/mobile expo install expo-font react-native-svg @expo-google-fonts/ibm-plex-sans
pnpm --filter @workforce/mobile add lucide-react-native@1.48.0
pnpm --filter @workforce/mobile add -D vitest@5.0.1
```

`apps/mobile/package.json` scripts bölümüne ekle:

```json
"test": "vitest run"
```

- [ ] **Step 2: Navigasyon ve motion failing testlerini yaz**

```ts
import { describe, expect, it } from "vitest";
import { getTabAccessibilityState, mobileTabs } from "./navigation";

describe("mobile navigation", () => {
  it("keeps five primary tabs in task order", () => {
    expect(mobileTabs.map((item) => item.id)).toEqual([
      "home",
      "shifts",
      "history",
      "requests",
      "profile",
    ]);
  });
  it("marks only the active tab selected", () => {
    expect(getTabAccessibilityState("home", "home")).toEqual({
      selected: true,
    });
    expect(getTabAccessibilityState("home", "history")).toEqual({
      selected: false,
    });
  });
});
```

```ts
import { expect, it } from "vitest";
import { getMotionTiming } from "./motion";

it("removes duration and offset when reduced motion is enabled", () => {
  expect(getMotionTiming(true)).toEqual({ duration: 0, offset: 0 });
  expect(getMotionTiming(false)).toEqual({ duration: 180, offset: 8 });
});
```

- [ ] **Step 3: Testleri çalıştır ve modüller bulunamadığı için fail olduğunu gör**

Run: `pnpm --filter @workforce/mobile test -- src/ui/navigation.test.ts src/ui/motion.test.ts`

Expected: FAIL; `navigation` ve `motion` yok.

- [ ] **Step 4: Saf modelleri ve tokenları uygula**

```ts
export type TabId =
  "home" | "shifts" | "history" | "requests" | "notifications" | "profile";
export const mobileTabs = [
  { id: "home", label: "Devam", icon: "scan-line" },
  { id: "shifts", label: "Vardiya", icon: "calendar-days" },
  { id: "history", label: "Geçmiş", icon: "history" },
  { id: "requests", label: "Talep", icon: "clipboard-pen-line" },
  { id: "profile", label: "Profilim", icon: "user-round" },
] as const;
export function getTabAccessibilityState(active: TabId, candidate: TabId) {
  return { selected: active === candidate };
}
```

`tokens.ts` tasarım belgesindeki hex değerleri ve `fontFamily` adlarını tek yerde taşır. `motion.ts`, `AccessibilityInfo.isReduceMotionEnabled()` ve `reduceMotionChanged` listener’ını temizleyen hook içerir.

- [ ] **Step 5: Font yüklemeyi App seviyesine ekle**

```tsx
const [fontsLoaded] = useFonts({
  IBMPlexSans_400Regular,
  IBMPlexSans_500Medium,
  IBMPlexSans_600SemiBold,
  IBMPlexSans_700Bold,
});
if (!fontsLoaded) return <AppLoadingView label="Uygulama hazırlanıyor…" />;
```

Fontlar paket içinden yüklenir; URL kullanılmaz. `ui.ts`, hard-coded slate/emerald değerleri yerine `tokens.ts` tüketir.

- [ ] **Step 6: MotionView ve PressableSurface uygula**

`MotionView`, tab anahtarında opacity ve translateY’yi `Animated.parallel` ile çalıştırır; `useNativeDriver: true` zorunludur. `PressableSurface` disabled durumda animasyon başlatmaz ve 44 px minimum hedef uygular.

- [ ] **Step 7: Unit test, lint ve typecheck çalıştır**

Run:

```powershell
pnpm --filter @workforce/mobile test
pnpm --filter @workforce/mobile lint
pnpm --filter @workforce/mobile typecheck
```

Expected: tüm komutlar exit 0.

- [ ] **Step 8: Commit**

```powershell
git add apps/mobile/package.json pnpm-lock.yaml apps/mobile/App.tsx apps/mobile/src/ui apps/mobile/src/features/session/ui.ts
git commit -m "feat(mobile): add performant interface foundations"
```

### Task 8: Mobil üst bar, ikonlu alt navigasyon ve sekme geçişi

**Files:**

- Create: `apps/mobile/src/ui/AppHeader.tsx`
- Create: `apps/mobile/src/ui/BottomNavigation.tsx`
- Create: `apps/mobile/src/ui/StatusBadge.tsx`
- Create: `apps/mobile/src/ui/InfoRow.tsx`
- Create: `apps/mobile/src/ui/EmptyState.tsx`
- Modify: `apps/mobile/src/features/session/SessionScreen.tsx`
- Modify: `apps/mobile/src/ui/navigation.test.ts`

**Interfaces:**

- Consumes: `mobileTabs`, `TabId`, `Icon`, `MotionView`.
- Produces: `AppHeader`, `BottomNavigation`, shared information components.
- Produces: `getHeaderActionAccessibilityState(active, target)`.

- [ ] **Step 1: Header-only notification davranışının failing testini ekle**

```ts
import {
  getHeaderActionAccessibilityState,
  getTabAccessibilityState,
  mobileTabs,
} from "./navigation";

it("marks the matching header action selected without adding it to bottom tabs", () => {
  expect(mobileTabs.map((item) => item.id)).not.toContain("notifications");
  expect(
    getHeaderActionAccessibilityState("notifications", "notifications"),
  ).toEqual({ selected: true });
  expect(getHeaderActionAccessibilityState("home", "notifications")).toEqual({
    selected: false,
  });
});
```

- [ ] **Step 2: Testi çalıştır ve model uyuşmuyorsa fail olduğunu gör**

Run: `pnpm --filter @workforce/mobile test -- src/ui/navigation.test.ts`

Expected: FAIL; `getHeaderActionAccessibilityState` henüz export edilmiyor.

- [ ] **Step 3: AppHeader ve BottomNavigation uygula**

```tsx
<AppHeader
  activeTab={tab}
  employeeName={employee?.fullName ?? context.user.email ?? "Çalışan"}
  onNotificationsPress={() => setTab("notifications")}
  onProfilePress={() => setTab("profile")}
  organizationName={context.organization.name}
/>
<MotionView motionKey={tab}>{renderTab(tab)}</MotionView>
<BottomNavigation activeTab={tab} onTabChange={setTab} />
```

Alt sekmeler gerçek Lucide ikonları kullanır. Her `Pressable`: `accessibilityRole="tab"`, `accessibilityState`, `accessibilityLabel`, minimum 44 px ve seçili üst çizgi taşır.

`navigation.ts` içine header eylemlerinin seçili durumunu üreten saf yardımcı eklenir:

```ts
export function getHeaderActionAccessibilityState(
  active: TabId,
  target: "notifications" | "profile",
) {
  return { selected: active === target };
}
```

- [ ] **Step 4: Unicode sembollerin tamamen kaldırıldığını doğrula**

Run:

```powershell
rg -n 'symbol:|[●◷≡✎◇]' apps/mobile/src
```

Expected: sonuç yok, exit code 1.

- [ ] **Step 5: Mobil test, lint ve typecheck çalıştır**

Run:

```powershell
pnpm --filter @workforce/mobile test
pnpm --filter @workforce/mobile lint
pnpm --filter @workforce/mobile typecheck
```

Expected: tüm komutlar exit 0.

- [ ] **Step 6: Commit**

```powershell
git add apps/mobile/src/ui apps/mobile/src/features/session/SessionScreen.tsx
git commit -m "feat(mobile): redesign navigation and application shell"
```

### Task 9: Mobil giriş, aktivasyon ve attendance ana deneyimi

**Files:**

- Create: `apps/mobile/src/features/session/attendance-presentation.ts`
- Create: `apps/mobile/src/features/session/attendance-presentation.test.ts`
- Modify: `apps/mobile/src/features/auth/LoginScreen.tsx`
- Modify: `apps/mobile/src/features/auth/ActivationScreen.tsx`
- Modify: `apps/mobile/src/features/session/AttendanceScreen.tsx`

**Interfaces:**

- Produces: `getAttendancePresentation(state, isActive)`.
- Consumes: `PressableSurface`, `StatusBadge`, `Icon`, mobile tokens.
- Preserves: API paths, idempotency keys, scan lock and unscheduled confirmation semantics.

- [ ] **Step 1: Attendance state sunumunun failing unit testini yaz**

```ts
import { describe, expect, it } from "vitest";
import { getAttendancePresentation } from "./attendance-presentation";

describe("attendance presentation", () => {
  it.each([
    ["NOT_CHECKED_IN", "QR ile giriş yap"],
    ["WORKING", "Mola başlat"],
    ["ON_BREAK", "Molayı bitir"],
  ] as const)("maps %s to one primary action", (state, label) => {
    expect(getAttendancePresentation(state, true).primaryAction.label).toBe(
      label,
    );
  });

  it("disables attendance action for inactive employees", () => {
    expect(
      getAttendancePresentation("NOT_CHECKED_IN", false).primaryAction.disabled,
    ).toBe(true);
  });

  it("requires explicit confirmation for an unscheduled scan", () => {
    expect(
      getAttendancePresentation("NOT_CHECKED_IN", true, {
        unscheduledConfirmation: true,
      }).notice,
    ).toMatch(/plansız çalışma/i);
  });
});
```

- [ ] **Step 2: Testi çalıştır ve modül olmadığı için fail olduğunu gör**

Run: `pnpm --filter @workforce/mobile test -- src/features/session/attendance-presentation.test.ts`

Expected: FAIL; module not found.

- [ ] **Step 3: Saf sunum seçicisini ve attendance görünümünü uygula**

```ts
export function getAttendancePresentation(
  state: "NOT_CHECKED_IN" | "WORKING" | "ON_BREAK",
  isActive: boolean,
  options: { unscheduledConfirmation?: boolean } = {},
) {
  const label =
    state === "NOT_CHECKED_IN"
      ? "QR ile giriş yap"
      : state === "WORKING"
        ? "Mola başlat"
        : "Molayı bitir";
  return {
    primaryAction: { label, disabled: !isActive },
    notice: options.unscheduledConfirmation
      ? "Eşleşen vardiya yok. Giriş plansız çalışma olarak işaretlenecek."
      : null,
  };
}
```

Attendance ekranı bu seçiciyi tüketir; gerçek API geçiş koşulları mevcut `current.state` üzerinden aynen kalır. Check-out ikinci eylemi `WORKING` durumunda görünmeye devam eder. State yüzeyinde branch, giriş saati ve uyumsuzluk rozetleri gösterilir.

- [ ] **Step 4: Scanner modal erişilebilirliğini ve izin durumunu güncelle**

```tsx
<Modal
  accessibilityViewIsModal
  animationType="fade"
  onRequestClose={onClose}
  visible={Boolean(action)}
>
  <PressableSurface
    accessibilityLabel="Kamera izni ver"
    onPress={requestPermission}
  >
    ...
  </PressableSurface>
  <PressableSurface accessibilityLabel="Tarayıcıyı kapat" onPress={onClose}>
    ...
  </PressableSurface>
</Modal>
```

Kamera izni yokken açıklama + tek izin eylemi; plansız token varken açıklama + “Plansız girişi onayla” + “Vazgeç” göster. `scanLocked`, token ve idempotency reset sırası değişmez.

- [ ] **Step 5: Login ve Activation ekranlarını token/ikon sistemine geçir**

Form label, validation ve Supabase çağrıları korunur. Uppercase eyebrow kaldırılır; `BrandMark`, `Mail`, `LockKeyhole`, `ScanLine` ikonları anlamlı alanlarda kullanılır. Inputlar native password/email özelliklerini korur.

- [ ] **Step 6: Unit test, lint ve typecheck çalıştır**

Run:

```powershell
pnpm --filter @workforce/mobile test
pnpm --filter @workforce/mobile lint
pnpm --filter @workforce/mobile typecheck
```

Expected: tüm komutlar exit 0.

- [ ] **Step 7: Commit**

```powershell
git add apps/mobile/src/features/auth apps/mobile/src/features/session/AttendanceScreen.tsx apps/mobile/src/features/session/attendance-presentation.ts apps/mobile/src/features/session/attendance-presentation.test.ts
git commit -m "feat(mobile): modernize login and attendance interactions"
```

### Task 10: Mobil vardiya, geçmiş, talep, izin, bildirim ve profil ekranları

**Files:**

- Modify: `apps/mobile/src/features/session/ShiftsScreen.tsx`
- Modify: `apps/mobile/src/features/session/HistoryScreen.tsx`
- Modify: `apps/mobile/src/features/session/RequestsScreen.tsx`
- Modify: `apps/mobile/src/features/session/LeaveScreen.tsx`
- Modify: `apps/mobile/src/features/session/NotificationsScreen.tsx`
- Modify: `apps/mobile/src/features/session/ProfileScreen.tsx`
- Create: `apps/mobile/src/ui/status.ts`
- Create: `apps/mobile/src/ui/status.test.ts`

**Interfaces:**

- Produces: `toneForStatus(status): StatusTone` for leave/correction/attendance states.
- Consumes: `PageTitle` styles in `ui.ts`, `StatusBadge`, `InfoRow`, `EmptyState`, `PressableSurface`.

- [ ] **Step 1: Semantik durum tonu failing testini yaz**

```ts
import { expect, it } from "vitest";
import { toneForStatus } from "./status";

it("maps workflow statuses to consistent semantic tones", () => {
  expect(toneForStatus("APPROVED")).toBe("success");
  expect(toneForStatus("PENDING")).toBe("warning");
  expect(toneForStatus("REJECTED")).toBe("danger");
  expect(toneForStatus("MISSING_CHECKOUT")).toBe("danger");
});
```

- [ ] **Step 2: Testi çalıştır ve modül olmadığı için fail olduğunu gör**

Run: `pnpm --filter @workforce/mobile test -- src/ui/status.test.ts`

Expected: FAIL; `status.ts` yok.

- [ ] **Step 3: Durum tonu ve ortak liste bileşenlerini uygula**

```ts
export type StatusTone = "neutral" | "success" | "warning" | "danger";
export function toneForStatus(status: string): StatusTone {
  if (["APPROVED", "WORKING", "CHECKED_OUT"].includes(status)) return "success";
  if (["PENDING", "ON_BREAK", "UNSCHEDULED"].includes(status)) return "warning";
  if (["REJECTED", "CANCELLED", "MISSING_CHECKOUT"].includes(status))
    return "danger";
  return "neutral";
}
```

- [ ] **Step 4: Vardiya ve geçmişi tarih/zaman hiyerarşisine geçir**

Vardiyalar tarih başlığı + branch + tabular saat satırı olur. Geçmiş kaydı zaman çizgisi çizgisi, gerçekleşen branch, giriş/çıkış ve semantik `StatusBadge` taşır. Veri yükleme effect’leri ve endpointler değişmez.

- [ ] **Step 5: Talep ve izin ekranlarını ortak segmented control/form diline geçir**

```tsx
<View accessibilityRole="tablist" style={styles.segmentedControl}>
  <Pressable
    accessibilityRole="tab"
    accessibilityState={{ selected: section === "LEAVE" }}
  >
    ...
  </Pressable>
  <Pressable
    accessibilityRole="tab"
    accessibilityState={{ selected: section === "CORRECTION" }}
  >
    ...
  </Pressable>
</View>
```

Belge yükleme türleri PDF/JPEG/PNG, 5 MB sınırı, cancellation ve approval metinleri değişmez.

- [ ] **Step 6: Bildirim ve profil ekranlarını bilgi listesine geçir**

Bildirimlerde okunmamış işaret + tarih; profilde kimlik yüzeyi + `InfoRow` ile çalışan numarası/görev/durum; parola ve çıkış eylemleri ayrı bölümler olur. Sign-out onayı korunur.

- [ ] **Step 7: Mobil suite ve statik kontrolleri çalıştır**

Run:

```powershell
pnpm --filter @workforce/mobile test
pnpm --filter @workforce/mobile lint
pnpm --filter @workforce/mobile typecheck
```

Expected: tüm komutlar exit 0.

- [ ] **Step 8: Commit**

```powershell
git add apps/mobile/src/features/session apps/mobile/src/ui/status.ts apps/mobile/src/ui/status.test.ts
git commit -m "feat(mobile): unify employee workflow screens"
```

### Task 11: Tam doğrulama, görsel kalite ve performans kontrolü

**Files:**

- Modify: `scripts/capture-screenshots.mjs`
- Modify: `docs/screenshots/dashboard.png`
- Modify: `docs/screenshots/schedule.png`
- Modify: `docs/screenshots/qr-entry-points.png`
- Modify: `docs/screenshots/reports.png`
- Create: `docs/screenshots/login-mobile.png`
- Create: `docs/screenshots/dashboard-mobile.png`

**Interfaces:**

- No new runtime interface.
- Validates all prior tasks as one releasable change.

- [ ] **Step 1: Screenshot scriptine desktop ve mobile viewport ekle**

```js
const desktop = await browser.newPage({
  viewport: { width: 1440, height: 1000 },
  deviceScaleFactor: 1,
});
const mobile = await browser.newPage({
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 1,
});
```

Login mobile ve authenticated dashboard mobile screenshot’larını mevcut dört desktop görüntüsüne ekle.

- [ ] **Step 2: Format, lint, typecheck ve tüm testleri çalıştır**

Run:

```powershell
pnpm format:check
pnpm lint
pnpm typecheck
pnpm test
pnpm e2e
```

Expected: her komut exit 0; test failure/warning yok.

- [ ] **Step 3: Production build ve Expo export doğrulaması yap**

Run:

```powershell
pnpm build
pnpm --dir apps/mobile exec expo export --platform ios --output-dir dist-ios
pnpm --dir apps/mobile exec expo export --platform android --output-dir dist-android
```

Expected: web build ve iki Expo bundle exit 0; unresolved font/icon/native module yok.

- [ ] **Step 4: Görsel ekran görüntülerini üret ve incele**

Run: `pnpm screenshots`

Kontrol listesi:

- 1440 px ve 390 px’de yatay taşma yok.
- Menü, metrik şeridi ve tablolar görsel olarak farklı hiyerarşiler taşıyor; her şey aynı kart değil.
- Türkçe karakterler ve uzun organizasyon/çalışan adları kesilmeden veya kontrollü ellipsis ile görünüyor.
- Focus ring, hover, pressed, disabled ve pending durumları ayırt ediliyor.
- QR 60 saniye göstergesi çalışıyor; progress animasyonu layout tetiklemiyor.
- Reduced-motion modunda giriş/geçiş hareketleri yok.

- [ ] **Step 5: Fiziksel/emüle cihaz manuel senaryolarını çalıştır**

1. iPhone/Expo Go: login → QR giriş → plansız onay → mola → mola bitir → QR çıkış.
2. Kamera izni kapalı: açıklama ve “Kamera izni ver” eylemi görünür.
3. Pasif çalışan: attendance eylemleri disabled, geçmiş/profil erişilebilir.
4. Android emülatör/cihaz: alt navigasyon, klavye açıldığında form ve back davranışı.
5. Sistem “hareketi azalt” açık: tab içeriği animasyonsuz değişir.

- [ ] **Step 6: Son diff ve kullanıcı değişikliği güvenlik kontrolü**

Run:

```powershell
git diff --check
git status --short
git diff -- docs/README.md
```

Expected: `git diff --check` temiz; `docs/README.md` yalnızca kullanıcının önceden mevcut değişikliğini içerir ve stage edilmemiştir.

- [ ] **Step 7: Final commit**

```powershell
git add scripts/capture-screenshots.mjs docs/screenshots
git commit -m "docs: refresh product interface screenshots"
```

- [ ] **Step 8: Completion gate**

`superpowers:requesting-code-review` ile tüm branch diff’ini incelet; ardından `superpowers:verification-before-completion` ile Step 2–6 komutlarının taze çıktısını doğrulamadan tamamlandı/fixed/passing iddiasında bulunma.
