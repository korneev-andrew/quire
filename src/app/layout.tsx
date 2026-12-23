import type { Metadata } from "next";
import Script from "next/script";
import type { ReactNode } from "react";
import { PrefsProvider } from "@/components/PrefsProvider";
import "@fontsource/literata/latin-400.css";
import "@fontsource/literata/latin-700.css";
import "@fontsource/literata/cyrillic-400.css";
import "@fontsource/literata/cyrillic-700.css";
import "@fontsource/cormorant-garamond/latin-500.css";
import "@fontsource/cormorant-garamond/latin-600.css";
import "@fontsource/cormorant-garamond/latin-italic.css";
import "@fontsource/cormorant-garamond/cyrillic-500.css";
import "@fontsource/cormorant-garamond/cyrillic-600.css";
import "@fontsource/cormorant-garamond/cyrillic-italic.css";
import "./globals.css";

export const metadata: Metadata = {
  title: "Quire",
  description: "An illustrated reader: real pages, living miniatures, and reading aloud.",
  icons: { icon: "/logo-mark.png" },
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" data-theme="paper" suppressHydrationWarning>
      <head>
        <Script src="/prefs-boot.js" strategy="beforeInteractive" />
      </head>
      <body>
        <PrefsProvider>{children}</PrefsProvider>
      </body>
    </html>
  );
}
