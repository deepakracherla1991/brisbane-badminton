import type { NextConfig } from "next";

const supabaseHost = (() => {
  try {
    return new URL(process.env.NEXT_PUBLIC_SUPABASE_URL ?? "").hostname;
  } catch {
    return "";
  }
})();

const nextConfig: NextConfig = {
  async redirects() {
    // The Services page was merged into the Pro Shop (restringing section).
    return [{ source: "/services", destination: "/pro-shop#restringing", permanent: true }];
  },
  async headers() {
    return [
      {
        // Service worker: always fetch the latest version.
        source: "/sw.js",
        headers: [
          { key: "Content-Type", value: "application/javascript; charset=utf-8" },
          { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
        ],
      },
    ];
  },
  images: {
    // Serve modern formats (AVIF, then WebP) where the browser supports them.
    formats: ["image/avif", "image/webp"],
    // Remote image hosts: any referenced in src/content/site.ts, plus Supabase storage (program photos).
    remotePatterns: [
      { protocol: "https", hostname: "storage.googleapis.com" },
      ...(supabaseHost ? [{ protocol: "https" as const, hostname: supabaseHost, pathname: "/storage/v1/object/public/**" }] : []),
    ],
  },
};

export default nextConfig;
