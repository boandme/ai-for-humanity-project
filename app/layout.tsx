import type { Metadata, Viewport } from "next";
import Link from "next/link";
import { Logo } from "@/components/Logo";
import "./globals.css";

export const metadata: Metadata = {
  title: "ClearLabel: a prescription label you can see and hear",
  description: "Photograph a prescription label. On-device AI reads it and turns the instructions into a large-print, pictogram daily schedule you can hear read aloud.",
};
export const viewport: Viewport = { themeColor: "#1d4ed8", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen flex flex-col">
        <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 bg-white px-3 py-2 rounded z-50">Skip to content</a>
        <header className="sticky top-0 z-30 border-b border-line bg-white/90 backdrop-blur">
          <nav aria-label="Main" className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-3">
            <Link href="/" className="flex shrink-0 items-center gap-2 text-lg font-semibold tracking-tight"><Logo />ClearLabel</Link>
            <ul className="flex items-center gap-1 text-[15px]">
              {[["/read", "Read a label"], ["/how", "How it works"]].map(([h, l]) => (
                <li key={h}><Link className="rounded-md px-2 py-1.5 hover:bg-brand-soft sm:px-3" href={h}>{l}</Link></li>
              ))}
            </ul>
          </nav>
        </header>
        <main id="main" className="flex-1">{children}</main>
        <footer className="border-t border-line bg-white">
          <div className="mx-auto max-w-7xl space-y-1 px-4 py-6 text-sm text-muted">
            <p>ClearLabel is an educational prototype, not a clinically validated product or medical device. It never changes or adds to your instructions. Always confirm with your pharmacist.</p>
            <p>OCR: Tesseract (Apache-2.0) via tesseract.js. Drug names: NLM RxNorm. Medicine information links: NLM MedlinePlus.</p>
          </div>
        </footer>
      </body>
    </html>
  );
}
