import { createClient } from "@supabase/supabase-js";
import { coaches as fallbackCoaches } from "@/content/site";
import { isSupabaseConfigured, supabaseKey, supabaseUrl } from "@/lib/supabase/config";

/** A row of public.academy_coaches (migration 0020). */
export type AcademyCoach = {
  id: string;
  name: string;
  role: string;
  bio: string | null;
  image_url: string | null;
  sort_order: number;
  active: boolean;
};

export type PublicCoach = { name: string; role: string; bio: string | null; image: string | null };

/**
 * Coaches shown on /academy, in display order. Read with a cookie-less client so the page stays static
 * (refreshed when an admin saves). Falls back to src/content/site.ts until migration 0020 is run.
 */
export async function getPublicCoaches(): Promise<PublicCoach[]> {
  const fallback = fallbackCoaches.map((c) => ({ name: c.name, role: "Academy coach", bio: null, image: c.image }));
  if (!isSupabaseConfigured) return fallback;
  try {
    const supabase = createClient(supabaseUrl, supabaseKey, { auth: { persistSession: false, autoRefreshToken: false } });
    const { data, error } = await supabase
      .from("academy_coaches")
      .select("name, role, bio, image_url")
      .eq("active", true)
      .order("sort_order")
      .order("created_at")
      .returns<{ name: string; role: string; bio: string | null; image_url: string | null }[]>();
    if (error) return fallback;
    return (data ?? []).map((c) => ({ name: c.name, role: c.role || "Academy coach", bio: c.bio, image: c.image_url }));
  } catch {
    return fallback;
  }
}
