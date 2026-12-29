import type { Metadata, Viewport } from "next";
import { Inter, Oswald } from "next/font/google";
import "./globals.css";
import { Header } from "@/components/Header";
import { Footer } from "@/components/Footer";
import { ChatWidget } from "@/components/ChatWidget";
import { ServiceWorkerRegister } from "@/components/ServiceWorkerRegister";
import { NavigationLoader } from "@/components/NavigationLoader";
import { site } from "@/content/site";
import { JsonLd } from "@/components/JsonLd";
import { venueJsonLd, websiteJsonLd } from "@/lib/seo";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter", display: "swap" });
const oswald = Oswald({ subsets: ["latin"], variable: "--font-oswald", display: "swap" });

const HOME_DESCRIPTION =
  "Queensland's first dedicated badminton venue in Crestmead, Brisbane: 9 BWF courts for hire 7 days, junior and adult coaching, social play and a club.";

export const metadata: Metadata = {
  metadataBase: new URL(site.url),
  title: { default: "Brisbane Badminton | Badminton Courts, Court Hire & Coaching in Brisbane", template: `%s | ${site.name}` },
  description: HOME_DESCRIPTION,
  applicationName: site.name,
  robots: { index: true, follow: true, googleBot: { index: true, follow: true, "max-image-preview": "large", "max-snippet": -1 } },
  twitter: { card: "summary_large_image" },
  appleWebApp: { capable: true, title: "Badminton", statusBarStyle: "black" },
  openGraph: {
    type: "website",
    siteName: site.name,
    title: "Brisbane Badminton | Badminton Courts, Court Hire & Coaching in Brisbane",
    description: HOME_DESCRIPTION,
    locale: "en_AU",
    url: "/",
  },
};

export const viewport: Viewport = { themeColor: "#323233" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    // suppressHydrationWarning: browser extensions (e.g. Grammarly) add attributes to <html>/<body>
    // before React loads. This only silences attribute mismatches on these two tags.
    <html lang="en-AU" className={`${inter.variable} ${oswald.variable}`} suppressHydrationWarning>
      <body className="flex min-h-screen flex-col" suppressHydrationWarning>
        <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[100] focus:rounded focus:bg-white focus:px-4 focus:py-2 focus:text-ink">
          Skip to content
        </a>
        <Header />
        <main id="main" className="flex-1">{children}</main>
        <Footer />
        <ChatWidget />
        <ServiceWorkerRegister />
        <NavigationLoader />
        <JsonLd data={venueJsonLd} />
        <JsonLd data={websiteJsonLd} />
      </body>
    </html>
  );
}
