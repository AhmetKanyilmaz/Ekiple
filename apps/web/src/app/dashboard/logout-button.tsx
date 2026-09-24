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
      className="mt-4 flex min-h-11 w-full items-center gap-3 rounded-lg px-3 text-sm font-medium text-emerald-50/70 motion-safe:transition-colors hover:bg-white/8 hover:text-white disabled:cursor-not-allowed disabled:opacity-45"
      disabled={isSubmitting}
      onClick={handleLogout}
      type="button"
    >
      <LogOut aria-hidden="true" size={18} strokeWidth={1.8} />
      {isSubmitting ? "Çıkış yapılıyor…" : "Çıkış yap"}
    </button>
  );
}
