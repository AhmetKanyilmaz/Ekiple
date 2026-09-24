export type MetricItem = {
  label: string;
  value: number | string;
  tone?: "neutral" | "success" | "warning" | "danger";
};

const valueTones = {
  neutral: "text-ink",
  success: "text-signal",
  warning: "text-[#9b5712]",
  danger: "text-red-700",
} as const;

export function MetricStrip({ items }: { items: MetricItem[] }) {
  return (
    <dl className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-6">
      {items.map((item) => (
        <div
          className="border-b border-line px-4 py-4 last:border-b-0 even:border-l sm:border-b-0 sm:border-l sm:first:border-l-0 xl:px-5"
          key={item.label}
        >
          <dt className="text-xs font-medium text-slate-500">{item.label}</dt>
          <dd
            className={`tabular-nums mt-1 text-2xl font-semibold tracking-tight ${valueTones[item.tone ?? "neutral"]}`}
          >
            {item.value}
          </dd>
        </div>
      ))}
    </dl>
  );
}
