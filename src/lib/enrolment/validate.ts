import {
  advancedSession,
  kidsSessions,
  paymentMethods,
  playerOptions,
  plans,
  priceFor,
  uploadLimits,
  type PaymentMethodId,
  type ProgramId,
} from "@/content/enrolment";

/** One child being enrolled. Name and date of birth come from the parent's saved students. */
export type ChildInput = {
  studentId: string;
  name: string;
  dob: string;
  gender: string;
  level: string;
  experience: string;
  medical: string;
};

export type EnrolmentInput = {
  program: ProgramId | "";
  planId: string;
  sessions: string[];
  invitedByCoach: "yes" | "no" | "";
  children: ChildInput[];
  heardFrom: string;
  parent: { name: string; mobile: string; emergency: string; suburb: string };
  paymentMethod: PaymentMethodId | "";
  voucher: string;
  uploadId: string;
  files: string[];
  agree: boolean;
};

export const emptyEnrolment: EnrolmentInput = {
  program: "",
  planId: "",
  sessions: [],
  invitedByCoach: "",
  children: [],
  heardFrom: "",
  parent: { name: "", mobile: "", emergency: "", suburb: "" },
  paymentMethod: "",
  voucher: "",
  uploadId: "",
  files: [],
  agree: false,
};

export const STEPS = ["Program", "Players", "Parent / Guardian", "Payment"] as const;
export type Errors = Partial<Record<string, string>>;

export const MAX_CHILDREN = 6;

const isPhone = (v: string) => /^\+?[\d\s()-]+$/.test(v) && (v.match(/\d/g)?.length ?? 0) >= 8 && (v.match(/\d/g)?.length ?? 0) <= 15;

export function ageOn(dob: string, at = new Date()) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dob)) return null;
  const [y, m, d] = dob.split("-").map(Number);
  let age = at.getFullYear() - y;
  if (at.getMonth() + 1 < m || (at.getMonth() + 1 === m && at.getDate() < d)) age--;
  return age;
}

/** Plans offered for a program. */
export const plansFor = (program: ProgramId | "") => plans.filter((p) => program && p.programs.includes(program as ProgramId));

/** Validates one step (0–3). Returns field errors keyed by field name (children use `children.<index>.<field>`). */
export function validateStep(step: number, v: EnrolmentInput): Errors {
  const e: Errors = {};
  if (step === 0) {
    if (!v.program) e.program = "Choose a program.";
    if (v.program === "kids") {
      const plan = plans.find((p) => p.id === v.planId && p.programs.includes("kids"));
      if (!plan) e.planId = "Choose a training plan.";
      const valid = v.sessions.filter((id) => kidsSessions.some((s) => s.id === id && s.status !== "full"));
      if (valid.length !== v.sessions.length) e.sessions = "One of the selected sessions is no longer available.";
      else if (plan && valid.length < plan.minSessions)
        e.sessions = `The ${plan.name} includes ${plan.minSessions} lessons a week. Choose at least ${plan.minSessions} sessions.`;
      else if (!valid.length) e.sessions = "Choose at least one session.";
    }
    if (v.program === "trial") {
      if (v.sessions.length !== 1 || !kidsSessions.some((s) => s.id === v.sessions[0] && s.status !== "full"))
        e.sessions = "Choose one session for the trial lesson.";
    }
    if (v.program === "advanced" && !v.invitedByCoach) e.invitedByCoach = "Let us know whether a coach has invited you.";
  }
  if (step === 1) {
    if (!v.children.length) e.children = "Choose at least one child to enrol, or add a new one.";
    if (v.children.length > MAX_CHILDREN) e.children = `You can enrol up to ${MAX_CHILDREN} players at once.`;
    if (new Set(v.children.map((c) => c.studentId)).size !== v.children.length) e.children = "Each child can only be added once.";
    v.children.forEach((c, i) => {
      const k = (f: string) => `children.${i}.${f}`;
      const age = ageOn(c.dob);
      if (age == null || age < 3 || age > 100) e[k("dob")] = "Enter a valid date of birth.";
      if (c.gender && !playerOptions.gender.includes(c.gender)) e[k("gender")] = "Choose an option.";
      if (!playerOptions.level.includes(c.level)) e[k("level")] = "Choose the current playing level.";
      if (!playerOptions.experience.includes(c.experience)) e[k("experience")] = "Choose previous experience.";
      if (!c.medical.trim()) e[k("medical")] = 'Enter any medical conditions, injuries or allergies, or write "None".';
    });
    if (v.heardFrom && !playerOptions.heardFrom.includes(v.heardFrom)) e.heardFrom = "Choose an option.";
  }
  if (step === 2) {
    const g = v.parent;
    if (!g.name.trim()) e["parent.name"] = "Enter the parent or guardian's full name.";
    if (!isPhone(g.mobile)) e["parent.mobile"] = "Enter a valid mobile number.";
    if (!g.emergency.trim()) e["parent.emergency"] = "Enter an emergency contact name and number.";
    if (!g.suburb.trim()) e["parent.suburb"] = "Enter your suburb.";
  }
  if (step === 3) {
    const method = paymentMethods.find((m) => m.id === v.paymentMethod);
    if (!method) e.paymentMethod = "Choose a payment method.";
    if (method?.needsVoucher && !v.voucher.trim()) e.voucher = "Enter your PlayOn voucher number.";
    if (method?.needsReceipt !== false && !v.files.length) e.files = "Upload your payment receipt or PlayOn voucher.";
    if (method?.id === "card" && v.program === "trial") e.paymentMethod = "Card payment isn't available for trial lessons yet. Choose another method.";
    if (v.files.length > uploadLimits.maxFiles) e.files = `Upload up to ${uploadLimits.maxFiles} files.`;
    if (!v.agree) e.agree = "Please read and accept the important notes.";
  }
  return e;
}

export function validateAll(v: EnrolmentInput): Errors {
  return Object.assign({}, ...STEPS.map((_, i) => validateStep(i, v)));
}

/** Plan and sessions forced to match the program. */
export function normaliseSelection(v: Pick<EnrolmentInput, "program" | "planId" | "sessions">) {
  const planId = v.program === "advanced" ? "advanced-squad" : v.program === "trial" ? null : v.planId;
  const sessions = v.program === "advanced" ? [advancedSession.id] : v.sessions;
  return { planId, sessions };
}

/**
 * Price for each child. `existingSiblings` is how many of the family's children are already
 * enrolled this term, so the family discount continues from there (2nd child, 3rd child…).
 */
export function priceChildren(program: ProgramId | "", planId: string | null, count: number, existingSiblings: number) {
  if (!program) return null;
  const rows = Array.from({ length: count }, (_, i) => {
    const siblingOrder = Math.min(3, existingSiblings + i + 1);
    const p = priceFor(program, planId, siblingOrder);
    return p ? { siblingOrder, base: p.base, discount: p.discount, total: p.total } : null;
  });
  if (rows.some((r) => !r)) return null;
  const list = rows as { siblingOrder: number; base: number | null; discount: number; total: number | null }[];
  const total = list.some((r) => r.total == null) ? null : list.reduce((s, r) => s + (r.total ?? 0), 0);
  return { rows: list, total, discount: list.reduce((s, r) => s + r.discount, 0) };
}

/** Human-readable session labels. */
export function sessionLabel(id: string) {
  if (id === advancedSession.id) return `${advancedSession.day} ${advancedSession.time} | ${advancedSession.level}`;
  const s = kidsSessions.find((k) => k.id === id);
  return s ? `${s.day} ${s.time} | ${s.level}` : id;
}
