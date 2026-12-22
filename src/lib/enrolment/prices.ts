import { createClient } from "@supabase/supabase-js";
import { defaultOneOffPrices, type OneOffPrices } from "@/content/enrolment";
import { isSupabaseConfigured, supabaseKey, supabaseUrl } from "@/lib/supabase/config";

/**
 * Trial lesson and holiday camp prices set by admins (Admin → Plans, migration 0016).
 * Read with a cookie-less client so it also works on static pages.
 * Falls back to the values in src/content/enrolment.ts until the migration is run.
 */
export async function getOneOffPrices(): Promise<OneOffPrices> {
  if (!isSupabaseConfigured) return defaultOneOffPrices;
  try {
    const supabase = createClient(supabaseUrl, supabaseKey, { auth: { persistSession: false, autoRefreshToken: false } });
    const { data, error } = await supabase
      .from("academy_settings")
      .select("trial_price_cents, camp_week_price_cents")
      .maybeSingle<{ trial_price_cents: number | null; camp_week_price_cents: number | null }>();
    if (error || !data) return defaultOneOffPrices;
    return { trialCents: data.trial_price_cents, campWeekCents: data.camp_week_price_cents };
  } catch {
    return defaultOneOffPrices;
  }
}
