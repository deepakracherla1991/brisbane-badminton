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

/** TODO: set the holiday camp fee per week. While null, the form says the fee will be confirmed by the team. */
export const campPricePerWeekCents: number | null = null;

export const programStructure = [
  "Term programs follow the Queensland school terms (9–11 weeks)",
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
  family?: "term" | "double";
  /** Family discount applies (Foundation Plan and above, not Starter or other offers). */
  familyDiscount: boolean;
  badge?: string;
};

export const plans: Plan[] = [
  { id: "starter", name: "Starter Plan", priceCents: 20000, summary: "4 lessons · No makeup lessons · PlayOn voucher accepted with no extra fee", programs: ["kids"], perWeek: 1, familyDiscount: false },
  { id: "foundation", name: "Foundation Plan", priceCents: 42500, summary: "10 lessons · 1 lesson per week", programs: ["kids"], perWeek: 1, family: "term", familyDiscount: true, badge: "Most popular" },
  { id: "development", name: "Development Plan", priceCents: 75000, summary: "20 lessons · 2 lessons per week", programs: ["kids"], perWeek: 2, family: "term", familyDiscount: true },
  { id: "performance", name: "Performance Plan", priceCents: 95000, summary: "30 lessons · 3 lessons per week", programs: ["kids"], perWeek: 3, family: "term", familyDiscount: true },
  { id: "elite", name: "Elite Plan", priceCents: 110000, summary: "Up to 70 training sessions · Choose as many sessions as you like", programs: ["kids"], perWeek: null, familyDiscount: true },
  { id: "double-foundation", name: "Double Term Foundation", priceCents: 80000, summary: "20 lessons across Term 4 & Term 1 2027 · 1 lesson per week · Save $50", programs: ["kids"], perWeek: 1, family: "double", familyDiscount: false, badge: "Save $50" },
  { id: "double-development", name: "Double Term Development", priceCents: 140000, summary: "40 lessons across Term 4 & Term 1 2027 · 2 lessons per week · Save $100", programs: ["kids"], perWeek: 2, family: "double", familyDiscount: false, badge: "Save $100" },
  { id: "advanced-squad", name: "Advanced Squad", priceCents: 52500, summary: "10 lessons · Thursday 7:00pm – 9:00pm · Invite only", programs: ["advanced"], perWeek: 1, familyDiscount: true },
];

/** The plan in the same family that includes `count` sessions a week, if there is one. */
export function planForSessionCount(planId: string, count: number) {
  const current = plans.find((p) => p.id === planId);
  if (!current?.family) return null;
  return plans.find((p) => p.family === current.family && p.perWeek === count) ?? null;
}

/** Largest weekly session count available in a plan's family. */
export function maxPerWeek(planId: string) {
  const current = plans.find((p) => p.id === planId);
  if (!current) return null;
  if (current.perWeek == null) return null;
  if (!current.family) return current.perWeek;
  return Math.max(...plans.filter((p) => p.family === current.family).map((p) => p.perWeek ?? 0));
}

/** TODO: set the trial lesson fee. While null, the form says the fee will be confirmed by the team. */
export const trialPriceCents: number | null = null;

export const siblingOptions = [
  { value: 1, label: "First child (full price)", discountCents: 0 },
  { value: 2, label: "Second child ($25 off)", discountCents: 2500 },
  { value: 3, label: "Third child or more ($50 off)", discountCents: 5000 },
];

export const familyDiscountNote =
  "Family discount is available on the Foundation Plan and above. It isn't available on Starter Plans, Trial Lessons, Holiday Camps or with any other discount offer.";

export const playerOptions = {
  gender: ["Male", "Female", "Prefer not to say"],
  level: ["New Starter", "Beginner", "Intermediate", "Advanced", "Not Sure"],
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

/** Plan description for a term, e.g. "9 lessons · 1 lesson per week". */
export function planSummary(plan: Plan, term: Term) {
  const lessons = (n: number) => `${n} lesson${n === 1 ? "" : "s"}`;
  if (plan.family === "double") {
    const next = nextTerm(term);
    const weeks = term.weeks + (next?.weeks ?? 0);
    return `${lessons(weeks * (plan.perWeek ?? 1))} across ${term.name.replace(", ", " ")}${next ? ` & ${next.name.replace(", ", " ")}` : ""} · ${plan.perWeek} per week · ${plan.badge ?? ""}`.replace(/ · $/, "");
  }
  if (plan.id === "foundation" || plan.id === "development" || plan.id === "performance" || plan.id === "advanced-squad") {
    const base = `${lessons(term.weeks * (plan.perWeek ?? 1))} · ${plan.perWeek} lesson${plan.perWeek === 1 ? "" : "s"} per week`;
    return plan.id === "advanced-squad" ? `${base} · Thursday 7:00pm – 9:00pm · Invite only` : base;
  }
  return plan.summary;
}

export const importantNotes = [
  "Current academy students receive priority placement.",
  "New students may be assessed and placed into the most suitable group.",
  "Places are limited and subject to availability. Preferred sessions are subject to final confirmation by Brisbane Badminton Academy.",
  "Makeup lessons need at least 24 hours' notice by email to admin@badmintonbrisbane.com.au, must be used within the same term, and are limited to 2 per term.",
  "If paying by bank transfer or PlayOn, your payment receipt and/or PlayOn voucher details must be submitted with this form.",
  "Non-marking shoes are required for all players.",
];

export const uploadLimits = {
  maxFiles: 5,
  maxBytes: 10 * 1024 * 1024,
  accept: ["image/jpeg", "image/png", "image/webp", "image/heic", "image/heif", "application/pdf"],
};

/** Price for a selection, in cents. `null` total means the fee is confirmed later (trial lessons, camps without a set fee). */
export function priceFor(program: ProgramId, planId: string | null, siblingOrder: number, campWeeks = 0) {
  if (program === "trial") return { base: trialPriceCents, discount: 0, total: trialPriceCents };
  if (program === "camp") {
    const total = campPricePerWeekCents == null ? null : campPricePerWeekCents * Math.max(1, campWeeks);
    return { base: total, discount: 0, total };
  }
  const plan = plans.find((p) => p.id === planId && p.programs.includes(program));
  if (!plan) return null;
  const sibling = siblingOptions.find((s) => s.value === siblingOrder) ?? siblingOptions[0];
  const discount = plan.familyDiscount ? sibling.discountCents : 0;
  return { base: plan.priceCents, discount, total: plan.priceCents - discount };
}
