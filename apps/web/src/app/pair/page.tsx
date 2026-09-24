import { AuthShell } from "@/components/auth/auth-shell";

import { PairDisplay } from "./pair-display";

export default function PairPage() {
  return (
    <AuthShell
      context="Her çevrim içi ekranı güvenli bir giriş noktasına dönüştürün."
      description="Bu cihaz çevrim içi kaldığı sürece çalışan giriş ve çıkış QR kodunu gösterecek."
      title="Bu ekranı bağla"
    >
      <PairDisplay />
    </AuthShell>
  );
}
