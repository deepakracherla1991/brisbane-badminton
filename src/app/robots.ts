import type { MetadataRoute } from "next";
import { site } from "@/content/site";

export default function robots(): MetadataRoute.Robots {
  return {
    // The member portal, sign-in pages and APIs aren't for search results.
    rules: { userAgent: "*", allow: "/", disallow: ["/portal", "/api/", "/auth/", "/academy/enrol/complete"] },
    sitemap: `${site.url}/sitemap.xml`,
    host: site.url,
  };
}
