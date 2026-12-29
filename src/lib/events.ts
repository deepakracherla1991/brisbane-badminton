import { createClient } from "@supabase/supabase-js";
import { isSupabaseConfigured, supabaseKey, supabaseUrl } from "@/lib/supabase/config";
import { brisbaneToday } from "@/lib/booking/types";

/** An Events & Tournaments poster (Admin → Events, migration 0026). */
export type SiteEvent = {
  id: string;
  kind: "event" | "tournament";
  title: string;
  description: string | null;
  poster_url: string | null;
  starts_on: string | null;
  ends_on: string | null;
  location: string | null;
  link_url: string | null;
  link_label: string | null;
  active: boolean;
  sort_order: number;
};

/** Still to come (or happening today). Events with no date stay up until they're hidden. */
export const isUpcoming = (e: SiteEvent, today = brisbaneToday()) => !(e.ends_on ?? e.starts_on) || (e.ends_on ?? e.starts_on)! >= today;

const fmt = (d: string, opts: Intl.DateTimeFormatOptions) => new Date(`${d}T00:00:00`).toLocaleDateString("en-AU", opts);

/** "Sat 14 Mar 2027" or "Sat 14 – Sun 15 Mar 2027". */
export function eventDates(e: Pick<SiteEvent, "starts_on" | "ends_on">) {
  const full: Intl.DateTimeFormatOptions = { weekday: "short", day: "numeric", month: "short", year: "numeric" };
  if (!e.starts_on) return e.ends_on ? `Until ${fmt(e.ends_on, full)}` : null;
  if (!e.ends_on || e.ends_on === e.starts_on) return fmt(e.starts_on, full);
  const sameMonth = e.starts_on.slice(0, 7) === e.ends_on.slice(0, 7);
  return `${fmt(e.starts_on, sameMonth ? { weekday: "short", day: "numeric" } : { weekday: "short", day: "numeric", month: "short" })} – ${fmt(e.ends_on, full)}`;
}

/** Upcoming events, soonest first. Empty until migration 0026 is run. */
export async function getUpcomingEvents(): Promise<SiteEvent[]> {
  if (!isSupabaseConfigured) return [];
  try {
    const db = createClient(supabaseUrl, supabaseKey, { auth: { persistSession: false, autoRefreshToken: false } });
    const { data, error } = await db.from("site_events").select("*").eq("active", true).returns<SiteEvent[]>();
    if (error) return [];
    const today = brisbaneToday();
    return (data ?? [])
      .filter((e) => isUpcoming(e, today))
      .sort((a, b) => (a.starts_on ?? "9999").localeCompare(b.starts_on ?? "9999") || a.sort_order - b.sort_order || a.title.localeCompare(b.title));
  } catch {
    return [];
  }
}
