import { forwardRef } from "react";

type IconButtonProps = React.ButtonHTMLAttributes<HTMLButtonElement> & {
  label: string;
};

export const IconButton = forwardRef<HTMLButtonElement, IconButtonProps>(
  function IconButton(
    { children, className = "", label, type = "button", ...props },
    ref,
  ) {
    return (
      <button
        aria-label={label}
        className={`grid size-11 shrink-0 place-items-center rounded-lg border border-line bg-surface text-muted motion-safe:transition-[background-color,border-color,transform] motion-safe:duration-150 hover:border-accent/40 hover:bg-brand-soft active:translate-y-px disabled:cursor-not-allowed disabled:opacity-45 ${className}`}
        ref={ref}
        type={type}
        {...props}
      >
        {children}
      </button>
    );
  },
);
