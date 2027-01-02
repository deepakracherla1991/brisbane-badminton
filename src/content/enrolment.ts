/**
 * Academy enrolment form settings: term, sessions, plans, discounts and payment details.
 * Update this file each term. Prices are in cents (e.g. 42500 = $425).
 */

export type ProgramId = "kids" | "advanced" | "trial" | "camp";
export type SessionStatus = "open" | "limited" | "full";
export type PaymentMethodId = "card" | "bank" | "playon" | "playon-bank";

export type Term = {
  id: string;
  name: string;
  /** Used in bank transfer references, e.g. "Mia Chen T1". */
  shortName: string;
  /** Used in enrolment references, e.g. BB-27T1-K7Q2M (2–6 letters/numbers). */
  refCode: string;
  dates: string;
  weeks: number;
  /** Parents can enrol in this term while true. */
  open: boolean;
  /** School holiday camp weeks after this term. */
  camps: { id: string; label: string }[];
};

/** Terms and holiday camps. Set `open: true` on a term to take enrolments for it. */
export const terms: Term[] = [
  { id: "2026-t4", name: "Term 4, 2026", shortName: "T4", refCode: "T4", dates: "Monday 5 October – Sunday 13 December 2026", weeks: 10, open: false, camps: [] },
  {
    id: "2027-t1",
    name: "Term 1, 2027",
    shortName: "T1 2027",
    refCode: "27T1",
    dates: "Wednesday 27 January – Thursday 25 March 2027",
    weeks: 9,
    open: true,
    camps: [
      { id: "2027-t1-camp-1", label: "Week 1: Monday 29 March – Friday 2 April 2027" },
      { id: "2027-t1-camp-2", label: "Week 2: Monday 5 April – Friday 9 April 2027" },
    ],
  },
  {
    id: "2027-t2",
    name: "Term 2, 2027",
    shortName: "T2 2027",
    refCode: "27T2",
    dates: "Monday 12 April – Friday 25 June 2027",
    weeks: 11,
    open: false,
    camps: [
      { id: "2027-t2-camp-1", label: "Week 1: Monday 28 June – Friday 2 July 2027" },
      { id: "2027-t2-camp-2", label: "Week 2: Monday 5 July – Friday 9 July 2027" },
    ],
  },
  {
    id: "2027-t3",
    name: "Term 3, 2027",
    shortName: "T3 2027",
    refCode: "27T3",
    dates: "Monday 12 July – Friday 17 September 2027",
    weeks: 10,
    open: false,
    camps: [
      { id: "2027-t3-camp-1", label: "Week 1: Monday 20 September – Friday 24 September 2027" },
      { id: "2027-t3-camp-2", label: "Week 2: Monday 27 September – Friday 1 October 2027" },
    ],
  },
  {
    id: "2027-t4",
    name: "Term 4, 2027",
    shortName: "T4 2027",
    refCode: "27T4",
    dates: "Tuesday 5 October – Friday 10 December 2027",
    weeks: 10,
    open: false,
    camps: [
      { id: "2027-t4-camp-1", label: "Week 1: Monday 13 December – Friday 17 December 2027" },
      { id: "2027-t4-camp-2", label: "Week 2: Monday 3 January – Friday 7 January 2028" },
      { id: "2027-t4-camp-3", label: "Week 3: Monday 10 January – Friday 14 January 2028" },
      { id: "2027-t4-camp-4", label: "Week 4: Monday 17 January – Friday 21 January 2028" },
    ],
  },
];

export const openTerms = terms.filter((t) => t.open);
export const termById = (id: string) => terms.find((t) => t.id === id);
/** The term that's open for enrolment (the first open one), used as the default. */
export const enrolmentTerm: Term = openTerms[0] ?? terms[terms.length - 1];
/** The term after `term`, for double-term plans. */
export const nextTerm = (term: Term) => terms[terms.findIndex((t) => t.id === term.id) + 1];

/** Fallback holiday camp fee per week, used until migration 0016 is run. Admins set the real one in the portal (Admin → Plans). */
export const campPricePerWeekCents: number | null = null;

export const programStructure = [
  "Term programs follow the Queensland school terms",
  "Each lesson is 2 hours",
  "Foundation Plan: 1 lesson per week for the whole term",
  "About 4–6 students per coach where possible",
  "Suitable for kids, teens and adults. Beginners welcome",
];

export const programs: { id: ProgramId; name: string; description: string }[] = [
  { id: "kids", name: "Kids Group Training", description: "Weekday and weekend group sessions for all levels." },
  { id: "advanced", name: "Advanced Squad (Invite Only)", description: "Thursday 7:00pm – 9:00pm, for invited advanced junior players." },
  { id: "trial", name: "Trial Lesson", description: "Try a single group session before committing to a term." },
  { id: "camp", name: "School Holiday Camp", description: "Coaching, games and plenty of court time in the school holidays. Choose the week(s) you'd like." },
];

export const kidsSessions: { id: string; day: string; time: string; level: string; status: SessionStatus }[] = [
  { id: "mon-pm", day: "Monday", time: "5:00pm – 7:00pm", level: "Multi-Level Training (All Levels)", status: "limited" },
  { id: "tue-pm", day: "Tuesday", time: "5:00pm – 7:00pm", level: "New Starter & Beginner", status: "full" },
  { id: "wed-pm", day: "Wednesday", time: "5:00pm – 7:00pm", level: "Intermediate to Advanced", status: "limited" },
  { id: "thu-pm", day: "Thursday", time: "5:00pm – 7:00pm", level: "Beginner to Intermediate", status: "limited" },
  { id: "fri-pm", day: "Friday", time: "5:00pm – 7:00pm", level: "Beginner to Intermediate", status: "open" },
  { id: "sat-am", day: "Saturday", time: "10:00am – 12:00pm", level: "Multi-Level Training (All Levels)", status: "limited" },
  { id: "sat-pm", day: "Saturday", time: "2:00pm – 4:00pm", level: "New Starter & Beginner", status: "open" },
  { id: "sun-am", day: "Sunday", time: "10:00am – 12:00pm", level: "Multi-Level Training (All Levels)", status: "limited" },
];

export const advancedSession = { id: "thu-squad", day: "Thursday", time: "7:00pm – 9:00pm", level: "Advanced Squad" };

export type Plan = {
  id: string;
  name: string;
  priceCents: number;
  summary: string;
  programs: ProgramId[];
  /**
   * Sessions a week included in the plan. The parent must tick exactly this many sessions.
   * `null` = flexible (Elite: tick as many as you like).
   */
  perWeek: number | null;
  /**
   * Plans in the same family switch automatically when the parent ticks more or fewer sessions
   * (e.g. 1 a week = Foundation, 2 = Development, 3 = Performance).
   */
  family?: "term";
  /** Family discount applies (Foundation Plan and above, not Starter or other offers). */
  familyDiscount: boolean;
  badge?: string;
};

export const plans: Plan[] = [
  { id: "starter", name: "Starter Plan", priceCents: 20000, summary: "4 lessons · No makeup lessons · PlayOn voucher accepted with no extra fee", programs: ["kids"], perWeek: 1, familyDiscount: false },
  { id: "foundation", name: "Foundation Plan", priceCents: 42500, summary: "10 lessons · 1 lesson per week", programs: ["kids"], perWeek: 1, family: "term", familyDiscount: true, badge: "Most popular" },
  { id: "development", name: "Development Plan", priceCents: 75000, summary: "20 lessons · 2 lessons per week", programs: ["kids"], perWeek: 2, family: "term", familyDiscount: true },
  { id: "performance", name: "Performance Plan", priceCents: 95000, summary: "30 lessons · 3 lessons per week", programs: ["kids"], perWeek: 3, family: "term", familyDiscount: true },
  { id: "elite", name: "Elite Plan", priceCents: 110000, summary: "Up to 70 training sessions · 4 or more sessions per week", programs: ["kids"], perWeek: null, family: "term", familyDiscount: true },
  { id: "advanced-squad", name: "Advanced Squad", priceCents: 52500, summary: "10 lessons · Thursday 7:00pm – 9:00pm · Invite only", programs: ["advanced"], perWeek: 1, familyDiscount: true },
];

/**
 * The plan in the same family for `count` sessions a week:
 * 1 = Foundation, 2 = Development, 3 = Performance, 4 or more = Elite.
 */
export function planForSessionCount(planId: string, count: number) {
  const current = plans.find((p) => p.id === planId);
  if (!current?.family || count < 1) return null;
  const family = plans.filter((p) => p.family === current.family);
  const exact = family.find((p) => p.perWeek === count);
  if (exact) return exact;
  const maxFixed = Math.max(...family.map((p) => p.perWeek ?? 0));
  return count > maxFixed ? (family.find((p) => p.perWeek == null) ?? null) : null;
}

/** Largest weekly session count available in a plan's family. */
export function maxPerWeek(planId: string) {
  const current = plans.find((p) => p.id === planId);
  if (!current) return null;
  if (current.perWeek == null) return null;
  if (!current.family) return current.perWeek;
  return Math.max(...plans.filter((p) => p.family === current.family).map((p) => p.perWeek ?? 0));
}

/** Fallback trial lesson fee, used until migration 0016 is run. Admins set the real one in the portal (Admin → Plans). */
export const trialPriceCents: number | null = null;

/** Trial lesson and holiday camp prices. Null = to be confirmed by the team (shown as TBC). */
export type OneOffPrices = { trialCents: number | null; campWeekCents: number | null };
export const defaultOneOffPrices: OneOffPrices = { trialCents: trialPriceCents, campWeekCents: campPricePerWeekCents };

export const siblingOptions = [
  { value: 1, label: "First child (full price)", discountCents: 0 },
  { value: 2, label: "Second child ($25 off)", discountCents: 2500 },
  { value: 3, label: "Third child or more ($50 off)", discountCents: 5000 },
];

export const familyDiscountNote =
  "Family discount is available on the Foundation Plan and above. It isn't available on Starter Plans, Trial Lessons, Holiday Camps or with any other discount offer.";

export const playerOptions = {
  gender: ["Male", "Female", "Prefer not to say"],
  level: ["New Starter", "Beginner", "Intermediate", "Advanced"],
  experience: ["None", "School / Social Play", "Less than 1 year training", "1–3 years training", "3+ years training", "Competition Player"],
  heardFrom: ["Existing Academy Student", "Friend / Family", "PlayOn Voucher", "Google Search", "Facebook", "Instagram", "School", "Website", "Other"],
};

/** `card` is only offered when Square is set up (see README). */
export const paymentMethods: { id: PaymentMethodId; label: string; needsVoucher: boolean; needsReceipt: boolean }[] = [
  { id: "card", label: "Pay by card now (Visa, Mastercard, Apple Pay, Google Pay)", needsVoucher: false, needsReceipt: false },
  { id: "bank", label: "Bank Transfer", needsVoucher: false, needsReceipt: true },
  { id: "playon", label: "PlayOn Voucher", needsVoucher: true, needsReceipt: true },
  { id: "playon-bank", label: "PlayOn Voucher + Balance by Bank Transfer", needsVoucher: true, needsReceipt: true },
];

export const bankDetails = {
  accountName: "Brisbane Badminton Academy",
  bsb: "067873",
  accountNumber: "23183894",
};

/** Bank transfer reference: student name + term. */
export const paymentReference = (playerName: string, term: Term = enrolmentTerm) => `${playerName.trim() || "Student Name"} ${term.shortName}`;

/** Plan description, e.g. "10 lessons · 1 lesson per week". Lesson counts are fixed per plan. */
export function planSummary(plan: Plan, _term?: Term) {
  void _term;
  return plan.summary;
}

export const importantNotes = [
  "Current academy students receive priority placement.",
  "New students may be assessed and placed into the most suitable group.",
  "Places are limited and subject to availability. Preferred sessions are subject to final confirmation by Brisbane Badminton Academy.",
  "Classes once enrolled can't be cancelled or refunded. You can upgrade to a next level in the portal and pay the difference.",
  "Can't make a class? Cancel it in the portal before the notice cut-off shown (24 hours prior) and within your class limit (maximum 2 per term) for a class credit, then book a make-up in another class with a free place in the same term. Unused credits don't carry over to the next term. The Starter Plan has no make-ups.",
  "If paying by bank transfer or PlayOn, your payment receipt and/or PlayOn voucher details must be submitted with this form.",
  "Non-marking shoes are required for all players.",
];

export const uploadLimits = {
  maxFiles: 5,
  maxBytes: 10 * 1024 * 1024,
  accept: ["image/jpeg", "image/png", "image/webp", "image/heic", "image/heif", "application/pdf"],
};

/** Price for a selection, in cents. `null` total means the fee is confirmed later (trial lessons, camps without a set fee). */
export function priceFor(program: ProgramId, planId: string | null, siblingOrder: number, campWeeks = 0, prices: OneOffPrices = defaultOneOffPrices) {
  if (program === "trial") return { base: prices.trialCents, discount: 0, total: prices.trialCents };
  if (program === "camp") {
    const total = prices.campWeekCents == null ? null : prices.campWeekCents * Math.max(1, campWeeks);
    return { base: total, discount: 0, total };
  }
  const plan = plans.find((p) => p.id === planId && p.programs.includes(program));
  if (!plan) return null;
  const sibling = siblingOptions.find((s) => s.value === siblingOrder) ?? siblingOptions[0];
  const discount = plan.familyDiscount ? sibling.discountCents : 0;
  return { base: plan.priceCents, discount, total: plan.priceCents - discount };
}

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

/** First and last day of a term as YYYY-MM-DD, read from its `dates` text (e.g. "Wednesday 27 January – Thursday 25 March 2027"). */
export function termRange(term: Pick<Term, "dates">): { start: string; end: string } | null {
  const m = term.dates.match(/(\d{1,2}) ([A-Za-z]+)(?: (\d{4}))?\s*[–-]\s*[A-Za-z]+ (\d{1,2}) ([A-Za-z]+) (\d{4})/);
  if (!m) return null;
  const [, d1, m1, y1, d2, m2, y2] = m;
  const mon1 = MONTHS.indexOf(m1) + 1;
  const mon2 = MONTHS.indexOf(m2) + 1;
  if (!mon1 || !mon2) return null;
  const iso = (y: string | number, mo: number, d: string) => `${y}-${String(mo).padStart(2, "0")}-${d.padStart(2, "0")}`;
  const startYear = y1 ?? (mon1 > mon2 ? Number(y2) - 1 : y2);
  return { start: iso(startYear, mon1, d1), end: iso(y2, mon2, d2) };
}

/** Today's date in Brisbane as YYYY-MM-DD. */
export function brisbaneToday(now = new Date()) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Australia/Brisbane" }).format(now);
}

/** Dates (YYYY-MM-DD) a trial lesson can be booked on: that weekday, from tomorrow, between the term's first and last day. */
export function trialDates(range: { start: string; end: string } | null, day: string, today = brisbaneToday(), count = 8): string[] {
  const weekday = WEEKDAYS.indexOf(day);
  if (!range || weekday < 0) return [];
  const d = new Date(`${today >= range.start ? today : range.start}T00:00:00Z`);
  if (today >= range.start) d.setUTCDate(d.getUTCDate() + 1);
  const out: string[] = [];
  while (out.length < count) {
    while (d.getUTCDay() !== weekday) d.setUTCDate(d.getUTCDate() + 1);
    const iso = d.toISOString().slice(0, 10);
    if (iso > range.end) break;
    out.push(iso);
    d.setUTCDate(d.getUTCDate() + 7);
  }
  return out;
}

/** A real term class a trial lesson can be booked into (from Admin → Terms & classes). */
export type TrialClass = { id: string; day: string; time: string; name: string; full: boolean };
/** The open term's first and last day, for trial dates. */
export type TrialTerm = { name: string; start: string; end: string };

/** "Monday 1 February 2027", or "Mon 1 Feb" when short. */
export function formatDate(iso: string, short = false) {
  const d = new Date(`${iso}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return iso;
  const day = WEEKDAYS[d.getUTCDay()];
  const month = MONTHS[d.getUTCMonth()];
  return short ? `${day.slice(0, 3)} ${d.getUTCDate()} ${month.slice(0, 3)}` : `${day} ${d.getUTCDate()} ${month} ${d.getUTCFullYear()}`;
}

/** A trial lesson is stored as "<session id>@<YYYY-MM-DD>". */
export function splitSession(value: string): { id: string; date: string | null } {
  const [id, date] = value.split("@");
  return { id, date: date && /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : null };
}
