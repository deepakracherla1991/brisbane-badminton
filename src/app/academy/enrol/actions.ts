"use server";

import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getCurrentProfile } from "@/lib/portal/auth";
import { getOrigin } from "@/lib/portal/origin";
import { openTerms, plans, playerOptions, programs, type Term } from "@/content/enrolment";
import { getOneOffPrices } from "@/lib/enrolment/prices";
import { MAX_CHILDREN, ageOn, normaliseSelection, priceChildren, sessionLabel, validateAll, type EnrolmentInput, type Errors } from "@/lib/enrolment/validate";
import { getFamily } from "@/lib/enrolment/family";
import { checkTrialChoice, getTrialOptions, trialLabel } from "@/lib/enrolment/trial";
import { sendEnrolmentReceived } from "@/lib/email";
import { createCheckout, describeSquareError, isSquareConfigured } from "@/lib/square";
import type { Student } from "@/lib/portal/types";

export type SubmitResult =
  | { ok: true; reference: string; totalCents: number | null; checkoutUrl?: string }
  | { ok: false; error: string; errors?: Errors };

export type AddChildResult = { ok: true; student: Student } | { ok: false; error: string };

// Basic abuse protection: 8 submissions per IP per hour (per server instance).
const hits = new Map<string, number[]>();
function limited(ip: string) {
  const now = Date.now();
  const recent = (hits.get(ip) ?? []).filter((t) => now - t < 60 * 60 * 1000);
  recent.push(now);
  hits.set(ip, recent);
  if (hits.size > 5000) hits.clear();
  return recent.length > 8;
}

function makeReference(term: Term) {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const bytes = crypto.getRandomValues(new Uint8Array(5));
  return `BB-${term.refCode}-${[...bytes].map((b) => alphabet[b % alphabet.length]).join("")}`;
}

const clip = (s: unknown, n: number) => String(s ?? "").trim().slice(0, n);

/** Adds a child to the signed-in parent's family, straight from the enrolment form. */
export async function addChild(input: { name: string; dob: string; gender: string }): Promise<AddChildResult> {
  const profile = await getCurrentProfile();
  if (!profile) return { ok: false, error: "Please sign in again." };
  const name = clip(input.name, 120);
  const dob = clip(input.dob, 10);
  const gender = playerOptions.gender.includes(input.gender) ? input.gender : null;
  if (!name) return { ok: false, error: "Enter the child's full name." };
  const age = ageOn(dob);
  if (age == null || age < 3 || age > 100) return { ok: false, error: "Enter a valid date of birth." };

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("students")
    .insert({ owner_id: profile.id, full_name: name, date_of_birth: dob, gender })
    .select("*")
    .single<Student>();
  if (error || !data) return { ok: false, error: "Couldn't add the child. Please try again." };
  revalidatePath("/portal", "layout");
  return { ok: true, student: data };
}

export async function submitEnrolment(raw: EnrolmentInput & { website?: string }): Promise<SubmitResult> {
  // Honeypot field: real people never fill it in.
  if (raw.website) return { ok: true, reference: "BB-OK", totalCents: null };
  // Term classes (group training and squad) are booked in the member portal with plan and capacity checks.
  if (raw.program !== "trial" && raw.program !== "camp") return { ok: false, error: "Term classes are now booked in the member portal. Go to Portal → Book classes." };
  const term = openTerms.find((t) => t.id === raw.termId);
  if (!term) return { ok: false, error: "Enrolments for this term are closed. Please choose another term or contact us." };

  const profile = await getCurrentProfile();
  if (!profile) return { ok: false, error: "Please sign in to enrol." };

  const h = await headers();
  const ip = h.get("x-forwarded-for")?.split(",")[0].trim() || "local";
  if (limited(ip)) return { ok: false, error: "Too many submissions. Please try again later or contact us." };

  const v: EnrolmentInput = {
    termId: term.id,
    program: raw.program,
    planId: clip(raw.planId, 40),
    sessions: Array.isArray(raw.sessions) ? raw.sessions.map((s) => clip(s, 40)).slice(0, 12) : [],
    trialDate: clip(raw.trialDate, 10),
    invitedByCoach: raw.invitedByCoach === "yes" || raw.invitedByCoach === "no" ? raw.invitedByCoach : "",
    children: (Array.isArray(raw.children) ? raw.children : []).slice(0, MAX_CHILDREN + 1).map((c) => ({
      studentId: clip(c?.studentId, 40),
      name: clip(c?.name, 120),
      dob: clip(c?.dob, 10),
      gender: clip(c?.gender, 40),
      level: clip(c?.level, 40),
      experience: clip(c?.experience, 60),
      medical: clip(c?.medical, 1000),
    })),
    heardFrom: clip(raw.heardFrom, 60),
    parent: {
      name: clip(raw.parent?.name, 120),
      mobile: clip(raw.parent?.mobile, 30),
      emergency: clip(raw.parent?.emergency, 160),
      suburb: clip(raw.parent?.suburb, 80),
    },
    paymentMethod: raw.paymentMethod,
    voucher: clip(raw.voucher, 60),
    uploadId: clip(raw.uploadId, 40),
    files: Array.isArray(raw.files) ? raw.files.map((f) => clip(f, 300)) : [],
    agree: raw.agree === true,
  };

  const errors = validateAll(v);
  if (v.files.length && (!/^[a-z0-9-]{16,40}$/.test(v.uploadId) || v.files.some((f) => !f.startsWith(`applications/${v.uploadId}/`) || f.includes(".."))))
    errors.files = "Please upload your receipt again.";

  // Children must be this parent's own saved students.
  const family = await getFamily(profile.id);
  const own = new Map(family.students.map((s) => [s.id, s]));
  if (v.children.some((c) => !own.has(c.studentId))) errors.children = "Please choose your children again.";
  if (Object.keys(errors).length) return { ok: false, error: "Please check the highlighted fields.", errors };

  // Trial lessons: only a real class of the open term, on one of its dates inside the term.
  const supabase = await createClient();
  let trialSessionLabel: string | null = null;
  if (v.program === "trial") {
    const options = await getTrialOptions(supabase);
    const problem = checkTrialChoice(options, v.sessions[0], v.trialDate);
    if (problem) return { ok: false, error: problem, errors: { trialDate: problem } };
    trialSessionLabel = trialLabel(options.classes.find((c) => c.id === v.sessions[0])!, v.trialDate);
  }

  const { planId, sessions } = normaliseSelection(v);
  const enrolledThisTerm = v.program === "camp" ? [] : (family.enrolledByTerm[term.name] ?? []);
  const existingSiblings = enrolledThisTerm.filter((id) => !v.children.some((c) => c.studentId === id)).length;
  const pricing = priceChildren(v.program, planId, v.children.length, existingSiblings, sessions.length, await getOneOffPrices());
  if (!pricing) return { ok: false, error: "Please choose a training plan." };

  const origin = await getOrigin();
  const groupRef = makeReference(term);
  const planName =
    plans.find((p) => p.id === planId)?.name ??
    (v.program === "trial" ? "Trial lesson" : v.program === "camp" ? `Holiday camp (${sessions.length} week${sessions.length === 1 ? "" : "s"})` : "Group training");
  const childNames = v.children.map((c) => own.get(c.studentId)!.full_name);

  // Card: create one Square checkout page for the whole family first.
  let checkout: { url: string; orderId: string } | null = null;
  if (v.paymentMethod === "card") {
    if (!isSquareConfigured) return { ok: false, error: "Card payments aren't available right now. Please choose another payment method." };
    if (!pricing.total) return { ok: false, error: "Card payment isn't available for this option. Please choose another payment method." };
    try {
      checkout = await createCheckout({
        reference: groupRef,
        name: `${term.name} – ${planName} – ${childNames.join(", ")}`,
        amountCents: pricing.total,
        buyerEmail: profile.email,
        redirectUrl: `${origin}/academy/enrol/complete?ref=${groupRef}`,
        note: `${groupRef} · ${childNames.join(", ")} · ${planName}`,
      });
    } catch (e) {
      console.error("[enrol] Square checkout failed:", describeSquareError(e));
      return { ok: false, error: "We couldn't start the card payment. Please try again, or choose bank transfer." };
    }
  }

  // Remember details for next time (parent profile and each child).
  await supabase
    .from("profiles")
    .update({ full_name: v.parent.name, phone: v.parent.mobile, emergency_contact: v.parent.emergency, suburb: v.parent.suburb })
    .eq("id", profile.id);
  await Promise.all(
    v.children.map((c) =>
      supabase
        .from("students")
        .update({ date_of_birth: c.dob, gender: c.gender || null, level: c.level, experience: c.experience, medical: c.medical })
        .eq("id", c.studentId),
    ),
  );

  const rows = v.children.map((c, i) => {
    const price = pricing.rows[i];
    return {
      reference: makeReference(term),
      group_ref: groupRef,
      user_id: profile.id,
      student_id: c.studentId,
      term: term.name,
      program: v.program,
      plan: planId,
      sessions,
      invited_by_coach: v.program === "advanced" ? v.invitedByCoach === "yes" : null,
      player_name: childNames[i],
      date_of_birth: c.dob,
      gender: c.gender || null,
      level: c.level,
      experience: c.experience,
      medical: c.medical,
      heard_from: v.heardFrom || null,
      parent_name: v.parent.name,
      mobile: v.parent.mobile,
      email: profile.email,
      emergency_contact: v.parent.emergency,
      suburb: v.parent.suburb,
      sibling_order: price.siblingOrder,
      price_cents: price.base,
      discount_cents: price.discount,
      total_cents: price.total,
      payment_method: v.paymentMethod,
      playon_voucher: v.voucher || null,
      files: checkout ? [] : v.files,
      square_order_id: checkout?.orderId ?? null,
    };
  });
  const { error } = await supabase.from("enrolment_applications").insert(rows);
  if (error) {
    console.error("[enrol] insert failed:", error.message);
    return { ok: false, error: "We couldn't save your enrolment. Please try again, or email us." };
  }
  revalidatePath("/portal", "layout");

  // Card: emails are sent once Square confirms the payment (see lib/enrolment/payments.ts).
  if (checkout) return { ok: true, reference: groupRef, totalCents: pricing.total, checkoutUrl: checkout.url };

  await sendEnrolmentReceived({
    reference: groupRef,
    parentEmail: profile.email,
    parentName: v.parent.name,
    players: rows.map((r) => ({ name: r.player_name, totalCents: r.total_cents, discountCents: r.discount_cents })),
    program: programs.find((p) => p.id === v.program)?.name ?? v.program,
    programId: v.program,
    plan: planName,
    termName: term.name,
    sessions: trialSessionLabel ? [trialSessionLabel] : sessions.map(sessionLabel),
    totalCents: pricing.total,
    paymentMethod: v.paymentMethod,
    origin,
  });

  return { ok: true, reference: groupRef, totalCents: pricing.total };
}
