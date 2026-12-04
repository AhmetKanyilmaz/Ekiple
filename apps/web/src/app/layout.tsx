import type { Metadata } from "next";
import "@fontsource-variable/ibm-plex-sans";
import "./globals.css";
import { DemoExperience } from "@/components/demo/demo-banner";
import { getDemoPolicy } from "@/lib/demo/policy";
import { getServerSupabaseConfig } from "@/lib/env/runtime-config";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Ekiple | Ekip ve çalışma yönetimi",
  applicationName: "Ekiple",
  icons: { icon: "/ekiple.png", apple: "/ekiple.png" },
  description: "Küçük işletmeler için çalışan ve devam yönetimi platformu.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  const config = getServerSupabaseConfig();
  const runtimeConfig = JSON.stringify({
    apiOrigin: config.appUrl,
    supabaseOrigin: config.publicUrl,
    publishableKey: config.publishableKey,
    version: 1,
  }).replace(/</g, "\\u003c");

  return (
    <html data-theme="light" lang="tr" suppressHydrationWarning>
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `window.__EKIPLE_RUNTIME_CONFIG__=${runtimeConfig};`,
          }}
        />
        <script
          dangerouslySetInnerHTML={{
            __html:
              "(()=>{try{const saved=localStorage.getItem('workforce-theme');const theme=saved==='dark'||saved==='light'?saved:matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light';document.documentElement.dataset.theme=theme}catch{document.documentElement.dataset.theme='light'}})()",
          }}
        />
      </head>
      <body className="font-sans antialiased">
        <DemoExperience enabled={getDemoPolicy().enabled}>
          {children}
        </DemoExperience>
      </body>
    </html>
  );
}
