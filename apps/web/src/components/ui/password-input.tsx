"use client";

import { Eye, EyeOff } from "lucide-react";
import { useId, useState, type ComponentProps } from "react";

type PasswordInputProps = Omit<ComponentProps<"input">, "type"> & {
  containerClassName?: string;
};

export function PasswordInput({
  className = "field-input",
  containerClassName = "",
  disabled,
  id,
  ...props
}: PasswordInputProps) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const [visible, setVisible] = useState(false);

  return (
    <div className={`relative ${containerClassName}`}>
      <input
        {...props}
        className={`${className} pr-12`}
        disabled={disabled}
        id={inputId}
        type={visible ? "text" : "password"}
      />
      <button
        aria-controls={inputId}
        aria-label={visible ? "Şifreyi gizle" : "Şifreyi göster"}
        aria-pressed={visible}
        className="absolute inset-y-0 right-0 flex w-11 items-center justify-center rounded-r-lg text-muted hover:text-accent focus-visible:outline-offset-[-3px] disabled:opacity-45"
        disabled={disabled}
        onClick={() => setVisible((current) => !current)}
        type="button"
      >
        {visible ? (
          <EyeOff aria-hidden="true" size={19} />
        ) : (
          <Eye aria-hidden="true" size={19} />
        )}
      </button>
    </div>
  );
}
