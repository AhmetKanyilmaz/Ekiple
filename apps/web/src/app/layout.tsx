import type { Metadata } from "next";
import "@fontsource-variable/ibm-plex-sans";
import "./globals.css";

export const metadata: Metadata = {
  title: "Ekiple | Ekip ve çalışma yönetimi",
  applicationName: "Ekiple",
  icons: { icon: "/ekiple.png", apple: "/ekiple.png" },
  description: "Küçük işletmeler için çalışan ve devam yönetimi platformu.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html data-theme="light" lang="tr" suppressHydrationWarning>
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html:
              "(()=>{try{const saved=localStorage.getItem('workforce-theme');const theme=saved==='dark'||saved==='light'?saved:matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light';document.documentElement.dataset.theme=theme}catch{document.documentElement.dataset.theme='light'}})()",
          }}
        />
      </head>
      <body className="font-sans antialiased">{children}</body>
    </html>
  );
}
