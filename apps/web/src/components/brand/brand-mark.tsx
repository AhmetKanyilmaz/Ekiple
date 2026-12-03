import Image from "next/image";

export function BrandMark({
  compact = false,
  tone = "dark",
}: {
  compact?: boolean;
  tone?: "light" | "dark";
}) {
  return (
    <div
      aria-label="Ekiple"
      className="inline-flex min-w-0 items-center gap-3"
      role="img"
    >
      <Image
        alt=""
        src="/ekiple.png"
        loading="eager"
        width={44}
        height={44}
        className="size-11 shrink-0 rounded-xl"
      />
      {!compact ? (
        <span
          className={`truncate text-2xl font-semibold tracking-[-0.045em] ${tone === "light" ? "text-white" : "text-ink"}`}
        >
          Ekiple
        </span>
      ) : null}
    </div>
  );
}
