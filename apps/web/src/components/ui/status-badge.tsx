const tones = {
  neutral: "bg-slate-100 text-slate-700 ring-slate-200",
  success: "bg-[#e8f4f0] text-[#0b655c] ring-[#cce6de]",
  warning: "bg-[#fff4e5] text-[#91500d] ring-[#f1d5ad]",
  danger: "bg-[#fdf0f0] text-[#b54747] ring-[#edcccc]",
} as const;

export function StatusBadge({
  children,
  tone = "neutral",
}: {
  children: React.ReactNode;
  tone?: keyof typeof tones;
}) {
  return (
    <span
      className={`inline-flex w-fit items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset ${tones[tone]}`}
    >
      <span
        aria-hidden="true"
        className="size-1.5 rounded-full bg-current opacity-75"
      />
      {children}
    </span>
  );
}
