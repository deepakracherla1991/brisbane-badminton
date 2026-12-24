import { createClient } from "@supabase/supabase-js";
import { site, type Program } from "@/content/site";
import { isSupabaseConfigured, supabaseKey, supabaseUrl } from "@/lib/supabase/config";

/** A row of public.academy_programs (migration 0013). */
export type AcademyProgram = {
  id: string;
  /** Age limits (migration 0023); empty = any age. */
  min_age?: number | null;
  max_age?: number | null;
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
type Row = { slug: string; name: string; audience: string; summary: string; href: string; image_url: string | null; booking_key?: string | null; bookable?: boolean };

export async function getPublicPrograms(): Promise<Program[]> {
  const fallback = site.academy.programs;
  if (!isSupabaseConfigured) return fallback;
  try {
    const supabase = createClient(supabaseUrl, supabaseKey, { auth: { persistSession: false, autoRefreshToken: false } });
    const query = (columns: string) =>
      supabase.from("academy_programs").select(columns).eq("active", true).order("sort_order").order("created_at").returns<Row[]>();
    // booking_key and bookable come with migration 0017.
    let { data, error } = await query("slug, name, audience, summary, href, image_url, booking_key, bookable");
    if (error) ({ data, error } = await query("slug, name, audience, summary, href, image_url"));
    if (error || !data?.length) return fallback;
    return data.map((p) => ({
      slug: p.slug,
      name: p.name,
      audience: p.audience,
      summary: p.summary,
      // Bookable programs open their public page (plans, prices, classes); booking from there asks to log in.
      href: p.booking_key && p.bookable ? `/academy/programs/${p.slug}` : p.href || "/contact",
      image: p.image_url || undefined,
      points: [],
    }));
  } catch {
    return fallback;
  }
}
