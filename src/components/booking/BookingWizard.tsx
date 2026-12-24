"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Check, CheckCircle2, ChevronLeft, Clock, FileText, Loader2, Lock, Upload, UserRound, Users, X } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { createBooking, setChildLevel, type BookingResult } from "@/app/portal/book/actions";
import { advancedOnly, ageCheckDate, ageOn, classesRule, fitsAge, perClassBreakdown, planPrograms, quote, type BookingTerm, type Plan } from "@/lib/booking/types";
import { dayName, formatPrice, formatTime } from "@/lib/portal/format";
import { BankDetails } from "@/components/booking/BankDetails";
import { importantNotes, paymentMethods, playerOptions, uploadLimits } from "@/content/enrolment";

export type WizardChild = {
  id: string;
  name: string;
  dob: string | null;
  level: string | null;
  position: number;
  /** 18 or over: shown as "Adult", no sibling discount. */
  adult?: boolean;
  invited: boolean;
  bookedClassIds: string[];
};

export type WizardClass = {
  id: string;
  name: string;
  level: string | null;
  levels: string[];
  inviteOnly: boolean;
  program: string;
  day: number;
  start: string;
  end: string;
  coach: string | null;
  placesLeft: number;
  minAge: number | null;
  maxAge: number | null;
};

type Method = "card" | "bank" | "playon" | "playon-bank";
type UploadItem = { key: string; name: string; path?: string; status: "uploading" | "done" | "error"; error?: string };

const STEPS = ["Player", "Plan", "Classes", "Review & pay"];
const DAY_ORDER = [1, 2, 3, 4, 5, 6, 0];

const ordinal = (n: number) => (n === 1 ? "1st" : n === 2 ? "2nd" : n === 3 ? "3rd" : `${n}th`);

export function BookingWizard({
  term,
  plans,
  classes,
  family,
  initialChildId,
  cardEnabled,
  today,
  hasPhone,
  programs,
  programAges = {},
}: {
  term: BookingTerm;
  /** Bookable programs in display order; plans are grouped under them. */
  programs: { key: string; name: string }[];
  /** Age limits per program key (Admin → Programs). */
  programAges?: Record<string, { min: number | null; max: number | null }>;
  plans: Plan[];
  classes: WizardClass[];
  family: WizardChild[];
  initialChildId?: string;
  cardEnabled: boolean;
  today: string;
  hasPhone: boolean;
}) {
  const router = useRouter();
  const [children, setChildren] = useState(family);
  const [childId, setChildId] = useState(initialChildId ?? (family.length === 1 ? family[0].id : ""));
  const [step, setStep] = useState(initialChildId || family.length === 1 ? 1 : 0);
  const [planId, setPlanId] = useState("");
  const [day, setDay] = useState<number | null>(null);
  const [selected, setSelected] = useState<string[]>([]);
  const [limitNote, setLimitNote] = useState<string | null>(null);
  const [method, setMethod] = useState<Method | "">("");
  const [voucher, setVoucher] = useState("");
  const [uploads, setUploads] = useState<UploadItem[]>([]);
  const [uploadFolder] = useState(() => (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : ""));
  const [agree, setAgree] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [levelBusy, setLevelBusy] = useState(false);
  const [done, setDone] = useState<Extract<BookingResult, { ok: true }> | null>(null);

  const child = children.find((c) => c.id === childId);
  const plan = plans.find((p) => p.id === planId);
  // Age on the term start (or today once it has started), checked against each class's age limits.
  const childAge = child ? ageOn(child.dob, ageCheckDate(term.starts_on, today)) : null;
  // Both the class's and its program's age limits must fit.
  const ageOk = (c: WizardClass) => fitsAge(childAge, c.minAge, c.maxAge) && fitsAge(childAge, programAges[c.program]?.min, programAges[c.program]?.max);
  // Plans of every bookable program that has a class for this player's age; Advanced Squad only for invited players.
  const visiblePlans = plans.filter(
    (p) =>
      programs.some((g) => planPrograms(p).includes(g.key)) &&
      (!advancedOnly(p) || child?.invited) &&
      classes.some((c) => planPrograms(p).includes(c.program) && ageOk(c) && (!c.inviteOnly || child?.invited)),
  );
  const planGroups = programs
    // A plan for several programs shows only under the programs this player has classes in
    // (e.g. a Junior + Adult plan shows under Adult for an adult).
    .map((g) => ({
      ...g,
      plans: visiblePlans.filter((p) => planPrograms(p).includes(g.key)),
    }))
    .filter((g) => classes.some((c) => c.program === g.key && ageOk(c) && (!c.inviteOnly || child?.invited)))
    .filter((g) => g.plans.length);
  const price = plan && child ? quote(plan, term, child.position, today) : null;

  /** Classes this child can book on this plan. */
  const eligible = useMemo(() => {
    if (!plan || !child) return [];
    return classes.filter(
      (c) => planPrograms(plan).includes(c.program) && ageOk(c) && (!c.inviteOnly || child.invited) && (c.levels.length === 0 || (child.level != null && c.levels.includes(child.level))),
    );
  }, [classes, plan, child]);
  const days = DAY_ORDER.filter((d) => eligible.some((c) => c.day === d));
  const required = plan?.classes_per_week ?? null;
  const max = required ?? plan?.max_classes_per_week ?? 7;
  const chosen = classes.filter((c) => selected.includes(c.id));
  const waitlist = chosen.some((c) => c.placesLeft <= 0);
  const classesOk = required != null ? selected.length === required : selected.length >= 1 && selected.length <= max;

  const okUploads = uploads.filter((u) => u.status === "done" && u.path).map((u) => u.path!);
  const needsVoucher = method === "playon" || method === "playon-bank";
  const isCard = method === "card";
  const reference = `${child?.name ?? "Student Name"} ${term.name}`;
  const methods = paymentMethods.filter((m) => m.id !== "card" || cardEnabled);

  function pickChild(id: string) {
    setChildId(id);
    setPlanId("");
    setSelected([]);
    setDay(null);
    setError(null);
  }

  function pickPlan(id: string) {
    const p = plans.find((x) => x.id === id);
    setPlanId(id);
    setLimitNote(null);
    // Keep the classes already picked if they still fit the new plan.
    setSelected((cur) => {
      const limit = p?.classes_per_week ?? p?.max_classes_per_week ?? 7;
      return cur.filter((cid) => { const c = classes.find((x) => x.id === cid); return !!p && !!c && planPrograms(p).includes(c.program); }).slice(0, limit);
    });
  }

  function toggleClass(id: string) {
    setError(null);
    if (selected.includes(id)) {
      setSelected(selected.filter((x) => x !== id));
      setLimitNote(null);
      return;
    }
    if (required === 1) {
      // One class a week: picking another class swaps it.
      setSelected([id]);
      return;
    }
    if (selected.length >= max) {
      setLimitNote(
        `The ${plan?.name} includes ${classesRule(plan!).toLowerCase()}. Untick a class to swap it${plan?.classes_per_week != null ? ", or go back and choose a bigger plan" : ""}.`,
      );
      return;
    }
    setSelected([...selected, id]);
  }

  async function saveLevel(level: string) {
    if (!child) return;
    setLevelBusy(true);
    const res = await setChildLevel(child.id, level).catch(() => ({ ok: false, error: "Couldn't save." }));
    setLevelBusy(false);
    if (!res.ok) return setError(res.error ?? "Couldn't save the level.");
    setChildren((list) => list.map((c) => (c.id === child.id ? { ...c, level } : c)));
    setSelected([]);
  }

  async function onFiles(list: FileList | null) {
    if (!list || !uploadFolder) return;
    const room = uploadLimits.maxFiles - uploads.filter((u) => u.status !== "error").length;
    const supabase = createClient();
    for (const file of [...list].slice(0, Math.max(0, room))) {
      const key = crypto.randomUUID();
      const okType = uploadLimits.accept.includes(file.type) || /\.(heic|heif)$/i.test(file.name);
      if (!okType || file.size > uploadLimits.maxBytes) {
        setUploads((u) => [...u, { key, name: file.name, status: "error", error: !okType ? "Use a photo or PDF." : "Max 10 MB." }]);
        continue;
      }
      setUploads((u) => [...u, { key, name: file.name, status: "uploading" }]);
      const safe = file.name.toLowerCase().replace(/[^a-z0-9.]+/g, "-").slice(-60);
      const path = `bookings/${uploadFolder}/${Date.now()}-${safe}`;
      const { error: upErr } = await supabase.storage.from("enrolment-uploads").upload(path, file, { contentType: file.type || undefined, upsert: false });
      setUploads((u) => u.map((x) => (x.key === key ? { ...x, status: upErr ? "error" : "done", path, error: upErr ? "Upload failed. Try again." : undefined } : x)));
    }
  }

  async function submit() {
    setError(null);
    const m: Method | "" = waitlist ? "card" : method;
    if (!m) return setError("Choose a payment method.");
    if (!waitlist && m !== "card" && !okUploads.length) return setError("Upload your payment receipt or PlayOn voucher.");
    if (!waitlist && needsVoucher && !voucher.trim()) return setError("Enter your PlayOn voucher number.");
    if (!agree) return setError("Please read and accept the important notes.");
    if (uploads.some((u) => u.status === "uploading")) return setError("Please wait for your files to finish uploading.");
    setBusy(true);
    const res = await createBooking({ planId, studentId: childId, classIds: selected, paymentMethod: m, voucher, files: waitlist ? [] : okUploads, agree }).catch(
      () => ({ ok: false, error: "Something went wrong. Please try again." }) as BookingResult,
    );
    if (res.ok && res.checkoutUrl) {
      window.location.href = res.checkoutUrl;
      return;
    }
    setBusy(false);
    if (!res.ok) return setError(res.error);
    setDone(res);
    router.refresh();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function bookAnother() {
    setDone(null);
    setChildId("");
    setPlanId("");
    setSelected([]);
    setDay(null);
    setMethod("");
    setVoucher("");
    setUploads([]);
    setAgree(false);
    setStep(0);
  }

  if (done) {
    const waiting = done.status === "waitlisted";
    return (
      <div className="card mx-auto max-w-2xl p-6 text-center sm:p-10">
        <CheckCircle2 className={`mx-auto h-14 w-14 ${waiting ? "text-amber-300" : "text-emerald-400"}`} aria-hidden="true" />
        <h2 className="mt-4 text-3xl font-bold">{waiting ? "You're on the waiting list" : "Enrolment received!"}</h2>
        <p className="mt-2 text-zinc-300">
          {waiting
            ? `A class you chose is full, so ${child?.name} is on the waiting list. No payment is taken until we offer you a place.`
            : `${child?.name}'s places are reserved. We'll check your payment and confirm by email.`}
        </p>
        <div className="mx-auto mt-6 max-w-sm rounded-2xl border border-line bg-ink p-5">
          <p className="text-xs uppercase tracking-widest text-zinc-500">Booking reference</p>
          <p className="mt-1 font-display text-3xl font-bold tracking-wider text-white">{done.reference}</p>
          <p className="mt-2 text-sm text-zinc-400">{formatPrice(done.totalCents)}</p>
        </div>
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          {children.length > 1 && (
            <button type="button" onClick={bookAnother} className="rounded-full bg-brand px-6 py-3 font-display text-sm font-semibold uppercase tracking-wider text-white hover:bg-brand-600">
              Book another player
            </button>
          )}
          <Link href="/portal" className="rounded-full border border-white/25 px-6 py-3 font-display text-sm font-semibold uppercase tracking-wider text-white hover:bg-white/5">
            View my bookings
          </Link>
        </div>
      </div>
    );
  }

  if (!children.length) {
    return (
      <div className="card p-8 text-center">
        <Users className="mx-auto h-8 w-8 text-zinc-500" aria-hidden="true" />
        <h2 className="mt-3 text-2xl font-bold">Add a player first</h2>
        <p className="mt-2 text-zinc-400">Save each player (you or your children) once, with their level and medical notes. You can then book them every term in a few taps.</p>
        <Link href="/portal/students" className="mt-5 inline-block rounded-full bg-brand px-6 py-3 font-display text-sm font-semibold uppercase tracking-wider text-white hover:bg-brand-600">
          Add a player
        </Link>
      </div>
    );
  }

  const canNext = [!!child, !!plan, classesOk && !!child?.level][step] ?? true;

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_320px] lg:items-start">
      <div className="card p-5 sm:p-8">
        <ol className="mb-6 grid grid-cols-4 gap-2" aria-label="Booking steps">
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

        {!hasPhone && (
          <p className="mb-5 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-sm text-amber-200">
            Please{" "}
            <Link href="/portal/account" className="underline">
              add your mobile number
            </Link>{" "}
            before booking, so our coaches can reach you.
          </p>
        )}

        {step === 0 && (
          <div>
            <h2 className="text-2xl font-bold">Who are you booking?</h2>
            <p className="mt-1 text-sm text-zinc-400">You can book yourself, your partner or your children. Children under 18 get sibling discounts: 2nd child $25 off, 3rd child and more $50 off eligible plans.</p>
            <div className="mt-5 grid gap-3 sm:grid-cols-2">
              {children.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => {
                    pickChild(c.id);
                    setStep(1);
                  }}
                  className={`flex items-center gap-3 rounded-xl border p-4 text-left transition-colors ${c.id === childId ? "border-brand bg-brand/10" : "border-line hover:border-white/30"}`}
                >
                  <UserRound className="h-6 w-6 shrink-0 text-zinc-500" aria-hidden="true" />
                  <span className="min-w-0">
                    <span className="block font-semibold text-white">{c.name}</span>
                    <span className="block text-xs text-zinc-400">
                      {c.adult ? "Adult" : `${ordinal(c.position)} child`} · {c.level ?? "Level not set"}
                      {c.invited && " · Squad invite"}
                    </span>
                  </span>
                </button>
              ))}
            </div>
            <Link href="/portal/students" className="mt-4 inline-block text-sm text-brand-300 hover:text-white">
              + Add another player
            </Link>
          </div>
        )}

        {step === 1 && child && (
          <div>
            <h2 className="text-2xl font-bold">Choose a plan for {child.name}</h2>
            <p className="mt-1 text-sm text-zinc-400">The plan sets how many classes a week {child.name} can book.</p>
            {!planGroups.length && <p className="mt-5 text-sm text-zinc-400">{childAge != null ? `There are no plans for ${child.name} (age ${childAge}) right now. Please contact us and we'll help.` : "There are no plans to book right now."}</p>}
            {planGroups.map((g) => (
            <div key={g.key} className="mt-5">
              {planGroups.length > 1 && <h3 className="mb-2 font-display text-sm font-bold uppercase tracking-wider text-zinc-300">{g.name}</h3>}
            <div className="grid gap-3 sm:grid-cols-2">
              {g.plans.map((p) => {
                const q = quote(p, term, child.position, today);
                const active = p.id === planId;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => pickPlan(p.id)}
                    aria-pressed={active}
                    className={`relative rounded-xl border p-4 text-left transition-colors ${active ? "border-brand bg-brand/10" : "border-line hover:border-white/30"}`}
                  >
                    {p.is_main && <span className="absolute right-3 top-3 rounded-full bg-brand/20 px-2 py-0.5 text-[11px] font-semibold text-brand-300">Recommended</span>}
                    <span className="block pr-20 font-display text-lg font-bold uppercase text-white">{p.name}</span>
                    <span className="mt-1 block text-2xl font-bold text-white">
                      {formatPrice(q.total)}
                      {q.total < q.base && <span className="ml-2 text-sm font-normal text-zinc-500 line-through">{formatPrice(q.base)}</span>}
                      <span className="text-sm font-normal text-zinc-400"> /term</span>
                    </span>
                    {perClassBreakdown(p) && <span className="mt-0.5 block text-sm text-zinc-400">{perClassBreakdown(p)}</span>}
                    <span className="mt-2 block text-sm text-zinc-300">{p.description}</span>
                    <span className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs text-zinc-400">
                      <span className="text-white">{classesRule(p)}</span>
                      <span>{p.makeup_limit ? `${p.makeup_limit} make-ups` : "No make-ups"}</span>
                      {q.earlyBird > 0 && <span className="text-emerald-300">Early bird −{formatPrice(q.earlyBird)}</span>}
                      {q.sibling > 0 && <span className="text-emerald-300">Sibling −{formatPrice(q.sibling)}</span>}
                    </span>
                    {active && <Check className="absolute bottom-3 right-3 h-5 w-5 text-brand-300" aria-hidden="true" />}
                  </button>
                );
              })}
            </div>
            </div>
            ))}
            {!child.invited && plans.some((p) => planPrograms(p).includes("advanced")) && (
              <p className="mt-4 text-xs text-zinc-500">The Advanced Squad is invite only. It appears here once a coach has invited {child.name}.</p>
            )}
          </div>
        )}

        {step === 2 && child && plan && (
          <div>
            <h2 className="text-2xl font-bold">Choose {child.name}&apos;s classes</h2>
            <p className="mt-1 text-sm text-zinc-400">
              {plan.name}: <span className="text-white">{classesRule(plan).toLowerCase()}</span>. Choose a day to see its classes.
            </p>

            {!child.level ? (
              <div className="mt-5 rounded-xl border border-amber-500/40 bg-amber-500/10 p-4">
                <p className="text-sm text-amber-100">What is {child.name}&apos;s current playing level? We use it to show suitable classes.</p>
                <div className="mt-3 flex flex-wrap gap-2">
                  {playerOptions.level.map((l) => (
                    <button key={l} type="button" disabled={levelBusy} onClick={() => saveLevel(l)} className="rounded-full border border-line px-4 py-2 text-sm text-zinc-200 hover:border-white/40 disabled:opacity-50">
                      {l}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <>
                <p className="mt-3 text-xs text-zinc-500">
                  Showing classes for level <span className="text-zinc-300">{child.level}</span>.{" "}
                  <Link href="/portal/students" className="text-brand-300 hover:text-white">
                    Change
                  </Link>
                </p>
                <div className="mt-4 flex flex-wrap gap-2" role="group" aria-label="Choose a day">
                  {DAY_ORDER.map((d) => {
                    const has = days.includes(d);
                    const picked = chosen.filter((c) => c.day === d).length;
                    return (
                      <button
                        key={d}
                        type="button"
                        disabled={!has}
                        onClick={() => setDay(d)}
                        aria-pressed={day === d}
                        className={`rounded-full border px-4 py-2 text-sm transition-colors disabled:cursor-not-allowed disabled:opacity-30 ${
                          day === d ? "border-brand bg-brand text-white" : picked ? "border-brand/60 bg-brand/10 text-white" : "border-line text-zinc-300 hover:border-white/40"
                        }`}
                      >
                        {dayName(d)}
                        {picked > 0 && " ✓"}
                      </button>
                    );
                  })}
                </div>
                {!eligible.length && <p className="mt-4 text-sm text-zinc-400">There are no {plan.name} classes for {child.level} players this term. Please contact the academy.</p>}
                {day == null && eligible.length > 0 && <p className="mt-4 text-sm text-zinc-400">Choose a day to see its classes.</p>}
                <div className="mt-4 grid gap-2 sm:grid-cols-2">
                  {eligible
                    .filter((c) => c.day === day)
                    .map((c) => {
                      const on = selected.includes(c.id);
                      const already = child.bookedClassIds.includes(c.id);
                      const full = c.placesLeft <= 0;
                      const atLimit = !on && required !== 1 && selected.length >= max;
                      return (
                        <label
                          key={c.id}
                          className={`flex gap-3 rounded-xl border p-3 transition-colors ${
                            already ? "cursor-not-allowed border-line opacity-50" : on ? "cursor-pointer border-brand bg-brand/10" : atLimit ? "cursor-pointer border-line opacity-60" : "cursor-pointer border-line hover:border-white/30"
                          }`}
                        >
                          <input
                            type={required === 1 ? "radio" : "checkbox"}
                            name="class"
                            checked={on}
                            disabled={already}
                            onChange={() => toggleClass(c.id)}
                            className="mt-1 h-4 w-4 accent-[#d92027]"
                          />
                          <span className="min-w-0">
                            <span className="block font-medium text-white">
                              {formatTime(c.start)} – {formatTime(c.end)}
                            </span>
                            <span className="block text-sm text-zinc-300">{c.name}</span>
                            <span className="block text-xs text-zinc-400">
                              {c.level}
                              {c.coach ? ` · Coach ${c.coach}` : ""}
                            </span>
                            <span
                              className={`mt-1 inline-block rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                                already ? "bg-white/10 text-zinc-300" : full ? "bg-amber-500/15 text-amber-300" : c.placesLeft <= 2 ? "bg-amber-500/15 text-amber-300" : "bg-emerald-500/15 text-emerald-300"
                              }`}
                            >
                              {already ? "Already booked" : full ? "Full · waiting list" : `${c.placesLeft} place${c.placesLeft === 1 ? "" : "s"} left`}
                            </span>
                          </span>
                        </label>
                      );
                    })}
                </div>
                {limitNote && (
                  <p role="status" className="mt-3 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-sm text-amber-200">
                    {limitNote}
                  </p>
                )}
                <div className="mt-5 flex flex-wrap items-center gap-2">
                  <span className={`text-sm ${classesOk ? "text-emerald-300" : "text-zinc-400"}`}>
                    {selected.length} of {required ?? `up to ${max}`} chosen
                  </span>
                  {chosen.map((c) => (
                    <span key={c.id} className="inline-flex items-center gap-1 rounded-full border border-brand/50 bg-brand/10 py-1 pl-3 pr-1 text-sm text-white">
                      {dayName(c.day)} {formatTime(c.start)}
                      <button type="button" onClick={() => toggleClass(c.id)} aria-label={`Remove ${dayName(c.day)} ${formatTime(c.start)}`} className="rounded-full p-1 text-zinc-300 hover:bg-white/10">
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </span>
                  ))}
                </div>
                {waitlist && (
                  <p className="mt-3 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-sm text-amber-200">
                    A class you chose is full. This booking will join the waiting list, and no payment is taken until a place is offered.
                  </p>
                )}
              </>
            )}
          </div>
        )}

        {step === 3 && child && plan && price && (
          <div className="space-y-6">
            <div>
              <h2 className="text-2xl font-bold">Review and pay</h2>
              <p className="mt-1 text-sm text-zinc-400">The final amount is always calculated by our system when you submit.</p>
            </div>

            {waitlist ? (
              <p className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-4 text-sm text-amber-100">
                <Clock className="mr-1 inline h-4 w-4" aria-hidden="true" /> This booking joins the waiting list. We&apos;ll email you if a place opens, and you pay then.
              </p>
            ) : (
              <>
                <label className="block">
                  <span className="text-sm font-medium text-zinc-200">Payment method</span>
                  <select value={method} onChange={(e) => setMethod(e.target.value as Method)} className="mt-1.5 w-full rounded-lg border border-line bg-ink px-3.5 py-2.5 text-white focus:border-brand-300 focus:outline-none">
                    <option value="" disabled>
                      Choose…
                    </option>
                    {methods.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.label}
                      </option>
                    ))}
                  </select>
                </label>

                {(method === "bank" || method === "playon-bank") && (
                  <BankDetails reference={reference} />
                )}

                {needsVoucher && (
                  <label className="block">
                    <span className="text-sm font-medium text-zinc-200">PlayOn voucher number <span className="text-brand-300">*</span></span>
                    <input value={voucher} onChange={(e) => setVoucher(e.target.value)} maxLength={60} className="mt-1.5 w-full rounded-lg border border-line bg-ink px-3.5 py-2.5 text-white focus:border-brand-300 focus:outline-none" />
                  </label>
                )}

                {method && !isCard && (
                  <div>
                    <p className="text-sm font-medium text-zinc-200">Upload payment receipt / PlayOn voucher <span className="text-brand-300">*</span></p>
                    <p className="mt-0.5 text-xs text-zinc-500">Photos or PDF, up to {uploadLimits.maxFiles} files, 10 MB each. Stored privately.</p>
                    <label className="mt-2 flex cursor-pointer flex-col items-center gap-2 rounded-xl border-2 border-dashed border-line p-6 text-center hover:border-white/40">
                      <Upload className="h-6 w-6 text-brand-300" aria-hidden="true" />
                      <span className="text-sm text-zinc-300">Tap to choose files</span>
                      <input type="file" multiple accept={[...uploadLimits.accept, ".heic", ".heif"].join(",")} className="sr-only" onChange={(e) => (onFiles(e.target.files), (e.target.value = ""))} />
                    </label>
                    {uploads.length > 0 && (
                      <ul className="mt-3 space-y-2">
                        {uploads.map((u) => (
                          <li key={u.key} className="flex items-center gap-3 rounded-lg border border-line bg-ink px-3 py-2 text-sm">
                            {u.status === "uploading" ? <Loader2 className="h-4 w-4 animate-spin text-zinc-400" /> : u.status === "done" ? <CheckCircle2 className="h-4 w-4 text-emerald-400" /> : <FileText className="h-4 w-4 text-red-300" />}
                            <span className="min-w-0 flex-1 truncate text-zinc-200">{u.name}</span>
                            {u.error && <span className="text-xs text-red-300">{u.error}</span>}
                            <button type="button" onClick={() => setUploads((list) => list.filter((x) => x.key !== u.key))} aria-label={`Remove ${u.name}`} className="rounded p-1 text-zinc-400 hover:text-white">
                              <X className="h-4 w-4" />
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}

                {isCard && (
                  <p className="flex items-start gap-3 rounded-xl border border-line bg-ink p-4 text-sm text-zinc-300">
                    <Lock className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" aria-hidden="true" />
                    You&apos;ll pay {formatPrice(price.total)} on Square&apos;s secure page. Your places are held for 30 minutes while you pay.
                  </p>
                )}
              </>
            )}

            <div className="rounded-xl border border-line bg-ink p-4">
              <p className="text-sm font-medium text-white">Important notes</p>
              <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-zinc-400">
                {importantNotes.map((n) => (
                  <li key={n}>{n}</li>
                ))}
              </ul>
              <label className="mt-4 flex items-start gap-3 text-sm text-zinc-200">
                <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} className="mt-0.5 h-4 w-4 accent-[#d92027]" />
                I have read and agree to the important notes above. <span className="text-brand-300">*</span>
              </label>
            </div>
          </div>
        )}

        {error && (
          <p role="alert" className="mt-6 rounded-lg border border-brand/40 bg-brand/10 px-3 py-2 text-sm text-red-200">
            {error}
          </p>
        )}

        <div className="mt-8 flex items-center justify-between gap-3 border-t border-line pt-5">
          {step > 0 ? (
            <button type="button" onClick={() => setStep(step - 1)} className="inline-flex items-center gap-1 rounded-full px-4 py-2.5 text-sm text-zinc-300 hover:bg-white/10 hover:text-white">
              <ChevronLeft className="h-4 w-4" /> Back
            </button>
          ) : (
            <span />
          )}
          {step < 3 ? (
            <button
              type="button"
              disabled={!canNext}
              onClick={() => setStep(step + 1)}
              className="rounded-full bg-brand px-6 py-3 font-display text-sm font-semibold uppercase tracking-wider text-white hover:bg-brand-600 disabled:cursor-not-allowed disabled:opacity-40"
            >
              Continue
            </button>
          ) : (
            <button
              type="button"
              onClick={submit}
              disabled={busy || !hasPhone}
              className="inline-flex items-center gap-2 rounded-full bg-brand px-6 py-3 font-display text-sm font-semibold uppercase tracking-wider text-white hover:bg-brand-600 disabled:opacity-50"
            >
              {busy && <Loader2 className="h-4 w-4 animate-spin" />}
              {waitlist ? "Join waiting list" : isCard ? "Continue to secure payment" : "Submit enrolment"}
            </button>
          )}
        </div>
      </div>

      <aside className="card p-5 lg:sticky lg:top-24">
        <p className="text-xs uppercase tracking-widest text-zinc-500">Your booking</p>
        <p className="mt-1 font-display text-lg font-bold uppercase text-white">{term.name}</p>
        <dl className="mt-4 space-y-3 text-sm">
          <div>
            <dt className="text-zinc-500">Player</dt>
            <dd className="text-zinc-200">{child ? `${child.name} (${child.adult ? "adult" : `${ordinal(child.position)} child`})` : "—"}</dd>
          </div>
          <div>
            <dt className="text-zinc-500">Plan</dt>
            <dd className="text-zinc-200">{plan ? `${plan.name} · ${classesRule(plan)}` : "—"}</dd>
          </div>
          <div>
            <dt className="text-zinc-500">Classes</dt>
            <dd className="text-zinc-200">
              {chosen.length ? (
                <ul className="space-y-0.5">
                  {chosen.map((c) => (
                    <li key={c.id}>
                      {dayName(c.day)} {formatTime(c.start)} – {formatTime(c.end)}
                    </li>
                  ))}
                </ul>
              ) : (
                "—"
              )}
            </dd>
          </div>
        </dl>
        {price && (
          <div className="mt-4 space-y-1 border-t border-line pt-4 text-sm">
            <p className="flex justify-between text-zinc-300">
              <span>
                {plan?.name}
                {plan && perClassBreakdown(plan) && <span className="text-zinc-500"> ({perClassBreakdown(plan)})</span>}
              </span>
              <span>{formatPrice(price.base)}</span>
            </p>
            {price.earlyBird > 0 && (
              <p className="flex justify-between text-emerald-300">
                <span>Early bird</span>
                <span>−{formatPrice(price.earlyBird)}</span>
              </p>
            )}
            {price.sibling > 0 && (
              <p className="flex justify-between text-emerald-300">
                <span>{ordinal(child!.position)} child discount</span>
                <span>−{formatPrice(price.sibling)}</span>
              </p>
            )}
            <p className="flex items-baseline justify-between pt-1">
              <span className="text-zinc-400">{waitlist ? "Due if a place is offered" : "Total"}</span>
              <span className="font-display text-2xl font-bold text-white">{formatPrice(price.total)}</span>
            </p>
          </div>
        )}
      </aside>
    </div>
  );
}
