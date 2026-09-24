import { ScanLine } from "lucide-react";

export function BrandMark({
  compact = false,
  tone = "light",
}: {
  compact?: boolean;
  tone?: "light" | "dark";
}) {
  return (
    <div
      aria-label="Çalışan Yönetimi"
      className="inline-flex min-w-0 items-center gap-3"
      role="img"
    >
      <span
        className={`relative grid size-10 shrink-0 place-items-center rounded-[10px] ring-1 ${tone === "light" ? "bg-white/10 text-white ring-white/15" : "bg-spruce text-white ring-spruce/10"}`}
      >
        <ScanLine aria-hidden="true" size={21} strokeWidth={1.9} />
        <span className="absolute right-1.5 bottom-1.5 size-1.5 rounded-full bg-[#67d2bf]" />
      </span>
      {!compact ? (
        <span
          className={`truncate text-sm font-semibold tracking-[-0.01em] ${tone === "light" ? "text-white" : "text-ink"}`}
        >
          Çalışan Yönetimi
        </span>
      ) : null}
    </div>
  );
}
