"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CheckCircle2, ChevronLeft, ChevronRight, FileText, Loader2, Lock, Plus, Upload, UserRound, X } from "lucide-react";
import {
  advancedSession,
  bankDetails,
  defaultOneOffPrices,
  enrolmentTerm,
  familyDiscountNote,
  importantNotes,
  kidsSessions,
  openTerms,
  paymentMethods,
  paymentReference,
  planForSessionCount,
  planSummary,
  playerOptions,
  plans,
  programs,
  termById,
  formatDate,
  trialDates,
  type TrialClass,
  type TrialTerm,
  uploadLimits,
  type OneOffPrices,
  type ProgramId,
} from "@/content/enrolment";
import {
  MAX_CHILDREN,
  STEPS,
  ageOn,
  emptyEnrolment,
  normaliseSelection,
  plansFor,
  priceChildren,
  sessionLabel,
  validateStep,
  type ChildInput,
  type EnrolmentInput,
  type Errors,
} from "@/lib/enrolment/validate";
import { createClient } from "@/lib/supabase/client";
import { addChild, submitEnrolment, type SubmitResult } from "@/app/academy/enrol/actions";
import type { Student } from "@/lib/portal/types";
import { DateInput } from "@/components/portal/DateInput";
import { BankDetails } from "@/components/booking/BankDetails";

const DRAFT_KEY = "bb-enrol-draft-v3";
const money = (cents: number) => `$${(cents / 100).toLocaleString("en-AU", { minimumFractionDigits: cents % 100 ? 2 : 0 })}`;

const input =
  "mt-1.5 w-full rounded-lg border bg-ink px-3.5 py-2.5 text-white placeholder:text-zinc-500 focus:border-brand-300 focus:outline-none";
const border = (err?: string) => (err ? "border-brand" : "border-line");

type UploadItem = { key: string; name: string; size: number; path?: string; status: "uploading" | "done" | "error"; error?: string };

export type MemberDetails = { name: string; email: string; phone: string; emergency: string; suburb: string };

function Field({ label, hint, error, required, children }: { label: string; hint?: string; error?: string; required?: boolean; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="text-sm font-medium text-zinc-200">
        {label}
        {required && <span className="text-brand-300"> *</span>}
      </span>
      {hint && <span className="mt-0.5 block text-xs text-zinc-500">{hint}</span>}
      {children}
      {error && <span className="mt-1.5 block text-sm text-red-300">{error}</span>}
    </label>
  );
}

function Select({ value, onChange, options, placeholder, error }: { value: string; onChange: (v: string) => void; options: { value: string; label: string }[]; placeholder: string; error?: string }) {
  return (
    <select value={value} onChange={(e) => onChange(e.target.value)} className={`${input} ${border(error)}`} aria-invalid={!!error}>
      <option value="" disabled>
        {placeholder}
      </option>
      {options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </select>
  );
}

const opts = (list: string[]) => list.map((o) => ({ value: o, label: o }));

const childFromStudent = (s: Student): ChildInput => ({
  studentId: s.id,
  name: s.full_name,
  dob: s.date_of_birth ?? "",
  gender: s.gender ?? "",
  level: s.level ?? "",
  experience: s.experience ?? "",
  medical: s.medical ?? "",
});

export function EnrolmentForm({
  member,
  students: initialStudents,
  enrolledByTerm,
  cardEnabled = false,
  allowedPrograms,
  prices = defaultOneOffPrices,
  trialClasses = [],
  trialTerm = null,
}: {
  member: MemberDetails;
  students: Student[];
  /** Student ids already enrolled, keyed by term name. */
  enrolledByTerm: Record<string, string[]>;
  cardEnabled?: boolean;
  /** Limit the programs offered (term classes are booked in the member portal). */
  allowedPrograms?: ProgramId[];
  /** Trial lesson and holiday camp prices set by admins. */
  prices?: OneOffPrices;
  /** Real classes of the open term that trial lessons can be booked into. */
  trialClasses?: TrialClass[];
  trialTerm?: TrialTerm | null;
}) {
  const router = useRouter();
  const [students, setStudents] = useState<Student[]>(initialStudents);
  const [v, setV] = useState<EnrolmentInput>(() => ({
    ...emptyEnrolment,
    termId: openTerms[0]?.id ?? "",
    program: allowedPrograms?.length === 1 ? allowedPrograms[0] : "",
    parent: { name: member.name, mobile: member.phone, emergency: member.emergency, suburb: member.suburb },
  }));
  const [step, setStep] = useState(0);
  const [errors, setErrors] = useState<Errors>({});
  const [uploads, setUploads] = useState<UploadItem[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [redirecting, setRedirecting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [result, setResult] = useState<Extract<SubmitResult, { ok: true }> | null>(null);
  const [website, setWebsite] = useState("");
  const [planNotice, setPlanNotice] = useState<string | null>(null);
  const [day, setDay] = useState("");
  const [adding, setAdding] = useState(students.length === 0);
  const [newChild, setNewChild] = useState({ name: "", dob: "", gender: "" });
  const [addError, setAddError] = useState<string | null>(null);
  const [addBusy, setAddBusy] = useState(false);
  const topRef = useRef<HTMLDivElement>(null);
  const loaded = useRef(false);

  useEffect(() => setStudents(initialStudents), [initialStudents]);

  // Restore a saved draft (program choice, children, details) and start a fresh upload folder.
  useEffect(() => {
    let draft: Partial<EnrolmentInput> = {};
    try {
      draft = JSON.parse(localStorage.getItem(DRAFT_KEY) ?? "{}");
    } catch {}
    setV((cur) => ({
      ...cur,
      ...draft,
      // A saved draft may point at a term that has since closed.
      termId: openTerms.some((t) => t.id === draft.termId) ? draft.termId! : cur.termId,
      children: (draft.children ?? []).filter((c) => initialStudents.some((s) => s.id === c.studentId)),
      parent: { ...cur.parent, ...Object.fromEntries(Object.entries(draft.parent ?? {}).filter(([, val]) => val)) },
      uploadId: crypto.randomUUID(),
      files: [],
      agree: false,
    }));
    loaded.current = true;
  }, [initialStudents]);

  useEffect(() => {
    if (!loaded.current || result) return;
    try {
      const { files, uploadId, agree, ...draft } = v;
      void files;
      void uploadId;
      void agree;
      localStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
    } catch {}
  }, [v, result]);

  const set = <K extends keyof EnrolmentInput>(key: K, value: EnrolmentInput[K]) => {
    setV((cur) => ({ ...cur, [key]: value }));
    setErrors((e) => ({ ...e, [key]: undefined }));
  };
  const setParent = (key: keyof EnrolmentInput["parent"], value: string) => {
    setV((cur) => ({ ...cur, parent: { ...cur.parent, [key]: value } }));
    setErrors((e) => ({ ...e, [`parent.${key}`]: undefined }));
  };
  const setChild = (index: number, key: keyof ChildInput, value: string) => {
    setV((cur) => ({ ...cur, children: cur.children.map((c, i) => (i === index ? { ...c, [key]: value } : c)) }));
    setErrors((e) => ({ ...e, [`children.${index}.${key}`]: undefined }));
  };
  /** Ticking sessions moves to the plan with that many sessions a week (Foundation → Development → Performance). */
  const toggleSession = (id: string, checked: boolean) => {
    if (v.program === "trial") {
      if (v.sessions[0] !== id) set("trialDate", "");
      return set("sessions", [id]);
    }
    if (v.program === "camp") return set("sessions", checked ? v.sessions.filter((x) => x !== id) : [...v.sessions, id]);
    const sessions = checked ? v.sessions.filter((x) => x !== id) : [...v.sessions, id];
    set("sessions", sessions);
    const match = sessions.length ? planForSessionCount(v.planId || "foundation", sessions.length) : null;
    if (match && match.id !== v.planId) {
      set("planId", match.id);
      setPlanNotice(`Changed to the ${match.name} (${sessions.length} session${sessions.length === 1 ? "" : "s"} a week, ${money(match.priceCents)}).`);
    } else if (!match) setPlanNotice(null);
  };
  const toggleChild = (s: Student) => {
    setV((cur) =>
      cur.children.some((c) => c.studentId === s.id)
        ? { ...cur, children: cur.children.filter((c) => c.studentId !== s.id) }
        : { ...cur, children: [...cur.children, childFromStudent(s)] },
    );
    setErrors((e) => ({ ...e, children: undefined }));
  };

  const { planId, sessions } = useMemo(() => normaliseSelection(v), [v]);
  const term = termById(v.termId) ?? enrolmentTerm;
  const enrolledThisTerm = enrolledByTerm[term.name] ?? [];
  // Family discounts don't apply to holiday camps. Before any child is ticked, show the full price.
  const existingSiblings =
    v.program === "camp" || !v.children.length ? 0 : enrolledThisTerm.filter((id) => !v.children.some((c) => c.studentId === id)).length;
  const campWeeks = v.program === "camp" ? sessions.length : 0;
  const pricing = useMemo(
    () => priceChildren(v.program, planId, Math.max(1, v.children.length), existingSiblings, campWeeks, prices),
    [v.program, planId, v.children.length, existingSiblings, campWeeks, prices],
  );
  const plan = plans.find((p) => p.id === planId);
  const total = v.children.length ? pricing?.total : pricing?.rows[0]?.total;
  const cardAvailable = cardEnabled && !!total;
  const trialSession = v.program === "trial" ? trialClasses.find((c) => c.id === v.sessions[0]) : undefined;
  const trialOptions = trialSession && trialTerm ? trialDates(trialTerm, trialSession.day) : [];
  // Trial lessons list the open term's real classes; other programs use the standard weekly sessions.
  const pickList: typeof kidsSessions =
    v.program === "trial" ? trialClasses.map((c) => ({ id: c.id, day: c.day, time: c.time, level: c.name, status: c.full ? "full" : "open" })) : kidsSessions;
  const pickDays = [...new Set(pickList.map((s) => s.day))];
  const availableMethods = paymentMethods.filter((m) => m.id !== "card" || cardAvailable);
  const method = availableMethods.find((m) => m.id === v.paymentMethod);
  const isCard = method?.id === "card";
  const childNames = v.children.map((c) => c.name);
  const reference = paymentReference(childNames.length ? childNames.join(" & ") : "Student Name", term);

  const scrollTop = () => topRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });

  function next() {
    const e = validateStep(step, v);
    setErrors(e);
    if (Object.keys(e).length) return;
    setStep((s) => Math.min(s + 1, STEPS.length - 1));
    scrollTop();
  }

  async function saveNewChild() {
    setAddBusy(true);
    setAddError(null);
    const res = await addChild(newChild).catch(() => ({ ok: false as const, error: "Couldn't add the child. Please try again." }));
    setAddBusy(false);
    if (!res.ok) return setAddError(res.error);
    setStudents((list) => [...list, res.student]);
    setV((cur) => ({ ...cur, children: [...cur.children, childFromStudent(res.student)] }));
    setErrors((e) => ({ ...e, children: undefined }));
    setNewChild({ name: "", dob: "", gender: "" });
    setAdding(false);
  }

  async function onFiles(list: FileList | null) {
    if (!list) return;
    const room = uploadLimits.maxFiles - uploads.filter((u) => u.status !== "error").length;
    const files = [...list].slice(0, Math.max(0, room));
    const supabase = createClient();
    for (const file of files) {
      const key = crypto.randomUUID();
      const okType = uploadLimits.accept.includes(file.type) || /\.(heic|heif)$/i.test(file.name);
      if (!okType || file.size > uploadLimits.maxBytes) {
        setUploads((u) => [...u, { key, name: file.name, size: file.size, status: "error", error: !okType ? "Use a photo or PDF." : "Max 10 MB per file." }]);
        continue;
      }
      setUploads((u) => [...u, { key, name: file.name, size: file.size, status: "uploading" }]);
      const safe = file.name.toLowerCase().replace(/[^a-z0-9.]+/g, "-").slice(-60);
      const path = `applications/${v.uploadId}/${Date.now()}-${safe}`;
      const { error } = await supabase.storage.from("enrolment-uploads").upload(path, file, { contentType: file.type || undefined, upsert: false });
      setUploads((u) => u.map((x) => (x.key === key ? { ...x, status: error ? "error" : "done", path, error: error ? "Upload failed. Try again." : undefined } : x)));
      if (!error) {
        setV((cur) => ({ ...cur, files: [...cur.files, path] }));
        setErrors((e) => ({ ...e, files: undefined }));
      }
    }
  }

  function removeUpload(item: UploadItem) {
    setUploads((u) => u.filter((x) => x.key !== item.key));
    if (item.path) setV((cur) => ({ ...cur, files: cur.files.filter((f) => f !== item.path) }));
  }

  async function submit() {
    const e = validateStep(3, v);
    setErrors(e);
    if (Object.keys(e).length) return;
    if (uploads.some((u) => u.status === "uploading")) return setFormError("Please wait for your files to finish uploading.");
    setSubmitting(true);
    setFormError(null);
    const res = await submitEnrolment({ ...v, website }).catch(() => ({ ok: false, error: "Something went wrong. Please try again." }) as SubmitResult);
    if (res.ok && res.checkoutUrl) {
      // Card: go to Square's secure checkout. Square sends the parent back to /academy/enrol/complete.
      try {
        localStorage.removeItem(DRAFT_KEY);
      } catch {}
      setRedirecting(true);
      window.location.href = res.checkoutUrl;
      return;
    }
    setSubmitting(false);
    if (res.ok) {
      setResult(res);
      try {
        localStorage.removeItem(DRAFT_KEY);
      } catch {}
      router.refresh();
      scrollTop();
      return;
    }
    setFormError(res.error);
    if (res.errors) {
      setErrors(res.errors);
      const firstStep = STEPS.findIndex((_, i) => Object.keys(validateStep(i, v)).length > 0);
      if (firstStep >= 0 && firstStep !== 3) setStep(firstStep);
      else if (res.errors.children) setStep(1);
    }
  }

  function enrolMore() {
    setV((cur) => ({ ...emptyEnrolment, termId: cur.termId, parent: cur.parent, uploadId: crypto.randomUUID() }));
    setUploads([]);
    setResult(null);
    setStep(0);
    scrollTop();
  }

  if (!openTerms.length) {
    return (
      <div className="card p-8 text-center">
        <h2 className="text-2xl font-bold">Enrolments are closed</h2>
        <p className="mt-2 text-zinc-400">Enrolments for {enrolmentTerm.name} have closed. Please contact us about next term.</p>
      </div>
    );
  }

  if (result) {
    return (
      <div ref={topRef} className="card mx-auto max-w-2xl scroll-mt-24 p-6 text-center sm:p-10">
        <CheckCircle2 className="mx-auto h-14 w-14 text-emerald-400" aria-hidden="true" />
        <h2 className="mt-4 text-3xl font-bold">Enrolment received!</h2>
        <p className="mt-2 text-zinc-300">
          Thanks! {childNames.join(", ")} {childNames.length > 1 ? "are" : "is"} enrolled pending payment check. We&apos;ve emailed a copy to{" "}
          <span className="text-white">{member.email}</span>, and our team will confirm the session placement.
        </p>
        <div className="mx-auto mt-6 max-w-sm rounded-2xl border border-line bg-ink p-5">
          <p className="text-xs uppercase tracking-widest text-zinc-500">Your reference</p>
          <p className="mt-1 font-display text-3xl font-bold tracking-wider text-white">{result.reference}</p>
          {result.totalCents != null && <p className="mt-2 text-sm text-zinc-400">Total {money(result.totalCents)}</p>}
        </div>
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <button type="button" onClick={enrolMore} className="rounded-full bg-brand px-6 py-3 font-display text-sm font-semibold uppercase tracking-wider text-white hover:bg-brand-600">
            Enrol in another program
          </button>
          <Link href="/portal" className="rounded-full border border-white/25 px-6 py-3 font-display text-sm font-semibold uppercase tracking-wider text-white hover:bg-white/5">
            View my enrolments
          </Link>
        </div>
      </div>
    );
  }

  const kidsPlanOptions = plansFor("kids").map((p) => ({ value: p.id, label: `${p.name} – ${money(p.priceCents)}/term` }));

  return (
    <div ref={topRef} className="scroll-mt-24">
      {/* Progress */}
      <ol className="mb-6 grid grid-cols-4 gap-2" aria-label="Enrolment steps">
        {STEPS.map((label, i) => (
          <li key={label}>
            <button type="button" disabled={i > step} onClick={() => i < step && setStep(i)} className="w-full text-left disabled:cursor-default" aria-current={i === step ? "step" : undefined}>
              <span className={`block h-1.5 rounded-full ${i <= step ? "bg-brand" : "bg-white/10"}`} />
              <span className={`mt-2 hidden text-xs uppercase tracking-wider sm:block ${i === step ? "text-white" : "text-zinc-500"}`}>
                {i + 1}. {label}
              </span>
            </button>
          </li>
        ))}
      </ol>
      <p className="mb-4 text-sm text-zinc-400 sm:hidden">
        Step {step + 1} of {STEPS.length}: <span className="text-white">{STEPS[step]}</span>
      </p>

      <div className="grid gap-6 lg:grid-cols-[1fr_320px] lg:items-start">
        <div className="card p-5 sm:p-8">
          {/* Honeypot */}
          <input type="text" tabIndex={-1} autoComplete="off" value={website} onChange={(e) => setWebsite(e.target.value)} className="hidden" aria-hidden="true" />

          {step === 0 && (
            <div className="space-y-6">
              <div>
                <h2 className="text-2xl font-bold">Program selection</h2>
                <p className="mt-1 text-sm text-zinc-400">Choose the term, the training program, your preferred sessions and a training plan.</p>
              </div>

              {openTerms.length > 1 ? (
                <Field label="Term" required error={errors.termId}>
                  <Select
                    value={v.termId}
                    onChange={(val) => {
                      set("termId", val);
                      if (v.program === "camp") set("sessions", []);
                    }}
                    placeholder="Choose a term…"
                    options={openTerms.map((t) => ({ value: t.id, label: `${t.name} (${t.dates})` }))}
                    error={errors.termId}
                  />
                </Field>
              ) : (
                <div className="rounded-xl border border-line bg-ink p-4">
                  <p className="text-xs uppercase tracking-widest text-zinc-500">Term</p>
                  <p className="mt-1 font-medium text-white">{term.name}</p>
                  <p className="text-sm text-zinc-400">
                    {term.dates} · {term.weeks} weeks
                  </p>
                  {errors.termId && <p className="mt-2 text-sm text-red-300">{errors.termId}</p>}
                </div>
              )}

              {(!allowedPrograms || allowedPrograms.length > 1) && (
                <Field label="Program" required error={errors.program}>
                  <Select
                    value={v.program}
                    onChange={(val) => {
                      set("program", val as ProgramId);
                      set("sessions", []);
                      set("planId", "");
                    }}
                    placeholder="Choose a program…"
                    options={programs.filter((p) => !allowedPrograms || allowedPrograms.includes(p.id)).map((p) => ({ value: p.id, label: p.name }))}
                    error={errors.program}
                  />
                </Field>
              )}
              {v.program && <p className="-mt-3 text-sm text-zinc-400">{programs.find((p) => p.id === v.program)?.description}</p>}

              {v.program === "kids" && (
                <>
                  <Field label="Training plan" required error={errors.planId}>
                    <Select
                      value={v.planId}
                      onChange={(val) => {
                        set("planId", val);
                        setPlanNotice(null);
                      }}
                      placeholder="Choose a training plan…"
                      options={kidsPlanOptions}
                      error={errors.planId}
                    />
                  </Field>
                  {plan && <p className="-mt-3 text-sm text-zinc-400">{planSummary(plan, term)}</p>}
                </>
              )}

              {v.program === "camp" && (
                <fieldset>
                  <legend className="text-sm font-medium text-zinc-200">
                    Camp weeks <span className="text-brand-300">*</span>
                  </legend>
                  <p className="mt-0.5 text-xs text-zinc-500">
                    School holidays after {term.name}. Tick every week you&apos;d like.{" "}
                    {prices.campWeekCents != null ? `${money(prices.campWeekCents)} per week.` : "Our team will confirm the price and daily times."}
                  </p>
                  {term.camps.length ? (
                    <div className="mt-3 grid gap-2 sm:grid-cols-2">
                      {term.camps.map((c) => {
                        const checked = v.sessions.includes(c.id);
                        const [week, dates] = c.label.split(": ");
                        return (
                          <label key={c.id} className={`flex cursor-pointer gap-3 rounded-xl border p-3 transition-colors ${checked ? "border-brand bg-brand/10" : "border-line hover:border-white/30"}`}>
                            <input type="checkbox" checked={checked} onChange={() => toggleSession(c.id, checked)} className="mt-1 h-4 w-4 accent-[#d92027]" />
                            <span className="min-w-0">
                              <span className="block font-medium text-white">{week}</span>
                              <span className="block text-sm text-zinc-400">{dates ?? c.label}</span>
                            </span>
                          </label>
                        );
                      })}
                    </div>
                  ) : (
                    <p className="mt-3 text-sm text-zinc-400">There are no holiday camps listed for this term yet.</p>
                  )}
                  {errors.sessions && <p className="mt-2 text-sm text-red-300">{errors.sessions}</p>}
                </fieldset>
              )}

              {(v.program === "kids" || v.program === "trial") && (
                <fieldset>
                  <legend className="text-sm font-medium text-zinc-200">
                    {v.program === "trial" ? "Trial session" : "Preferred sessions"} <span className="text-brand-300">*</span>
                  </legend>
                  <p className="mt-0.5 text-xs text-zinc-500">
                    {v.program === "trial"
                      ? trialClasses.length
                        ? `Choose a day, then one of ${trialTerm?.name ?? "this term"}'s classes to try.`
                        : "Trial lessons aren't open right now. Please contact us to arrange one."
                      : plan?.perWeek != null
                        ? `Choose a day, then tick the session. Your plan includes ${plan.perWeek} session${plan.perWeek === 1 ? "" : "s"} a week${plan.family ? ". Tick more or fewer and your plan and price update automatically (4 or more = Elite Plan)" : ""}. Final placement is subject to availability and coach approval.`
                        : "Choose a day, then tick every session you'd like to attend. Final placement is subject to availability and coach approval."}
                  </p>
                  {planNotice && (
                    <p role="status" className="mt-3 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 py-2 text-sm text-emerald-200">
                      {planNotice}
                    </p>
                  )}
                  {/* Day picker: choosing a day shows only that day's available sessions. */}
                  <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label="Choose a day">
                    {pickDays.map((d) => {
                      const available = pickList.some((s) => s.day === d && s.status !== "full");
                      const picked = pickList.filter((s) => s.day === d && v.sessions.includes(s.id)).length;
                      return (
                        <button
                          key={d}
                          type="button"
                          disabled={!available}
                          onClick={() => setDay(d)}
                          aria-pressed={day === d}
                          className={`rounded-full border px-4 py-2 text-sm transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${
                            day === d ? "border-brand bg-brand text-white" : picked ? "border-brand/60 bg-brand/10 text-white" : "border-line text-zinc-300 hover:border-white/40"
                          }`}
                        >
                          {d}
                          {!available ? " · Full" : picked ? ` ✓${picked > 1 ? picked : ""}` : ""}
                        </button>
                      );
                    })}
                  </div>
                  {!day && <p className="mt-3 text-sm text-zinc-400">Choose a day to see its sessions.</p>}
                  <div className="mt-3 grid gap-2 sm:grid-cols-2">
                    {pickList.filter((s) => s.day === day && s.status !== "full").map((s) => {
                      const checked = v.sessions.includes(s.id);
                      const full = s.status === "full";
                      return (
                        <label
                          key={s.id}
                          className={`flex cursor-pointer gap-3 rounded-xl border p-3 transition-colors ${
                            full ? "cursor-not-allowed border-line opacity-50" : checked ? "border-brand bg-brand/10" : "border-line hover:border-white/30"
                          }`}
                        >
                          <input
                            type={v.program === "trial" ? "radio" : "checkbox"}
                            name="session"
                            disabled={full}
                            checked={checked}
                            onChange={() => toggleSession(s.id, checked)}
                            className="mt-1 h-4 w-4 accent-[#d92027]"
                          />
                          <span className="min-w-0">
                            <span className="block font-medium text-white">
                              {s.day} · {s.time}
                            </span>
                            <span className="block text-sm text-zinc-400">{s.level}</span>
                            {s.status !== "open" && (
                              <span className={`mt-1 inline-block rounded-full px-2 py-0.5 text-[11px] font-semibold ${full ? "bg-white/10 text-zinc-300" : "bg-amber-500/15 text-amber-300"}`}>
                                {full ? "Class full" : "Limited spots"}
                              </span>
                            )}
                          </span>
                        </label>
                      );
                    })}
                  </div>
                  {v.sessions.length > 0 && (
                    <div className="mt-4">
                      <p className="text-xs uppercase tracking-widest text-zinc-500">Selected ({v.sessions.length})</p>
                      <ul className="mt-2 flex flex-wrap gap-2">
                        {pickList
                          .filter((s) => v.sessions.includes(s.id))
                          .map((s) => (
                            <li key={s.id} className="inline-flex items-center gap-1 rounded-full border border-brand/50 bg-brand/10 py-1 pl-3 pr-1 text-sm text-white">
                              {s.day} {s.time}
                              <button type="button" onClick={() => toggleSession(s.id, true)} aria-label={`Remove ${s.day} ${s.time}`} className="rounded-full p-1 text-zinc-300 hover:bg-white/10 hover:text-white">
                                <X className="h-3.5 w-3.5" />
                              </button>
                            </li>
                          ))}
                      </ul>
                    </div>
                  )}
                  {errors.sessions && <p className="mt-2 text-sm text-red-300">{errors.sessions}</p>}
                  {v.program === "trial" && trialSession && (
                    <div className="mt-5">
                      <p className="font-medium text-white">
                        Trial date <span className="text-brand-300">*</span>
                      </p>
                      <p className="mt-1 text-sm text-zinc-400">Choose which {trialSession.day} you&apos;d like to come.</p>
                      {trialOptions.length ? (
                        <div className="mt-3 flex flex-wrap gap-2" role="radiogroup" aria-label="Trial date">
                          {trialOptions.map((d) => (
                            <button
                              key={d}
                              type="button"
                              role="radio"
                              aria-checked={v.trialDate === d}
                              onClick={() => set("trialDate", d)}
                              className={`rounded-full border px-4 py-2 text-sm transition-colors ${v.trialDate === d ? "border-brand bg-brand text-white" : "border-line text-zinc-300 hover:border-white/40"}`}
                            >
                              {formatDate(d, true)}
                            </button>
                          ))}
                        </div>
                      ) : (
                        <p className="mt-3 text-sm text-amber-300">There are no more {trialSession.day} sessions this term. Please choose another day or term.</p>
                      )}
                      {errors.trialDate && <p className="mt-2 text-sm text-red-300">{errors.trialDate}</p>}
                    </div>
                  )}
                </fieldset>
              )}

              {v.program === "advanced" && (
                <>
                  <div className="rounded-xl border border-line bg-ink p-4">
                    <p className="text-xs uppercase tracking-widest text-zinc-500">Session</p>
                    <p className="mt-1 font-medium text-white">
                      {advancedSession.day} · {advancedSession.time}
                    </p>
                    <p className="text-sm text-zinc-400">
                      Advanced Squad – {money(plans.find((p) => p.id === "advanced-squad")?.priceCents ?? 0)}/term · 10 lessons · Invite only
                    </p>
                  </div>
                  <fieldset>
                    <legend className="text-sm font-medium text-zinc-200">
                      Have you been invited by a coach to join the Advanced Squad? <span className="text-brand-300">*</span>
                    </legend>
                    <div className="mt-2 flex gap-2">
                      {(["yes", "no"] as const).map((opt) => (
                        <button
                          key={opt}
                          type="button"
                          onClick={() => set("invitedByCoach", opt)}
                          className={`rounded-full border px-5 py-2 text-sm capitalize ${v.invitedByCoach === opt ? "border-brand bg-brand text-white" : "border-line text-zinc-300 hover:border-white/40"}`}
                        >
                          {opt}
                        </button>
                      ))}
                    </div>
                    {errors.invitedByCoach && <p className="mt-2 text-sm text-red-300">{errors.invitedByCoach}</p>}
                    {v.invitedByCoach === "no" && (
                      <p className="mt-3 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-sm text-amber-200">
                        The Advanced Squad is invite only. You can still submit and a coach will be in touch, or choose Kids Group Training instead.
                      </p>
                    )}
                  </fieldset>
                </>
              )}

              {plan?.familyDiscount && <p className="rounded-lg border border-line bg-ink px-3 py-2 text-xs text-zinc-400">{familyDiscountNote} Discounts are applied automatically when you enrol siblings.</p>}
            </div>
          )}

          {step === 1 && (
            <div className="space-y-6">
              <div>
                <h2 className="text-2xl font-bold">Who are you enrolling?</h2>
                <p className="mt-1 text-sm text-zinc-400">Tick each child to enrol in this program. Their details are saved for next time.</p>
              </div>

              {students.length > 0 && (
                <div className="grid gap-2 sm:grid-cols-2">
                  {students.map((s) => {
                    const checked = v.children.some((c) => c.studentId === s.id);
                    const age = ageOn(s.date_of_birth ?? "");
                    return (
                      <label key={s.id} className={`flex cursor-pointer items-center gap-3 rounded-xl border p-3 transition-colors ${checked ? "border-brand bg-brand/10" : "border-line hover:border-white/30"}`}>
                        <input type="checkbox" checked={checked} onChange={() => toggleChild(s)} className="h-4 w-4 accent-[#d92027]" />
                        <UserRound className="h-5 w-5 shrink-0 text-zinc-500" aria-hidden="true" />
                        <span className="min-w-0">
                          <span className="block font-medium text-white">{s.full_name}</span>
                          <span className="block text-xs text-zinc-400">
                            {age != null ? `Age ${age}` : "Date of birth needed"}
                            {v.program !== "camp" && enrolledThisTerm.includes(s.id) && <span className="text-amber-300"> · already enrolled in {term.name}</span>}
                          </span>
                        </span>
                      </label>
                    );
                  })}
                </div>
              )}

              {adding ? (
                <div className="rounded-xl border border-line bg-ink p-4">
                  <p className="font-medium text-white">Add a player</p>
                  <div className="mt-3 grid gap-4 sm:grid-cols-3">
                    <Field label="Full name" required>
                      <input value={newChild.name} onChange={(e) => setNewChild({ ...newChild, name: e.target.value })} maxLength={120} className={`${input} border-line`} />
                    </Field>
                    <Field label="Date of birth" required>
                      <DateInput value={newChild.dob} onChange={(e) => setNewChild({ ...newChild, dob: e.target.value })} max={new Date().toISOString().slice(0, 10)} className={`${input} border-line`} />
                    </Field>
                    <Field label="Gender">
                      <Select value={newChild.gender} onChange={(val) => setNewChild({ ...newChild, gender: val })} placeholder="Choose…" options={opts(playerOptions.gender)} />
                    </Field>
                  </div>
                  {addError && <p className="mt-2 text-sm text-red-300">{addError}</p>}
                  <div className="mt-4 flex gap-2">
                    <button type="button" onClick={saveNewChild} disabled={addBusy} className="inline-flex items-center gap-2 rounded-full bg-brand px-5 py-2 text-sm font-semibold text-white hover:bg-brand-600 disabled:opacity-60">
                      {addBusy && <Loader2 className="h-4 w-4 animate-spin" />} Add player
                    </button>
                    {students.length > 0 && (
                      <button type="button" onClick={() => setAdding(false)} className="rounded-full px-4 py-2 text-sm text-zinc-400 hover:text-white">
                        Cancel
                      </button>
                    )}
                  </div>
                </div>
              ) : (
                v.children.length < MAX_CHILDREN && (
                  <button type="button" onClick={() => setAdding(true)} className="inline-flex items-center gap-2 rounded-full border border-dashed border-white/30 px-4 py-2 text-sm text-zinc-200 hover:border-white">
                    <Plus className="h-4 w-4" aria-hidden="true" /> Add a player
                  </button>
                )
              )}
              {errors.children && <p className="text-sm text-red-300">{errors.children}</p>}

              {v.children.map((c, i) => {
                const k = (f: string) => errors[`children.${i}.${f}`];
                const age = ageOn(c.dob);
                return (
                  <div key={c.studentId} className="rounded-xl border border-line p-4 sm:p-5">
                    <div className="mb-4 flex items-center justify-between gap-3">
                      <p className="font-display text-lg uppercase tracking-wide text-white">{c.name}</p>
                      <span className="text-xs text-zinc-500">{pricing?.rows[i]?.discount ? `Sibling discount −${money(pricing.rows[i].discount)}` : ""}</span>
                    </div>
                    <div className="grid gap-4 sm:grid-cols-2">
                      <Field label="Date of birth" required error={k("dob")}>
                        <DateInput value={c.dob} onChange={(e) => setChild(i, "dob", e.target.value)} max={new Date().toISOString().slice(0, 10)} className={`${input} ${border(k("dob"))}`} />
                        {age != null && age >= 0 && <span className="mt-1 block text-xs text-zinc-500">Age {age}</span>}
                      </Field>
                      <Field label="Gender" hint="Useful for competitions and reporting" error={k("gender")}>
                        <Select value={c.gender} onChange={(val) => setChild(i, "gender", val)} placeholder="Choose…" options={opts(playerOptions.gender)} />
                      </Field>
                      <Field label="Current playing level" required error={k("level")}>
                        <Select value={c.level} onChange={(val) => setChild(i, "level", val)} placeholder="Choose…" options={opts(playerOptions.level)} error={k("level")} />
                      </Field>
                      <Field label="Previous badminton experience" required error={k("experience")}>
                        <Select value={c.experience} onChange={(val) => setChild(i, "experience", val)} placeholder="Choose…" options={opts(playerOptions.experience)} error={k("experience")} />
                      </Field>
                    </div>
                    <div className="mt-4">
                      <Field label="Medical conditions / injuries / allergies" hint='Write "None" if not applicable.' required error={k("medical")}>
                        <textarea rows={2} value={c.medical} onChange={(e) => setChild(i, "medical", e.target.value)} maxLength={1000} className={`${input} ${border(k("medical"))}`} />
                      </Field>
                    </div>
                  </div>
                );
              })}

              <Field label="How did you hear about us?" error={errors.heardFrom}>
                <Select value={v.heardFrom} onChange={(val) => set("heardFrom", val)} placeholder="Choose…" options={opts(playerOptions.heardFrom)} />
              </Field>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-5">
              <div>
                <h2 className="text-2xl font-bold">Parent / guardian details</h2>
                <p className="mt-1 text-sm text-zinc-400">
                  Filled in from your account. Changes are saved for next time. Signed in as <span className="text-white">{member.email}</span>.
                </p>
              </div>
              <Field label="Parent / guardian full name" required error={errors["parent.name"]}>
                <input value={v.parent.name} onChange={(e) => setParent("name", e.target.value)} maxLength={120} autoComplete="name" className={`${input} ${border(errors["parent.name"])}`} />
              </Field>
              <div className="grid gap-5 sm:grid-cols-2">
                <Field label="Mobile number" required error={errors["parent.mobile"]}>
                  <input type="tel" value={v.parent.mobile} onChange={(e) => setParent("mobile", e.target.value)} maxLength={30} autoComplete="tel" placeholder="04xx xxx xxx" className={`${input} ${border(errors["parent.mobile"])}`} />
                </Field>
                <Field label="Email address" hint="Enrolment confirmations and academy updates go here.">
                  <input type="email" value={member.email} readOnly className={`${input} border-line text-zinc-400`} />
                </Field>
                <Field label="Emergency contact name / number" required error={errors["parent.emergency"]}>
                  <input value={v.parent.emergency} onChange={(e) => setParent("emergency", e.target.value)} maxLength={160} placeholder="e.g. Jane Smith 0400 000 000" className={`${input} ${border(errors["parent.emergency"])}`} />
                </Field>
                <Field label="Suburb" required error={errors["parent.suburb"]}>
                  <input value={v.parent.suburb} onChange={(e) => setParent("suburb", e.target.value)} maxLength={80} autoComplete="address-level2" className={`${input} ${border(errors["parent.suburb"])}`} />
                </Field>
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-6">
              <div>
                <h2 className="text-2xl font-bold">Payment</h2>
                <p className="mt-1 text-sm text-zinc-400">
                  {cardAvailable
                    ? "Pay securely by card now, or pay by bank transfer / PlayOn voucher and upload your receipt."
                    : "Complete payment, then upload your receipt or PlayOn voucher before submitting."}
                </p>
              </div>

              <div className="rounded-xl border border-brand/40 bg-brand/5 p-4">
                <p className="text-sm text-zinc-300">Amount to pay</p>
                <p className="font-display text-3xl font-bold text-white">{total != null ? money(total) : "Confirmed by our team"}</p>
                {v.children.length > 1 && pricing && (
                  <ul className="mt-2 space-y-0.5 text-sm text-zinc-300">
                    {v.children.map((c, i) => (
                      <li key={c.studentId} className="flex justify-between gap-3">
                        <span>{c.name}</span>
                        <span>
                          {pricing.rows[i].total != null ? money(pricing.rows[i].total!) : "TBC"}
                          {pricing.rows[i].discount > 0 && <span className="text-emerald-300"> (−{money(pricing.rows[i].discount)})</span>}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
                {v.children.length === 1 && !!pricing?.discount && <p className="text-sm text-emerald-300">Includes family discount of {money(pricing.discount)}</p>}
              </div>

              <Field label="Payment method" required error={errors.paymentMethod}>
                <Select value={v.paymentMethod} onChange={(val) => set("paymentMethod", val as EnrolmentInput["paymentMethod"])} placeholder="Choose…" options={availableMethods.map((m) => ({ value: m.id, label: m.label }))} error={errors.paymentMethod} />
              </Field>

              {(v.paymentMethod === "bank" || v.paymentMethod === "playon-bank") && (
                <div>
                  <p className="mb-2 text-sm font-medium text-zinc-200">Bank transfer details</p>
                  <BankDetails reference={reference} />
                  <p className="mt-2 text-xs text-zinc-500">Please use the reference shown (student name + term) so we can match your payment.</p>
                </div>
              )}

              {method?.needsVoucher && (
                <Field label="PlayOn voucher number(s)" required error={errors.voucher}>
                  <input value={v.voucher} onChange={(e) => set("voucher", e.target.value)} maxLength={60} className={`${input} ${border(errors.voucher)}`} />
                </Field>
              )}

              {!isCard && (
                <div>
                  <p className="text-sm font-medium text-zinc-200">
                    Upload payment receipt / PlayOn voucher <span className="text-brand-300">*</span>
                  </p>
                  <p className="mt-0.5 text-xs text-zinc-500">Photos or PDF, up to {uploadLimits.maxFiles} files, 10 MB each.</p>
                  <label className={`mt-2 flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed p-6 text-center hover:border-white/40 ${errors.files ? "border-brand" : "border-line"}`}>
                    <Upload className="h-6 w-6 text-brand-300" aria-hidden="true" />
                    <span className="text-sm text-zinc-300">Tap to choose files</span>
                    <input
                      type="file"
                      multiple
                      accept={[...uploadLimits.accept, ".heic", ".heif"].join(",")}
                      className="sr-only"
                      onChange={(e) => {
                        onFiles(e.target.files);
                        e.target.value = "";
                      }}
                    />
                  </label>
                  {uploads.length > 0 && (
                    <ul className="mt-3 space-y-2">
                      {uploads.map((u) => (
                        <li key={u.key} className="flex items-center gap-3 rounded-lg border border-line bg-ink px-3 py-2 text-sm">
                          {u.status === "uploading" ? (
                            <Loader2 className="h-4 w-4 animate-spin text-zinc-400" aria-hidden="true" />
                          ) : u.status === "done" ? (
                            <CheckCircle2 className="h-4 w-4 text-emerald-400" aria-hidden="true" />
                          ) : (
                            <FileText className="h-4 w-4 text-red-300" aria-hidden="true" />
                          )}
                          <span className="min-w-0 flex-1 truncate text-zinc-200">{u.name}</span>
                          {u.error && <span className="text-xs text-red-300">{u.error}</span>}
                          <button type="button" onClick={() => removeUpload(u)} aria-label={`Remove ${u.name}`} className="rounded p-1 text-zinc-400 hover:bg-white/10 hover:text-white">
                            <X className="h-4 w-4" />
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                  {errors.files && <p className="mt-2 text-sm text-red-300">{errors.files}</p>}
                </div>
              )}

              {isCard && (
                <div className="flex items-start gap-3 rounded-xl border border-line bg-ink p-4 text-sm text-zinc-300">
                  <Lock className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" aria-hidden="true" />
                  <p>
                    After you submit, you&apos;ll go to Square&apos;s secure checkout to pay {total != null ? money(total) : ""} by card, Apple Pay or Google Pay. Your card
                    details never touch our website. You&apos;ll come straight back here once payment is done.
                  </p>
                </div>
              )}

              <div className="rounded-xl border border-line bg-ink p-4">
                <p className="text-sm font-medium text-white">Important notes</p>
                <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-zinc-400">
                  {importantNotes.map((n) => (
                    <li key={n}>{n}</li>
                  ))}
                </ul>
                <label className="mt-4 flex items-start gap-3 text-sm text-zinc-200">
                  <input type="checkbox" checked={v.agree} onChange={(e) => set("agree", e.target.checked)} className="mt-0.5 h-4 w-4 accent-[#d92027]" />
                  I have read and agree to the important notes above. <span className="text-brand-300">*</span>
                </label>
                {errors.agree && <p className="mt-2 text-sm text-red-300">{errors.agree}</p>}
              </div>
            </div>
          )}

          {formError && (
            <p role="alert" className="mt-6 rounded-lg border border-brand/40 bg-brand/10 px-3 py-2 text-sm text-red-200">
              {formError}
            </p>
          )}

          <div className="mt-8 flex items-center justify-between gap-3 border-t border-line pt-5">
            {step > 0 ? (
              <button type="button" onClick={() => (setStep((s) => s - 1), scrollTop())} className="inline-flex items-center gap-1 rounded-full px-4 py-2.5 text-sm text-zinc-300 hover:bg-white/10 hover:text-white">
                <ChevronLeft className="h-4 w-4" /> Back
              </button>
            ) : (
              <span />
            )}
            {step < STEPS.length - 1 ? (
              <button type="button" onClick={next} className="inline-flex items-center gap-1 rounded-full bg-brand px-6 py-3 font-display text-sm font-semibold uppercase tracking-wider text-white hover:bg-brand-600">
                Continue <ChevronRight className="h-4 w-4" />
              </button>
            ) : (
              <button
                type="button"
                onClick={submit}
                disabled={submitting}
                className="inline-flex items-center gap-2 rounded-full bg-brand px-6 py-3 font-display text-sm font-semibold uppercase tracking-wider text-white hover:bg-brand-600 disabled:opacity-60"
              >
                {submitting && <Loader2 className="h-4 w-4 animate-spin" />}{" "}
                {redirecting ? "Opening secure payment…" : submitting ? "Submitting…" : isCard ? "Continue to secure payment" : "Submit enrolment"}
              </button>
            )}
          </div>
        </div>

        {/* Summary */}
        <aside className="card p-5 lg:sticky lg:top-24">
          <p className="text-xs uppercase tracking-widest text-zinc-500">Your enrolment</p>
          <p className="mt-1 font-display text-lg font-bold uppercase text-white">{v.program === "camp" ? `Holidays after ${term.name}` : term.name}</p>
          <dl className="mt-4 space-y-3 text-sm">
            <div>
              <dt className="text-zinc-500">Program</dt>
              <dd className="text-zinc-200">{programs.find((p) => p.id === v.program)?.name ?? "—"}</dd>
            </div>
            {v.program !== "trial" && v.program !== "camp" && (
              <div>
                <dt className="text-zinc-500">Plan</dt>
                <dd className="text-zinc-200">{plan?.name ?? "—"}</dd>
              </div>
            )}
            <div>
              <dt className="text-zinc-500">{v.program === "camp" ? "Camp weeks" : "Sessions"}</dt>
              <dd className="text-zinc-200">
                {sessions.length ? (
                  <ul className="space-y-0.5">
                    {sessions.map((s) => (
                      <li key={s}>{v.program === "trial" && trialSession ? `${formatDate(v.trialDate)}, ${trialSession.time} · ${trialSession.name}` : sessionLabel(s).split(" | ")[0].replace("Holiday camp ", "")}</li>
                    ))}
                  </ul>
                ) : (
                  "—"
                )}
              </dd>
            </div>
            <div>
              <dt className="text-zinc-500">{v.children.length > 1 ? "Players" : "Player"}</dt>
              <dd className="text-zinc-200">
                {v.children.length ? (
                  <ul className="space-y-0.5">
                    {v.children.map((c, i) => (
                      <li key={c.studentId} className="flex justify-between gap-2">
                        <span>{c.name}</span>
                        {pricing?.rows[i]?.total != null && <span className="text-zinc-400">{money(pricing.rows[i].total!)}</span>}
                      </li>
                    ))}
                  </ul>
                ) : (
                  "—"
                )}
              </dd>
            </div>
          </dl>
          <div className="mt-4 border-t border-line pt-4">
            {!!pricing?.discount && v.children.length > 0 && (
              <p className="flex justify-between text-sm text-emerald-300">
                <span>Family discount</span>
                <span>−{money(pricing.discount)}</span>
              </p>
            )}
            <p className="mt-1 flex items-baseline justify-between">
              <span className="text-sm text-zinc-400">Total</span>
              <span className="font-display text-2xl font-bold text-white">{total != null ? money(total) : v.program === "trial" || (v.program === "camp" && sessions.length) ? "TBC" : "—"}</span>
            </p>
          </div>
        </aside>
      </div>
    </div>
  );
}
