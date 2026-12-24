export type TermStatus = "draft" | "open" | "closed" | "archived";

export type BookingTerm = {
  id: string;
  name: string;
  starts_on: string;
  ends_on: string;
  status: TermStatus;
  is_active: boolean;
  early_bird_cents: number;
  early_bird_deadline: string | null;
  sibling2_cents: number;
  sibling3_cents: number;
  /** Hours of notice to cancel a class or change a make-up (default 24). */
  cancel_notice_hours?: number;
};

export type Plan = {
  id: string;
  term_id: string;
  /** First program key (see src/lib/booking/programs.ts): "kids", "advanced" or a bookable program. */
  program: string;
  /** Every program the plan is for (migration 0022). Use planPrograms() to read it. */
  programs?: string[] | null;
  name: string;
  description: string | null;
  price_cents: number;
  /** Set when the plan is priced per class: price_cents = price_per_class_cents × lessons (migration 0015). */
  price_per_class_cents?: number | null;
  /** Number of classes in the term. */
  lessons: number;
  /** Classes a week the parent must choose. Null = flexible, 1 to max_classes_per_week. */
  classes_per_week: number | null;
  max_classes_per_week: number | null;
  makeup_limit: number;
  sibling_discount: boolean;
  early_bird: boolean;
  is_main: boolean;
  active: boolean;
  sort_order: number;
};

export type BookingStatus = "pending_payment" | "reserved" | "confirmed" | "waitlisted" | "offered" | "cancelled" | "expired" | "completed";
export type BookingPayment = "pending" | "processing" | "receipt_uploaded" | "part_paid" | "paid" | "failed" | "refunded" | "partially_refunded";

export type Booking = {
  id: string;
  reference: string;
  parent_id: string;
  student_id: string;
  term_id: string;
  plan_id: string | null;
  status: BookingStatus;
  plan_name: string;
  lessons: number;
  base_cents: number;
  early_bird_cents: number;
  sibling_cents: number;
  total_cents: number;
  sibling_position: number;
  payment_method: "card" | "bank" | "playon" | "playon-bank";
  payment_status: BookingPayment;
  voucher: string | null;
  files: string[];
  square_order_id: string | null;
  square_payment_id: string | null;
  paid_cents: number;
  paid_at: string | null;
  admin_notes: string | null;
  created_at: string;
};

export type ClassPlace = { class_id: string; capacity: number; enrolled: number; waitlisted: number };

export const BOOKING_STATUS_LABELS: Record<BookingStatus, string> = {
  pending_payment: "Awaiting payment",
  reserved: "Reserved",
  confirmed: "Confirmed",
  waitlisted: "Waiting list",
  offered: "Place offered",
  cancelled: "Cancelled",
  expired: "Expired",
  completed: "Completed",
};

export const BOOKING_PAYMENT_LABELS: Record<BookingPayment, string> = {
  pending: "Payment pending",
  processing: "Processing",
  receipt_uploaded: "Receipt under review",
  part_paid: "Part paid",
  paid: "Paid",
  failed: "Payment failed",
  refunded: "Refunded",
  partially_refunded: "Partially refunded",
};

export const TERM_STATUS_LABELS: Record<TermStatus, string> = { draft: "Draft", open: "Open", closed: "Closed", archived: "Archived" };

export function bookingStatusClass(s: BookingStatus) {
  return {
    pending_payment: "bg-amber-500/15 text-amber-300",
    reserved: "bg-sky-500/15 text-sky-300",
    confirmed: "bg-emerald-500/15 text-emerald-300",
    waitlisted: "bg-amber-500/15 text-amber-300",
    offered: "bg-sky-500/15 text-sky-300",
    cancelled: "bg-white/10 text-zinc-400",
    expired: "bg-white/10 text-zinc-400",
    completed: "bg-white/10 text-zinc-300",
  }[s];
}

export function paymentClass(s: BookingPayment) {
  return s === "paid" ? "bg-emerald-500/15 text-emerald-300" : s === "failed" ? "bg-brand/15 text-brand-300" : "bg-white/10 text-zinc-300";
}

/** "1 class a week", "2 classes a week", "1–7 classes a week". */
/** The programs a plan is for; before migration 0022 only plans.program. */
export const planPrograms = (p: Pick<Plan, "program" | "programs">): string[] => (p.programs?.length ? p.programs : [p.program]);

/** Whether a plan is only for the invite-only Advanced Squad. */
export const advancedOnly = (p: Pick<Plan, "program" | "programs">) => planPrograms(p).every((k) => k === "advanced");

export function classesRule(p: Pick<Plan, "classes_per_week" | "max_classes_per_week">) {
  if (p.classes_per_week != null) return `${p.classes_per_week} class${p.classes_per_week === 1 ? "" : "es"} a week`;
  return `Up to ${p.max_classes_per_week ?? 7} classes a week`;
}

/** Bookings that still hold (or wait for) a place. */
export const ACTIVE_BOOKING: BookingStatus[] = ["pending_payment", "reserved", "confirmed", "waitlisted", "offered"];

/** Display-only copy of the server's booking_quote(); the server always recalculates. */
export function quote(plan: Pick<Plan, "price_cents" | "early_bird" | "sibling_discount">, term: BookingTerm, siblingPosition: number, today: string) {
  const eb = plan.early_bird && term.early_bird_deadline && today <= term.early_bird_deadline ? Math.min(term.early_bird_cents, plan.price_cents) : 0;
  const sibRaw = plan.sibling_discount ? (siblingPosition === 2 ? term.sibling2_cents : siblingPosition >= 3 ? term.sibling3_cents : 0) : 0;
  const sib = Math.min(sibRaw, plan.price_cents - eb);
  return { base: plan.price_cents, earlyBird: eb, sibling: sib, total: plan.price_cents - eb - sib };
}

/** Today's date in Brisbane, as YYYY-MM-DD. */
export const brisbaneToday = () => new Date().toLocaleDateString("en-CA", { timeZone: "Australia/Brisbane" });

export type ClassCredit = {
  id: string;
  booking_id: string;
  student_id: string;
  term_id: string;
  class_id: string;
  missed_on: string;
  makeup_class_id: string | null;
  makeup_on: string | null;
  created_at: string;
  used_at: string | null;
  /** "late_join": a session missed because the booking was made after the term started (migration 0014). */
  kind?: "cancelled" | "late_join";
};

/** Dates (YYYY-MM-DD) between from and to, inclusive, that fall on a weekday (0 = Sunday). */
export function sessionDates(from: string, to: string, dayOfWeek: number) {
  const out: string[] = [];
  const d = new Date(`${from}T00:00:00Z`);
  const end = new Date(`${to}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + ((dayOfWeek - d.getUTCDay() + 7) % 7));
  for (; d <= end; d.setUTCDate(d.getUTCDate() + 7)) out.push(d.toISOString().slice(0, 10));
  return out;
}

/** When a session starts (Brisbane is UTC+10 all year). */
export const sessionStart = (date: string, startTime: string) => new Date(`${date}T${startTime.slice(0, 5)}:00+10:00`);

/** "Mon 3 Feb". */
export const shortDate = (date: string) =>
  new Date(`${date}T00:00:00Z`).toLocaleDateString("en-AU", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });

/** Default hours of notice to cancel a class or change a make-up (each term can set its own). */
export const CANCEL_NOTICE_HOURS = 24;

/** Parent changes shown on the admin dashboard and bookings page (audit log actions). */
export const CHANGE_LABELS: Record<string, { label: string; tone: string }> = {
  "credit.class_cancelled": { label: "Can't make it (credit)", tone: "text-amber-300" },
  "credit.late_join": { label: "Joined late (credit)", tone: "text-sky-300" },
  "credit.makeup_booked": { label: "Make-up booked", tone: "text-emerald-300" },
  "credit.makeup_cancelled": { label: "Make-up cancelled", tone: "text-zinc-300" },
  "booking.upgraded": { label: "Upgraded", tone: "text-sky-300" },
  "booking.auto_placed": { label: "Placed from waiting list", tone: "text-emerald-300" },
};

export type ChangeEntry = {
  id: number;
  action: string;
  created_at: string;
  entity_id: string;
  after: { student?: string; class?: string; start_time?: string; date?: string; plan?: string; due_cents?: number } | null;
};

/** Adds days to a YYYY-MM-DD date. */
export function addDays(date: string, days: number) {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** "9 classes × $42.50" for plans priced per class; null for fixed-price plans. */
export function perClassBreakdown(plan: Pick<Plan, "price_per_class_cents" | "lessons">) {
  if (plan.price_per_class_cents == null) return null;
  const c = plan.price_per_class_cents;
  return `${plan.lessons} ${plan.lessons === 1 ? "class" : "classes"} × $${(c / 100).toFixed(c % 100 ? 2 : 0)}`;
}

/** Weeks in a term (each weekly class runs about this many times). */
export function termWeeks(term: Pick<BookingTerm, "starts_on" | "ends_on">) {
  const days = (Date.parse(`${term.ends_on}T00:00:00Z`) - Date.parse(`${term.starts_on}T00:00:00Z`)) / 86_400_000;
  return Math.floor(days / 7) + 1;
}

/** Age in whole years on a date (YYYY-MM-DD). Null without a date of birth. */
export function ageOn(dob: string | null | undefined, on: string): number | null {
  if (!dob) return null;
  const [y, m, d] = dob.split("-").map(Number);
  const [oy, om, od] = on.split("-").map(Number);
  return oy - y - (om < m || (om === m && od < d) ? 1 : 0);
}

/** The date a booking's ages are checked on: the term start, or today once the term has started. */
/** Players this age or older are adults: shown as "Adult" and left out of the sibling order. */
export const ADULT_AGE = 18;

/**
 * Each player's place in the family: adults are marked as such; children are numbered 1st, 2nd, 3rd… among
 * the children only (matches public.sibling_position, migration 0023). The list must already be in family order.
 */
export function familyPlaces<T extends { id: string; date_of_birth?: string | null }>(list: T[], today: string) {
  let n = 0;
  return new Map(
    list.map((s) => {
      const age = ageOn(s.date_of_birth, today);
      const adult = age != null && age >= ADULT_AGE;
      return [s.id, { adult, age, position: adult ? 1 : ++n }] as const;
    }),
  );
}

/** "Adult", or "1st child", "2nd child"… */
export const placeLabel = (p: { adult: boolean; position: number } | undefined) =>
  !p ? "" : p.adult ? "Adult" : `${p.position === 1 ? "1st" : p.position === 2 ? "2nd" : p.position === 3 ? "3rd" : `${p.position}th`} child`;

export const ageCheckDate = (termStartsOn: string, today: string) => (today > termStartsOn ? today : termStartsOn);

/** Whether a player of this age can join a class with these limits. No date of birth or no limits = yes. */
export const fitsAge = (age: number | null, minAge: number | null | undefined, maxAge: number | null | undefined) =>
  age == null || ((minAge == null || age >= minAge) && (maxAge == null || age <= maxAge));
