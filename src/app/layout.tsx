import type { Metadata, Viewport } from "next";
import { Montserrat } from "next/font/google";
import { SITE_URL, site } from "@/data/site";
import { DEFAULT_WORKS, getContent } from "@/lib/content";
import { SiteContentProvider } from "@/components/SiteContent";
import Analytics from "@/components/Analytics";
import "./globals.css";

// Montserrat: тот же шрифт, что на плакатах и прайсах FOX (жирные заголовки капсом).
const font = Montserrat({ subsets: ["cyrillic", "latin"], variable: "--font-main", display: "swap" });

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  alternates: { types: { "text/plain": [{ url: "/llms.txt", title: "llms.txt" }] } },
  verification: {
    // коды подтверждения из Google Search Console и Яндекс Вебмастера (переменные в Vercel)
    ...(process.env.GOOGLE_SITE_VERIFICATION ? { google: process.env.GOOGLE_SITE_VERIFICATION } : {}),
    yandex: process.env.YANDEX_VERIFICATION || "606e1fe412b1370f", // Яндекс Вебмастер (ещё и файл public/yandex_606e1fe412b1370f.html)
  },
  title: site.title,
  description: "Ремонт двигателя, подвески, ТО, шиномонтаж и аквабласт. Лисий Нос, ежедневно 10:00-21:00. Рейтинг 5,0 на Яндекс Картах.",
};
export const viewport: Viewport = { themeColor: "#0a0a0a" };

const ldBase = {
  "@context": "https://schema.org", "@type": "AutoRepair", name: "FOX Car Service", url: SITE_URL, priceRange: "₽₽", sameAs: [site.org, "https://t.me/foxcarservice98"], areaServed: ["Лисий Нос", "Сестрорецк", "Ольгино", "Лахта", "Санкт-Петербург"], telephone: "+79533702010", logo: `${SITE_URL}/brand/logo.png`, image: `${SITE_URL}/photo/hero-wide.jpg`,
  address: { "@type": "PostalAddress", streetAddress: "Большой просп., 10", addressLocality: "посёлок Лисий Нос", addressCountry: "RU" },
  geo: { "@type": "GeoCoordinates", latitude: site.lat, longitude: site.lon },
  openingHours: "Mo-Su 10:00-21:00",
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const c = await getContent();
  const ld = { ...ldBase, aggregateRating: { "@type": "AggregateRating", ratingValue: Number(c.badge.rating.replace(",", ".")), ratingCount: c.badge.votes } };
  const value = { prices: c.prices, badge: c.badge, hiddenReviews: c.hiddenReviews, works: c.works ?? DEFAULT_WORKS, extraServices: c.extraServices, hiddenServices: c.hiddenServices, promos: c.promos };
  return (
    <html lang="ru" className={font.variable}>
      <body>
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(ld) }} />
        <SiteContentProvider value={value}>{children}</SiteContentProvider>
        <Analytics />
      </body>
    </html>
  );
}
