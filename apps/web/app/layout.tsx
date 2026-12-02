import type { Metadata } from "next";
import { Inter, JetBrains_Mono } from "next/font/google";
import "./globals.css";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter" });
const mono = JetBrains_Mono({ subsets: ["latin"], variable: "--font-jetbrains-mono" });

export const metadata: Metadata = {
  title: { default: "Shipped", template: "%s · Shipped" },
  description: "Planning that computes status from what merged and shipped.",
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${inter.variable} ${mono.variable}`}>
      <body className="keel">
        <header className="keel-topbar">
          <span className="keel-topbar__name">Shipped</span>
          <nav className="keel-nav" aria-label="Main">
            <a href="/" aria-current="page">
              Instance
            </a>
          </nav>
        </header>
        <main className="app-main">{children}</main>
      </body>
    </html>
  );
}
