import { revalidatePath } from "next/cache";
import type { SupabaseClient } from "@supabase/supabase-js";

/** A program that can have plans and classes (every program in Admin → Programs, plus Advanced Squad). */
export type BookingProgram = {
  /** Stored in plans.program and classes.program. */
  key: string;
  name: string;
  /** Parents can book it. Off until the program's first class or plan is added, or when unticked in Admin → Programs. */
  bookable: boolean;
  /** Only players with a squad invite see it (Advanced Squad). */
  inviteOnly: boolean;
  /** Has its booking key saved (migration 0017). Programs without one get it with their first class or plan. */
  assigned: boolean;
  /** Age limits set in Admin → Programs (migration 0023). */
  minAge?: number | null;
  maxAge?: number | null;
};

export const ADVANCED_PROGRAM: BookingProgram = { key: "advanced", name: "Advanced Squad", bookable: true, inviteOnly: true, assigned: true };
const JUNIOR_FALLBACK: BookingProgram = { key: "kids", name: "Junior Academy Training", bookable: true, inviteOnly: false, assigned: true };

/** The booking key a program gets: its slug ('advanced' is reserved for the Advanced Squad). */
export const keyForSlug = (slug: string) => (slug === "advanced" ? "advanced-program" : slug);

type Row = { slug: string; name: string; booking_key: string | null; bookable: boolean; min_age?: number | null; max_age?: number | null };

/**
 * Every program from Admin → Programs, in display order, with Advanced Squad after Junior Academy Training.
 * Before migration 0017 only Junior Academy Training and Advanced Squad exist.
 */
export async function getBookingPrograms(supabase: SupabaseClient): Promise<BookingProgram[]> {
  const read = (cols: string) => supabase.from("academy_programs").select(cols).order("sort_order").order("created_at").returns<Row[]>();
  let { data, error } = await read("slug, name, booking_key, bookable, sort_order, min_age, max_age");
  // Before migration 0023 there are no age columns.
  if (error && /min_age|max_age/.test(error.message)) ({ data, error } = await read("slug, name, booking_key, bookable, sort_order"));
  const list: BookingProgram[] =
    error || !data?.length
      ? [JUNIOR_FALLBACK]
      : data.map((p) => ({ key: p.booking_key ?? keyForSlug(p.slug), name: p.name, bookable: !!p.booking_key && p.bookable, inviteOnly: false, assigned: !!p.booking_key, minAge: p.min_age ?? null, maxAge: p.max_age ?? null }));
  if (!list.some((p) => p.key === "kids")) list.unshift(JUNIOR_FALLBACK);
  list.splice(list.findIndex((p) => p.key === "kids") + 1, 0, ADVANCED_PROGRAM);
  return list;
}

/**
 * Makes a program bookable the first time a class or plan is added to it: saves its booking key and
 * ticks "Bookable in the portal". Returns an error message, or null when the key is fine to use.
 */
export async function ensureProgramKey(supabase: SupabaseClient, key: string): Promise<string | null> {
  const programs = await getBookingPrograms(supabase);
  const p = programs.find((x) => x.key === key);
  if (!p) return "Choose a program. Programs are added in Admin → Programs.";
  if (p.assigned) return null;
  const { data: rows } = await supabase.from("academy_programs").select("id, slug").is("booking_key", null).returns<{ id: string; slug: string }[]>();
  const row = rows?.find((r) => keyForSlug(r.slug) === key);
  if (!row) return null;
  const { error } = await supabase.from("academy_programs").update({ booking_key: key, bookable: true }).eq("id", row.id);
  // Its card on the Academy page now opens the booking page.
  if (!error) revalidatePath("/academy");
  return error ? (/booking_key|bookable/.test(error.message) ? "Run supabase/migrations/0017_bookable_programs.sql in Supabase first." : error.message) : null;
}

/** The program's name, or the raw key for one that was deleted. */
export const programName = (programs: BookingProgram[], key: string) => programs.find((p) => p.key === key)?.name ?? key;
