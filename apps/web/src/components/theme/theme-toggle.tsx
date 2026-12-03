"use client";

import { Moon, Sun } from "lucide-react";
import { useSyncExternalStore } from "react";

type Theme = "dark" | "light";

const storageKey = "workforce-theme";
const themeChangeEvent = "workforce-theme-change";

function themeFromDocument(): Theme {
  return document.documentElement.dataset.theme === "dark" ? "dark" : "light";
}

export function ThemeToggle({ compact = false }: { compact?: boolean }) {
  const theme = useSyncExternalStore(
    (onStoreChange) => {
      window.addEventListener(themeChangeEvent, onStoreChange);
      return () => window.removeEventListener(themeChangeEvent, onStoreChange);
    },
    themeFromDocument,
    () => "light",
  );

  const nextTheme = theme === "dark" ? "light" : "dark";
  const label = nextTheme === "dark" ? "Koyu moda geç" : "Açık moda geç";

  function toggleTheme() {
    document.documentElement.dataset.theme = nextTheme;
    window.localStorage.setItem(storageKey, nextTheme);
    window.dispatchEvent(new Event(themeChangeEvent));
  }

  return (
    <button
      aria-label={label}
      className={`flex min-h-11 items-center gap-3 rounded-lg px-3 text-sm font-medium text-muted motion-safe:transition-colors hover:bg-brand-soft hover:text-accent ${
        compact ? "justify-center" : "w-full"
      }`}
      onClick={toggleTheme}
      type="button"
    >
      {theme === "dark" ? (
        <Sun aria-hidden="true" size={18} strokeWidth={1.8} />
      ) : (
        <Moon aria-hidden="true" size={18} strokeWidth={1.8} />
      )}
      {!compact ? (
        <span>{theme === "dark" ? "Açık mod" : "Koyu mod"}</span>
      ) : null}
    </button>
  );
}
