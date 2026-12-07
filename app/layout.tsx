import "./globals.css";
import type { Metadata } from "next";
import { brand } from "@/brand.config";

export const metadata: Metadata = { title: brand.name, description: brand.tagline };

const fam = (f: string) => f.replace(/ /g, "+");

export default function RootLayout({ children }: { children: React.ReactNode }) {
  const c = brand.colors;
  const href = `https://fonts.googleapis.com/css2?family=${fam(brand.fonts.heading)}:wght@600;700&family=${fam(brand.fonts.body)}:wght@400;500;600&display=swap`;
  const vars = {
    "--primary": c.primary, "--on-primary": c.onPrimary, "--accent": c.accent, "--on-accent": c.onAccent,
    "--bg": c.bg, "--surface": c.surface, "--text": c.text, "--muted": c.muted, "--line": c.line,
    "--ok": c.ok, "--low": c.low, "--out": c.out, "--radius": brand.radius,
    "--font-heading": `"${brand.fonts.heading}", system-ui, sans-serif`,
    "--font-body": `"${brand.fonts.body}", system-ui, sans-serif`,
  } as React.CSSProperties;
  return (
    <html lang="en">
      <head>
        <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
        <link rel="icon" href={brand.logo} />
        <link rel="stylesheet" href={href} />
      </head>
      <body style={vars}>{children}</body>
    </html>
  );
}
