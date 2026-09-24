import { AuthShell } from "@/components/auth/auth-shell";

import { InviteCompletion } from "./invite-completion";

export default function InvitePage() {
  return (
    <AuthShell
      context="Ekibinize güvenli ve hızlı şekilde katılın."
      description="Davet bağlantınızı tamamlamak için güvenli bir şifre belirleyin."
      title="Şifrenizi oluşturun"
    >
      <InviteCompletion />
    </AuthShell>
  );
}
