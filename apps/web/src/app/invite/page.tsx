import { InviteCompletion } from "./invite-completion";

export default function InvitePage() {
  return (
    <main className="grid min-h-screen place-items-center bg-[#f4f6f8] px-5 py-10">
      <section className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-7 shadow-sm">
        <p className="text-sm font-semibold text-emerald-700">
          HESAP AKTİVASYONU
        </p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight">
          Şifrenizi oluşturun
        </h1>
        <p className="mt-3 text-sm leading-6 text-slate-600">
          Davet bağlantınızı tamamlamak için güvenli bir şifre belirleyin.
        </p>
        <InviteCompletion />
      </section>
    </main>
  );
}
