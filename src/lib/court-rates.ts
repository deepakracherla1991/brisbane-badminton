import { createClient } from "@supabase/supabase-js";
import { site } from "@/content/site";
import { isSupabaseConfigured, supabaseKey, supabaseUrl } from "@/lib/supabase/config";

/** One court hire rate, per court per hour (Admin → Court hire, migration 0021). */
export type CourtRate = { label: string; price_cents: number; note: string };

export const MAX_COURT_RATES = 8;

/** The rates in src/content/site.ts, used until migration 0021 is run. */
export const defaultCourtRates: CourtRate[] = site.courtHire.rates.map((r) => ({
  label: r.label,
  price_cents: Math.round(Number(r.price.replace(/[^0-9.]/g, "")) * 100),
  note: r.note,
}));

/** "$15" or "$15.50". */
export const ratePrice = (cents: number) => `$${cents % 100 === 0 ? cents / 100 : (cents / 100).toFixed(2)}`;

/** The cheapest rate as "$15", for "from $15 an hour" lines. */
export const fromPrice = (rates: CourtRate[]) => ratePrice(rates.length ? Math.min(...rates.map((r) => r.price_cents)) : 1500);

export function parseCourtRates(value: unknown): CourtRate[] | null {
  if (!Array.isArray(value) || value.length === 0) return null;
  return value
    .filter((r): r is CourtRate => !!r && typeof r.label === "string" && Number.isFinite(r.price_cents))
    .map((r) => ({ label: r.label, price_cents: Math.round(r.price_cents), note: typeof r.note === "string" ? r.note : "" }));
}

/**
 * Court hire rates, read with a cookie-less client so static pages work (refreshed when an admin saves).
 * Falls back to src/content/site.ts until migration 0021 is run.
 */
export async function getCourtRates(): Promise<CourtRate[]> {
  if (!isSupabaseConfigured) return defaultCourtRates;
  try {
    const supabase = createClient(supabaseUrl, supabaseKey, { auth: { persistSession: false, autoRefreshToken: false } });
    const { data, error } = await supabase.from("academy_settings").select("court_rates").maybeSingle<{ court_rates: unknown }>();
    if (error || !data) return defaultCourtRates;
    return parseCourtRates(data.court_rates) ?? defaultCourtRates;
  } catch {
    return defaultCourtRates;
  }
}
