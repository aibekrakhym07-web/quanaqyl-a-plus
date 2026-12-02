import type { Metadata } from "next";
import { headers } from "next/headers";
import "./globals.css";
import "./portal.css";
import "./shop.css";
import "./focus.css";

const title = "QuanAQYL A+ — Физика";
const description = "Физика для школьников 7-12 класса на русском и казахском: диагностика, задачи, личный план и прогресс.";

// Absolute URLs for link previews (Telegram, WhatsApp) are built from the request host,
// so the same build works on localhost and on the deployed domain.
export async function generateMetadata(): Promise<Metadata> {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:5173";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  const base = new URL(`${proto}://${host}`);
  const image = { url: new URL("/og-image.jpg", base).toString(), width: 1200, height: 630, alt: "QuanAQYL A+" };
  return {
    metadataBase: base,
    title,
    description,
    icons: { icon: "/favicon.svg", shortcut: "/favicon.svg" },
    openGraph: { type: "website", siteName: "QuanAQYL A+", title, description, url: base.toString(), images: [image], locale: "ru_RU" },
    twitter: { card: "summary_large_image", title, description, images: [image.url] },
  };
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ru">
      <body className="antialiased">{children}</body>
    </html>
  );
}
