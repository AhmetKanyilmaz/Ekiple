"use client";

import "@fontsource-variable/ibm-plex-sans";
import "./globals.css";
import AppError from "./error";

export default function GlobalError(props: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang="tr" data-theme="light">
      <body className="font-sans antialiased">
        <AppError {...props} />
      </body>
    </html>
  );
}
