import type { Metadata, Viewport } from "next";
import { Figtree } from "next/font/google";
import { Suspense } from "react";
import { Toaster } from "@/components/ui/sonner";
import { LOCALE_META } from "@/i18n/config";
import { MESSAGES } from "@/i18n/messages";
import { DirQueryOverride, I18nProvider } from "@/i18n/I18nProvider";
import { getDir, getLocale, getT } from "@/i18n/server";
import "./globals.css";

const figtree = Figtree({ subsets: ["latin", "latin-ext"], variable: "--font-figtree", display: "swap" });

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return {
  title: { default: "SynQ Psy", template: "%s | SynQ Psy" },
  description: t("shell.meta.description"),
  icons: {
    icon: "/logo.svg",
    shortcut: "/logo.svg",
    apple: "/logo.svg",
  },
  };
}

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#ffffff",
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const [locale, dir] = await Promise.all([getLocale(), getDir()]);
  return (
    <html lang={LOCALE_META[locale].bcp47} dir={dir} className={figtree.variable} suppressHydrationWarning>
      <body className="bg-white antialiased">
        <I18nProvider locale={locale} dir={dir} messages={MESSAGES[locale]}>
          {children}
          <Suspense fallback={null}><DirQueryOverride /></Suspense>
          <Toaster richColors position={dir === "rtl" ? "top-left" : "top-right"} dir={dir} />
        </I18nProvider>
      </body>
    </html>
  );
}
