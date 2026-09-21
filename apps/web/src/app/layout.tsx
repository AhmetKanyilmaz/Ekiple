import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Çalışan Yönetimi",
  description: "Küçük işletmeler için çalışan ve devam yönetimi platformu.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="tr">
      <body>{children}</body>
    </html>
  );
}
