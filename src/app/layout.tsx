import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import "./globals.css";
import { PwaRegister } from "@/components/PwaRegister";

export const metadata: Metadata = {
  title: { default: "CHATMU", template: "%s · CHATMU" },
  description: "CHATMU - aplikasi chat antar manusia yang cepat, aman, dan menyenangkan.",
  applicationName: "CHATMU",
  manifest: "/manifest.webmanifest",
  appleWebApp: { capable: true, title: "CHATMU", statusBarStyle: "black-translucent" },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  themeColor: "#7c3aed",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

const themeScript = `(function(){try{var t=localStorage.getItem('chatmu-theme')||'system';var d=t==='dark'||(t==='system'&&window.matchMedia('(prefers-color-scheme: dark)').matches);if(d)document.documentElement.classList.add('dark');var a=localStorage.getItem('chatmu-accent');if(a)document.documentElement.style.setProperty('--accent',a);var s=localStorage.getItem('chatmu-font');if(s)document.documentElement.style.setProperty('--font-scale',s);}catch(e){}})();`;

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="id" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className="min-h-dvh antialiased">
        {children}
        <PwaRegister />
      </body>
    </html>
  );
}
