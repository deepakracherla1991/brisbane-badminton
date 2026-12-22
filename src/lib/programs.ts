import { createClient } from "@supabase/supabase-js";
import { site, type Program } from "@/content/site";
import { isSupabaseConfigured, supabaseKey, supabaseUrl } from "@/lib/supabase/config";

/** A row of public.academy_programs (migration 0013). */
export type AcademyProgram = {
  id: string;
  slug: string;
  name: string;
  audience: string;
  summary: string;
  href: string;
  image_url: string | null;
  sort_order: number;
  active: boolean;
  /** Migration 0017: has its own plans and classes in the portal. */
  bookable?: boolean;
  booking_key?: string | null;
};

/**
 * Programs shown on the website, in display order.
 * Read with a cookie-less client so public pages stay static (refreshed when an admin saves).
 * Falls back to the programs in src/content/site.ts until Supabase and migration 0013 are set up.
 */
export async function getPublicPrograms(): Promise<Program[]> {
  const fallback = site.academy.programs;
  if (!isSupabaseConfigured) return fallback;
  try {
    const supabase = createClient(supabaseUrl, supabaseKey, { auth: { persistSession: false, autoRefreshToken: false } });
    const { data, error } = await supabase
      .from("academy_programs")
      .select("slug, name, audience, summary, href, image_url")
      .eq("active", true)
      .order("sort_order")
      .order("created_at");
    if (error || !data?.length) return fallback;
    return data.map((p) => ({
      slug: p.slug,
      name: p.name,
      audience: p.audience,
      summary: p.summary,
      href: p.href || "/contact",
      image: p.image_url || undefined,
      points: [],
    }));
  } catch {
    return fallback;
  }
}
