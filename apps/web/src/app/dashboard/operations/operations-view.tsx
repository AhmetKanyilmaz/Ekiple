"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  CircleAlert,
  SlidersHorizontal,
} from "lucide-react";

import { PageHeader } from "@/components/ui/page-header";
import {
  filterOperationItems,
  operationCategories,
  sortOperationItems,
  summarizeOperationItems,
  type OperationCategory,
  type OperationFilters,
  type OperationItem,
  type OperationSeverity,
} from "@/lib/operations/items";

const categoryLabels: Record<OperationCategory, string> = {
  NO_SHOW: "Giriş bekleyen",
  MISSING_CHECKOUT: "Eksik çıkış",
  UNSCHEDULED: "Plansız giriş",
  BRANCH_MISMATCH: "Şube uyuşmazlığı",
  PENDING_CORRECTION: "Düzeltme talebi",
  PENDING_LEAVE: "İzin talebi",
};

const severityLabels: Record<OperationSeverity, string> = {
  critical: "Acil",
  warning: "Kontrol edilmeli",
  info: "İnceleme bekliyor",
};

export function OperationsView({ items }: { items: OperationItem[] }) {
  const [filters, setFilters] = useState<OperationFilters>({
    category: "ALL",
    severity: "ALL",
    branchId: "ALL",
  });
  const summary = useMemo(() => summarizeOperationItems(items), [items]);
  const visibleItems = useMemo(
    () => selectVisibleOperationItems(items, filters),
    [filters, items],
  );
  const branches = useMemo(() => buildOperationBranchOptions(items), [items]);
  const hasFilters = Object.values(filters).some((value) => value !== "ALL");

  return (
    <div className="space-y-6">
      <PageHeader
        action={
          <Link className="secondary-button" href="/dashboard/reports">
            Puantaj ve raporlar
            <ArrowUpRight aria-hidden="true" size={16} />
          </Link>
        }
        description="Gecikme, devam anomalisi ve bekleyen talepleri öncelik sırasıyla çözün."
        title="Operasyon merkezi"
      />

      <section
        aria-label="Açık operasyon özeti"
        className="surface-panel overflow-hidden"
      >
        <div className="grid grid-cols-2 divide-x divide-y divide-line sm:grid-cols-4 sm:divide-y-0">
          <SummaryCell label="Toplam açık iş" value={summary.total} />
          <SummaryCell
            label="Acil"
            tone="critical"
            value={summary.bySeverity.critical}
          />
          <SummaryCell
            label="Kontrol edilmeli"
            tone="warning"
            value={summary.bySeverity.warning}
          />
          <SummaryCell
            label="İnceleme bekliyor"
            tone="info"
            value={summary.bySeverity.info}
          />
        </div>
        <div className="grid grid-cols-2 border-t border-line bg-canvas/45 sm:grid-cols-3 lg:grid-cols-6">
          {operationCategories.map((category) => (
            <button
              className="flex items-center justify-between gap-3 border-b border-r border-line px-4 py-3 text-left transition-colors hover:bg-surface sm:[&:nth-last-child(-n+3)]:border-b-0 lg:border-b-0"
              key={category}
              onClick={() =>
                setFilters((current) => ({ ...current, category }))
              }
              type="button"
            >
              <span className="text-xs font-medium text-muted">
                {categoryLabels[category]}
              </span>
              <span className="text-sm font-semibold tabular-nums text-ink">
                {summary.byCategory[category]}
              </span>
            </button>
          ))}
        </div>
      </section>

      <section aria-label="Operasyon filtreleri" className="surface-panel p-5">
        <div className="flex items-center gap-2 text-ink">
          <SlidersHorizontal aria-hidden="true" size={18} />
          <h2 className="font-semibold">İş kuyruğunu daralt</h2>
        </div>
        <div className="mt-4 grid gap-4 md:grid-cols-3">
          <FilterSelect
            label="Konu"
            onChange={(value) =>
              setFilters((current) => ({
                ...current,
                category: value as OperationFilters["category"],
              }))
            }
            options={operationCategories.map((category) => ({
              value: category,
              label: categoryLabels[category],
            }))}
            value={filters.category}
          />
          <FilterSelect
            label="Öncelik"
            onChange={(value) =>
              setFilters((current) => ({
                ...current,
                severity: value as OperationFilters["severity"],
              }))
            }
            options={Object.entries(severityLabels).map(([value, label]) => ({
              value,
              label,
            }))}
            value={filters.severity}
          />
          <FilterSelect
            label="Şube"
            onChange={(value) =>
              setFilters((current) => ({ ...current, branchId: value }))
            }
            options={branches}
            value={filters.branchId}
          />
        </div>
      </section>

      <section
        aria-label="Açık iş kuyruğu"
        className="surface-panel overflow-hidden"
      >
        <div className="flex items-center justify-between gap-4 border-b border-line px-5 py-4 sm:px-6">
          <div>
            <h2 className="font-semibold text-ink">Açık iş kuyruğu</h2>
            <p aria-live="polite" className="mt-0.5 text-sm text-muted">
              {visibleItems.length} kayıt gösteriliyor
            </p>
          </div>
          {hasFilters ? (
            <button
              className="text-sm font-semibold text-accent hover:text-brand"
              onClick={() =>
                setFilters({
                  category: "ALL",
                  severity: "ALL",
                  branchId: "ALL",
                })
              }
              type="button"
            >
              Filtreleri temizle
            </button>
          ) : null}
        </div>

        {visibleItems.length ? (
          <div className="divide-y divide-line">
            {visibleItems.map((item) => (
              <OperationRow item={item} key={item.id} />
            ))}
          </div>
        ) : (
          <div className="px-5 py-12 text-center sm:px-6">
            <CheckCircle2
              aria-hidden="true"
              className="mx-auto text-accent"
              size={30}
              strokeWidth={1.7}
            />
            <h3 className="mt-3 font-semibold text-ink">
              {hasFilters
                ? "Bu filtrelerde açık iş yok"
                : "Açık operasyon kaydı yok"}
            </h3>
            <p className="mx-auto mt-1 max-w-lg text-sm text-muted">
              {hasFilters
                ? "Diğer açık işleri görmek için filtreleri temizleyin."
                : "Yeni bir gecikme, devam anomalisi veya talep oluştuğunda burada görünür."}
            </p>
          </div>
        )}
      </section>
    </div>
  );
}

export function buildOperationBranchOptions(items: readonly OperationItem[]) {
  const branches = new Map<string, string>();
  for (const item of items) branches.set(item.branchId, item.branchName);
  return [...branches.entries()]
    .map(([value, label]) => ({ value, label }))
    .sort((left, right) => left.label.localeCompare(right.label, "tr"));
}

export function normalizeOperationFilters(
  input: Record<string, unknown>,
  items: readonly OperationItem[],
): OperationFilters {
  const branches = new Set(items.map((item) => item.branchId));
  const category = operationCategories.includes(
    input.category as OperationCategory,
  )
    ? (input.category as OperationCategory)
    : "ALL";
  const severity = ["critical", "warning", "info"].includes(
    String(input.severity),
  )
    ? (input.severity as OperationSeverity)
    : "ALL";
  const branchId =
    typeof input.branchId === "string" && branches.has(input.branchId)
      ? input.branchId
      : "ALL";
  return { category, severity, branchId };
}

export function selectVisibleOperationItems(
  items: readonly OperationItem[],
  filters: OperationFilters,
) {
  return sortOperationItems(filterOperationItems(items, filters));
}

function OperationRow({ item }: { item: OperationItem }) {
  return (
    <article className="relative grid gap-4 px-5 py-5 pl-7 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center sm:px-6 sm:pl-8">
      <span
        aria-hidden="true"
        className={`absolute inset-y-0 left-0 w-1 ${severityBar[item.severity]}`}
      />
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <SeverityBadge severity={item.severity} />
          <span className="text-xs font-medium text-muted">
            {categoryLabels[item.category]}
          </span>
        </div>
        <h3 className="mt-2 font-semibold text-ink">{item.employeeName}</h3>
        <p className="mt-0.5 text-sm text-muted">
          {item.branchName} · {item.detail}
        </p>
        <time
          className="mt-2 block text-xs tabular-nums text-muted"
          dateTime={item.occurredAt}
        >
          {formatOccurredAt(item.occurredAt)}
        </time>
      </div>
      <Link className="secondary-button w-fit" href={item.href}>
        İncele
        <ArrowUpRight aria-hidden="true" size={16} />
      </Link>
    </article>
  );
}

function SeverityBadge({ severity }: { severity: OperationSeverity }) {
  const Icon = severity === "critical" ? CircleAlert : AlertTriangle;
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ${severityBadge[severity]}`}
    >
      <Icon aria-hidden="true" size={13} />
      {severityLabels[severity]}
    </span>
  );
}

function SummaryCell({
  label,
  value,
  tone = "neutral",
}: {
  label: string;
  value: number;
  tone?: OperationSeverity | "neutral";
}) {
  return (
    <div className="px-5 py-5">
      <p className="text-xs font-medium text-muted">{label}</p>
      <p
        className={`mt-1 text-2xl font-semibold tabular-nums ${summaryTone[tone]}`}
      >
        {value}
      </p>
    </div>
  );
}

function FilterSelect({
  label,
  onChange,
  options,
  value,
}: {
  label: string;
  onChange: (value: string) => void;
  options: { value: string; label: string }[];
  value: string;
}) {
  return (
    <label className="grid gap-1.5 text-sm font-medium text-ink">
      {label}
      <select
        className="field-input"
        onChange={(event) => onChange(event.target.value)}
        value={value}
      >
        <option value="ALL">Tümü</option>
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </label>
  );
}

const severityBar: Record<OperationSeverity, string> = {
  critical: "bg-red-500",
  warning: "bg-warning",
  info: "bg-accent",
};

const severityBadge: Record<OperationSeverity, string> = {
  critical: "bg-red-100 text-red-800 dark:bg-red-950/45 dark:text-red-200",
  warning:
    "bg-amber-100 text-amber-800 dark:bg-amber-950/45 dark:text-amber-200",
  info: "bg-blue-100 text-brand dark:bg-blue-950/45 dark:text-blue-200",
};

const summaryTone = {
  neutral: "text-ink",
  critical: "text-red-700 dark:text-red-300",
  warning: "text-warning",
  info: "text-accent",
} as const;

function formatOccurredAt(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Zaman bilgisi yok";
  return new Intl.DateTimeFormat("tr-TR", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Europe/Istanbul",
  }).format(date);
}
