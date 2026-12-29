import type { MetadataRoute } from "next";
import { site } from "@/content/site";
import { getPublicPrograms } from "@/lib/programs";
import { getShop } from "@/lib/shop";
import { absoluteUrl } from "@/lib/seo";

// Rebuilt hourly so new programs and products appear without a deploy.
export const revalidate = 3600;

/** Most important pages first: court hire and the academy are the main searches. */
const PRIORITY: Record<string, number> = { "/": 1, "/court-hire": 0.95, "/academy": 0.95, "/academy/enrol": 0.8, "/contact": 0.8, "/events": 0.7, "/pro-shop": 0.7 };

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const now = new Date();
  const [programs, shop] = await Promise.all([getPublicPrograms(), getShop()]);
  const pages = [...site.nav.map((n) => n.href), "/academy/enrol", "/app"];
  const programPages = programs.map((p) => p.href).filter((h) => h.startsWith("/academy/programs/"));
  return [
    ...[...new Set(pages)].map((path) => ({
      url: absoluteUrl(path),
      lastModified: now,
      changeFrequency: (path === "/events" || path === "/pro-shop" ? "weekly" : "monthly") as "weekly" | "monthly",
      priority: PRIORITY[path] ?? 0.6,
    })),
    ...[...new Set(programPages)].map((path) => ({ url: absoluteUrl(path), lastModified: now, changeFrequency: "monthly" as const, priority: 0.85 })),
    ...shop.products.map((p) => ({ url: absoluteUrl(`/pro-shop/${p.slug}`), lastModified: now, changeFrequency: "weekly" as const, priority: 0.5 })),
  ];
}
