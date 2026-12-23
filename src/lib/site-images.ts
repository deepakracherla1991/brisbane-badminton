import { cache } from "react";
import { createClient } from "@supabase/supabase-js";
import { SITE_IMAGE_SLOTS, type SiteImageKey } from "@/content/site-images";
import { isSupabaseConfigured, supabaseKey, supabaseUrl } from "@/lib/supabase/config";

/** Photos uploaded by admins (Admin → Site images), keyed by slot. Empty until migration 0018 is run. */
export const getSiteImageOverrides = cache(async (): Promise<Record<string, string>> => {
  if (!isSupabaseConfigured) return {};
  try {
    const supabase = createClient(supabaseUrl, supabaseKey, { auth: { persistSession: false, autoRefreshToken: false } });
    const { data, error } = await supabase.from("site_images").select("key, url").returns<{ key: string; url: string }[]>();
    if (error || !data) return {};
    return Object.fromEntries(data.map((r) => [r.key, r.url]));
  } catch {
    return {};
  }
});

/** A lookup for the current photo of each slot: the uploaded one, or the original. */
export async function getSiteImages() {
  const overrides = await getSiteImageOverrides();
  return (key: SiteImageKey): string => overrides[key] ?? SITE_IMAGE_SLOTS.find((s) => s.key === key)?.src ?? "";
}
