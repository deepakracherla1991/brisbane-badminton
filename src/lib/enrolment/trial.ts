import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { splitSession, formatDate, trialDates, type TrialClass, type TrialTerm } from "@/content/enrolment";
import { dayName, formatTime } from "@/lib/portal/format";
import { sessionLabel } from "./validate";
import type { AcademyClass } from "@/lib/portal/types";
import type { ClassPlace } from "@/lib/booking/types";

const hours = (c: Pick<AcademyClass, "start_time" | "end_time">) => `${formatTime(c.start_time)} – ${formatTime(c.end_time)}`;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Trial lessons can only be booked into a published class of the open term (Admin → Terms & classes),
 * on one of that class's dates inside the term. Invite-only squad classes aren't offered.
 */
export async function getTrialOptions(db: SupabaseClient): Promise<{ term: TrialTerm | null; classes: TrialClass[] }> {
  const { data: term } = await db.from("terms").select("id, name, starts_on, ends_on").eq("status", "open").maybeSingle<{ id: string; name: string; starts_on: string; ends_on: string }>();
  if (!term) return { term: null, classes: [] };
  const [{ data: classes }, { data: places }] = await Promise.all([
    db.from("classes").select("*").eq("term_id", term.id).eq("is_published", true).order("day_of_week").order("start_time").returns<AcademyClass[]>(),
    db.rpc("class_places", { p_term_id: term.id }),
  ]);
  const placeBy = new Map(((places as ClassPlace[] | null) ?? []).map((p) => [p.class_id, p]));
  return {
    term: { name: term.name, start: term.starts_on, end: term.ends_on },
    classes: (classes ?? [])
      .filter((c) => !c.invite_only && c.program !== "advanced")
      .map((c) => {
        const p = placeBy.get(c.id);
        return { id: c.id, day: dayName(c.day_of_week), time: hours(c), name: c.name, full: !!p && p.enrolled >= p.capacity };
      }),
  };
}

/** Checks a trial choice against the real classes. Returns an error message, or null when it's fine. */
export function checkTrialChoice(options: { term: TrialTerm | null; classes: TrialClass[] }, classId: string, date: string): string | null {
  const c = options.classes.find((x) => x.id === classId);
  if (!options.term || !c) return "That class isn't available for trials. Please choose another class.";
  if (c.full) return "That class is full. Please choose another class.";
  if (!trialDates(options.term, c.day, undefined, 60).includes(date)) return `Choose a ${c.day} during ${options.term.name}.`;
  return null;
}

export const trialLabel = (c: Pick<TrialClass, "time" | "name">, date: string) => `${formatDate(date)}, ${c.time} | ${c.name}`;

/** Labels stored sessions, looking up the real class for trial lessons ("<class id>@<date>"). */
export async function sessionLabeler(db: SupabaseClient, values: string[]): Promise<(value: string) => string> {
  const ids = [...new Set(values.map((v) => splitSession(v).id).filter((id) => UUID.test(id)))];
  const { data } = ids.length ? await db.from("classes").select("id, name, day_of_week, start_time, end_time").in("id", ids).returns<AcademyClass[]>() : { data: [] };
  const byId = new Map((data ?? []).map((c) => [c.id, c]));
  return (value) => {
    const { id, date } = splitSession(value);
    const c = byId.get(id);
    if (date && c) return trialLabel({ name: c.name, time: hours(c) }, date);
    if (date && UUID.test(id)) return `${formatDate(date)} (class no longer listed)`;
    return sessionLabel(value);
  };
}
