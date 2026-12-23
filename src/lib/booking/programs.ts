import type { SupabaseClient } from "@supabase/supabase-js";

/** A program that has its own plans and classes (Admin → Programs, "Bookable in the portal"). */
export type BookingProgram = {
  /** Stored in plans.program and classes.program. */
  key: string;
  name: string;
  /** Parents can book it now. Unticked programs keep their plans and classes for admins. */
  bookable: boolean;
  /** Only players with a squad invite see it (Advanced Squad). */
  inviteOnly: boolean;
};

export const ADVANCED_PROGRAM: BookingProgram = { key: "advanced", name: "Advanced Squad", bookable: true, inviteOnly: true };
const JUNIOR_FALLBACK: BookingProgram = { key: "kids", name: "Junior Academy Training", bookable: true, inviteOnly: false };

/**
 * Programs with plans and classes, in display order. Advanced Squad follows Junior Academy Training.
 * Before migration 0017 only Junior Academy Training and Advanced Squad exist.
 */
export async function getBookingPrograms(supabase: SupabaseClient): Promise<BookingProgram[]> {
  const { data, error } = await supabase
    .from("academy_programs")
    .select("name, booking_key, bookable, sort_order")
    .not("booking_key", "is", null)
    .order("sort_order")
    .returns<{ name: string; booking_key: string; bookable: boolean }[]>();
  const list: BookingProgram[] = error || !data?.length ? [JUNIOR_FALLBACK] : data.map((p) => ({ key: p.booking_key, name: p.name, bookable: p.bookable, inviteOnly: false }));
  if (!list.some((p) => p.key === "kids")) list.unshift(JUNIOR_FALLBACK);
  list.splice(list.findIndex((p) => p.key === "kids") + 1, 0, ADVANCED_PROGRAM);
  return list;
}

/** The program's name, or the raw key for one that was deleted. */
export const programName = (programs: BookingProgram[], key: string) => programs.find((p) => p.key === key)?.name ?? key;
