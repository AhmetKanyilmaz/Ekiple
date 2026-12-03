"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { LogOut } from "lucide-react";

import { createClient } from "@/lib/supabase/client";

export function LogoutButton() {
  const router = useRouter();
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleLogout() {
    setIsSubmitting(true);
    const supabase = createClient();
    await supabase.auth.signOut();
    router.replace("/login");
    router.refresh();
  }

  return (
    <button
      className="mt-2 flex min-h-11 w-full items-center gap-3 rounded-lg px-3 text-sm font-medium text-muted motion-safe:transition-colors hover:bg-brand-soft hover:text-accent disabled:cursor-not-allowed disabled:opacity-45"
      disabled={isSubmitting}
      onClick={handleLogout}
      type="button"
    >
      <LogOut aria-hidden="true" size={18} strokeWidth={1.8} />
      {isSubmitting ? "Çıkış yapılıyor…" : "Çıkış yap"}
    </button>
  );
}
