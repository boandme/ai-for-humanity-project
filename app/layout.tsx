import type { Metadata, Viewport } from "next";
import Link from "next/link";
import { Logo } from "@/components/Logo";
import { DisplaySettings } from "@/components/DisplaySettings";
import { SETTINGS_SCRIPT } from "@/lib/settings";
import { sans } from "./fonts";
import "./globals.css";

export const metadata: Metadata = {
  title: "ClearLabel: a prescription label you can see and hear",
  description: "Photograph a prescription label. On-device AI reads it and turns the instructions into a large-print, pictogram daily schedule you can hear read aloud.",
};
export const viewport: Viewport = { themeColor: "#111111", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={sans.variable} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: SETTINGS_SCRIPT }} />
      </head>
      <body className="flex min-h-screen flex-col">
        <a href="#main" className="sr-only z-50 bg-white px-3 py-2 focus:not-sr-only focus:absolute focus:left-2 focus:top-2">Skip to content</a>
        <header className="border-b-4 border-ink bg-white">
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-x-6 gap-y-3 px-4 py-3">
            <nav aria-label="Main" className="flex flex-wrap items-center gap-x-4 gap-y-1">
              <Link href="/" className="mr-2 flex shrink-0 items-center gap-2 text-xl font-bold"><Logo />ClearLabel</Link>
              {[["/read", "Read a label"], ["/how", "How it works"]].map(([h, l]) => (
                <Link key={h} className="py-2 font-bold underline-offset-4 hover:underline hover:decoration-2" href={h}>{l}</Link>
              ))}
            </nav>
            <DisplaySettings />
          </div>
        </header>
        <main id="main" className="flex-1">{children}</main>
        <footer className="border-t-4 border-ink bg-white">
          <div className="mx-auto max-w-7xl space-y-2 px-4 py-6 text-muted">
            <p>ClearLabel is an educational prototype, not a clinically validated product or medical device. It never changes or adds to your instructions. Always confirm with your pharmacist.</p>
            <p className="text-sm">OCR: Tesseract (Apache-2.0) via tesseract.js. Drug names: NLM RxNorm. Medicine information links: NLM MedlinePlus.</p>
          </div>
        </footer>
      </body>
    </html>
  );
}
