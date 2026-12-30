"use server";

import { ensureProgramKey, getBookingPrograms } from "@/lib/booking/programs";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { requireAdmin } from "@/lib/portal/auth";
import { getOrigin } from "@/lib/portal/origin";
import { formatPrice } from "@/lib/portal/format";
import { sendBookingDeletedEmail, sendBookingEmail, sendSquadInviteEmail } from "@/lib/email";
import { sendPlacementEmails } from "@/lib/booking/placements";
import { classLabel, type BookingClass } from "@/lib/booking/server";
import { planPrograms, type Booking, type Plan, type TermStatus } from "@/lib/booking/types";
import type { FormState } from "@/lib/portal/types";
import { playerOptions } from "@/content/enrolment";

const str = (fd: FormData, key: string) => String(fd.get(key) ?? "").trim();
const isDate = (v: string) => /^\d{4}-\d{2}-\d{2}$/.test(v);
const cents = (v: string) => {
  const n = Number.parseFloat(v);
  return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) : NaN;
};

function refresh() {
  revalidatePath("/portal", "layout");
  // Public program pages show plans, prices and classes.
  revalidatePath("/academy", "layout");
}

async function audit(actorId: string, action: string, entity: string, entityId: string, before: unknown, after: unknown, reason?: string) {
  const supabase = await createClient();
  await supabase.from("audit_log").insert({ actor_id: actorId, action, entity, entity_id: entityId, before, after, reason: reason || null });
}

// ---------------------------------------------------------------------------
// Terms
// ---------------------------------------------------------------------------

export async function setTermStatus(_: FormState, fd: FormData): Promise<FormState> {
  const admin = await requireAdmin();
  const id = str(fd, "id");
  const status = str(fd, "status") as TermStatus;
  if (!["draft", "open", "closed", "archived"].includes(status)) return { error: "Invalid status." };
  const supabase = await createClient();
  const { data: before } = await supabase.from("terms").select("status").eq("id", id).single<{ status: TermStatus }>();
  if (status === "open") {
    const [{ count: plans }, { count: classes }] = await Promise.all([
      supabase.from("plans").select("id", { count: "exact", head: true }).eq("term_id", id).eq("active", true),
      supabase.from("classes").select("id", { count: "exact", head: true }).eq("term_id", id).eq("is_published", true),
    ]);
    if (!plans || !classes) return { error: "Add at least one active plan and one published class before opening this term." };
    // Only one term is open at a time.
    await supabase.from("terms").update({ status: "closed" }).eq("status", "open").neq("id", id);
  }
  const { error } = await supabase.from("terms").update({ status }).eq("id", id);
  if (error) return { error: error.message };
  await audit(admin.id, "term.status", "term", id, before, { status });
  refresh();
  return {
    success: { open: "Term is open. Parents can book now.", closed: "Enrolments closed. Existing bookings are unchanged.", draft: "Term moved back to draft.", archived: "Term archived." }[status],
  };
}

export async function saveTermSettings(_: FormState, fd: FormData): Promise<FormState> {
  const admin = await requireAdmin();
  const id = str(fd, "id");
  const fields = {
    name: str(fd, "name").slice(0, 80),
    starts_on: str(fd, "starts_on"),
    ends_on: str(fd, "ends_on"),
    early_bird_cents: cents(str(fd, "early_bird")),
    early_bird_deadline: str(fd, "early_bird_deadline") || null,
    sibling2_cents: cents(str(fd, "sibling2")),
    sibling3_cents: cents(str(fd, "sibling3")),
    cancel_notice_hours: Number(str(fd, "cancel_notice_hours") || 24),
  };
  if (!fields.name) return { error: "Enter a term name." };
  if (!isDate(fields.starts_on) || !isDate(fields.ends_on) || fields.ends_on < fields.starts_on) return { error: "Enter valid start and end dates." };
  if (fields.early_bird_deadline && !isDate(fields.early_bird_deadline)) return { error: "Enter a valid early bird deadline." };
  if ([fields.early_bird_cents, fields.sibling2_cents, fields.sibling3_cents].some((n) => Number.isNaN(n))) return { error: "Enter valid discount amounts." };
  if (!Number.isInteger(fields.cancel_notice_hours) || fields.cancel_notice_hours < 0 || fields.cancel_notice_hours > 336) return { error: "Cancellation notice must be a whole number of hours between 0 and 336 (2 weeks)." };
  const supabase = await createClient();
  const { data: before } = await supabase.from("terms").select("*").eq("id", id).single();
  const { error } = await supabase.from("terms").update(fields).eq("id", id);
  if (error) return { error: error.message };
  await audit(admin.id, "term.update", "term", id, before, fields);
  refresh();
  return { success: "Term saved." };
}

/** New draft term copying another term's plans and classes (capacity, levels, times). */
export async function duplicateTerm(_: FormState, fd: FormData): Promise<FormState> {
  const admin = await requireAdmin();
  const sourceId = str(fd, "source_id");
  const name = str(fd, "name").slice(0, 80);
  const starts = str(fd, "starts_on");
  const ends = str(fd, "ends_on");
  if (!name) return { error: "Enter a name for the new term." };
  if (!isDate(starts) || !isDate(ends) || ends < starts) return { error: "Enter valid start and end dates." };
  const supabase = await createClient();
  const { data: source } = await supabase.from("terms").select("*").eq("id", sourceId).single();
  if (!source) return { error: "Term not found." };
  const { data: term, error } = await supabase
    .from("terms")
    .insert({ name, starts_on: starts, ends_on: ends, status: "draft", early_bird_cents: source.early_bird_cents, sibling2_cents: source.sibling2_cents, sibling3_cents: source.sibling3_cents, cancel_notice_hours: source.cancel_notice_hours ?? 24 })
    .select("id")
    .single<{ id: string }>();
  if (error || !term) return { error: error?.message ?? "Couldn't create the term." };
  const [{ data: plans }, { data: classes }] = await Promise.all([
    supabase.from("plans").select("*").eq("term_id", sourceId),
    supabase.from("classes").select("*").eq("term_id", sourceId),
  ]);
  const strip = <T extends Record<string, unknown>>(rows: T[] | null) =>
    (rows ?? []).map((r) => {
      const copy: Record<string, unknown> = { ...r, term_id: term.id };
      delete copy.id;
      delete copy.created_at;
      delete copy.updated_at;
      return copy;
    });
  if (plans?.length) await supabase.from("plans").insert(strip(plans));
  if (classes?.length) await supabase.from("classes").insert(strip(classes));
  await audit(admin.id, "term.duplicate", "term", term.id, { source: sourceId }, { name, starts, ends });
  refresh();
  redirect(`/portal/admin?term=${term.id}`);
}

// ---------------------------------------------------------------------------
// Plans
// ---------------------------------------------------------------------------

function planFields(fd: FormData) {
  const perWeek = str(fd, "classes_per_week");
  const maxWeek = str(fd, "max_classes_per_week");
  const lessons = Number.parseInt(str(fd, "lessons"), 10);
  // Per class: the term price is the price per class × classes in the term (the database recalculates it too).
  const perClass = str(fd, "pricing") === "per_class" ? cents(str(fd, "price_per_class")) : null;
  return {
    // Ticked programs, in the order shown; the first is also stored as plans.program.
    programs: [...new Set(fd.getAll("programs").map((v) => String(v).trim()).filter(Boolean))],
    program: String(fd.getAll("programs")[0] ?? "").trim(),
    name: str(fd, "name").slice(0, 80),
    description: str(fd, "description").slice(0, 300) || null,
    price_per_class_cents: perClass,
    price_cents: perClass != null ? perClass * lessons : cents(str(fd, "price")),
    lessons,
    classes_per_week: perWeek === "" || perWeek === "flex" ? null : Number.parseInt(perWeek, 10),
    max_classes_per_week: maxWeek === "" ? null : Number.parseInt(maxWeek, 10),
    makeup_limit: Number.parseInt(str(fd, "makeup_limit") || "0", 10),
    sibling_discount: fd.get("sibling_discount") === "on",
    early_bird: fd.get("early_bird") === "on",
    is_main: fd.get("is_main") === "on",
    active: fd.get("active") === "on",
    sort_order: Number.parseInt(str(fd, "sort_order") || "0", 10),
  } satisfies Omit<Plan, "id" | "term_id"> & { programs: string[] };
}

/** Plain-words error when the per-class pricing migration hasn't been run yet. */
function planError(message?: string) {
  if (!message) return undefined;
  return /price_per_class_cents/.test(message) ? "Per-class pricing needs migration 0015. Run supabase/migrations/0015_plan_price_per_class.sql in Supabase, then save again." : message;
}

function validatePlan(p: ReturnType<typeof planFields>) {
  if (!p.name) return "Enter a plan name.";
  if (!p.programs.length) return "Tick at least one program for this plan.";
  if (!(p.lessons > 0 && p.lessons <= 200)) return "Classes in the term must be between 1 and 200.";
  if (p.price_per_class_cents != null && Number.isNaN(p.price_per_class_cents)) return "Enter a valid price per class.";
  if (Number.isNaN(p.price_cents)) return "Enter a valid price.";
  if (p.classes_per_week != null && !(p.classes_per_week >= 1 && p.classes_per_week <= 14)) return "Classes a week must be between 1 and 14.";
  if (p.classes_per_week == null && !(p.max_classes_per_week != null && p.max_classes_per_week >= 1 && p.max_classes_per_week <= 14)) return "Flexible plans need a maximum number of classes a week (1–14).";
  if (!(p.makeup_limit >= 0 && p.makeup_limit <= 10)) return "Make-ups must be between 0 and 10.";
  return null;
}

export async function savePlan(_: FormState, fd: FormData): Promise<FormState> {
  const admin = await requireAdmin();
  const id = str(fd, "id");
  const fields = planFields(fd);
  const invalid = validatePlan(fields);
  if (invalid) return { error: invalid };
  const supabase = await createClient();
  const programs = await getBookingPrograms(supabase);
  const { data: current } = id ? await supabase.from("plans").select("*").eq("id", id).maybeSingle<Plan>() : { data: null };
  const kept = current ? planPrograms(current) : [];
  for (const key of fields.programs) {
    if (!programs.some((p) => p.key === key)) {
      // A program that was deleted can stay on a plan that already had it.
      if (!kept.includes(key)) return { error: "Choose programs from the list. Programs are added in Admin → Programs." };
    } else {
      const keyError = await ensureProgramKey(supabase, key);
      if (keyError) return { error: keyError };
    }
  }
  // Before migration 0022 a plan has a single program.
  const missingColumn = (m?: string) => !!m && /programs/.test(m) && /column|schema cache/.test(m);
  const legacy = () => {
    const { programs: _all, ...rest } = fields;
    void _all;
    return rest;
  };
  const multiError = "To give a plan more than one program, run supabase/migrations/0022_plan_multiple_programs.sql in Supabase first, then save again.";
  if (!id) {
    const termId = str(fd, "term_id");
    let { data, error } = await supabase.from("plans").insert({ ...fields, term_id: termId }).select("id").single<{ id: string }>();
    if (missingColumn(error?.message)) {
      if (fields.programs.length > 1) return { error: multiError };
      ({ data, error } = await supabase.from("plans").insert({ ...legacy(), term_id: termId }).select("id").single<{ id: string }>());
    }
    if (error || !data) return { error: planError(error?.message) ?? "Couldn't add the plan." };
    await audit(admin.id, "plan.create", "plan", data.id, null, fields);
    refresh();
    return { success: `${fields.name} added.` };
  }
  let { error } = await supabase.from("plans").update(fields).eq("id", id);
  if (missingColumn(error?.message)) {
    if (fields.programs.length > 1) return { error: multiError };
    ({ error } = await supabase.from("plans").update(legacy()).eq("id", id));
  }
  if (error) return { error: planError(error.message) };
  await audit(admin.id, "plan.update", "plan", id, current, fields);
  refresh();
  return { success: "Saved. Existing bookings keep the price they were booked at." };
}

export async function deletePlan(_: FormState, fd: FormData): Promise<FormState> {
  const admin = await requireAdmin();
  const id = str(fd, "id");
  const supabase = await createClient();
  const { data: plan } = await supabase.from("plans").select("*").eq("id", id).maybeSingle<Plan>();
  if (!plan) return { error: "That plan no longer exists." };
  // Live bookings still use the plan for upgrades and make-ups; cancelled and expired ones only keep its name and price.
  const { count, error: countError } = await supabase
    .from("bookings")
    .select("id", { count: "exact", head: true })
    .eq("plan_id", id)
    .not("status", "in", "(cancelled,expired)");
  if (countError) return { error: countError.message };
  if (count)
    return {
      error: `${plan.name} has ${count} booking${count === 1 ? "" : "s"} on it, so it can't be deleted. Untick "Offered to parents" to hide it instead, or delete those bookings in Bookings first.`,
    };
  const { error } = await supabase.from("plans").delete().eq("id", id);
  if (error) return { error: error.message };
  await audit(admin.id, "plan.delete", "plan", id, plan, null);
  refresh();
  return { success: `${plan.name} deleted.` };
}

// ---------------------------------------------------------------------------
// Bookings
// ---------------------------------------------------------------------------

type BookingJoined = Booking & {
  students: { full_name: string };
  profiles: { full_name: string; email: string };
  terms: { name: string };
  enrolments: { id: string; status: string; class_id: string; classes: BookingClass & { capacity: number } }[];
};

export async function updateBooking(_: FormState, fd: FormData): Promise<FormState> {
  const admin = await requireAdmin();
  const id = str(fd, "id");
  const action = str(fd, "action");
  const note = str(fd, "note").slice(0, 500);
  const supabase = await createClient();
  const { data: b } = await supabase
    .from("bookings")
    .select("*, students(full_name), profiles(full_name, email), terms(name), enrolments(id, status, class_id, classes(id, name, level, day_of_week, start_time, end_time, capacity))")
    .eq("id", id)
    .single<BookingJoined>();
  if (!b) return { error: "Booking not found." };

  let patch: Partial<Booking> = {};
  let message = "Saved.";
  let email: { kind: "approved" | "part_paid"; note?: string } | null = null;
  switch (action) {
    case "approve": {
      // The amount received must be recorded. The full amount confirms the booking; less is part paid.
      if (b.status === "waitlisted") return { error: "This booking is on the waiting list. Move it into the class first." };
      const amount = cents(str(fd, "amount"));
      if (Number.isNaN(amount) || amount <= 0) return { error: "Enter the amount received." };
      const paid = b.paid_cents + amount;
      if (paid >= b.total_cents) {
        patch = { payment_status: "paid", paid_cents: paid, paid_at: new Date().toISOString(), status: b.status === "reserved" || b.status === "pending_payment" ? "confirmed" : b.status };
        message = `Recorded ${formatPrice(amount)}. Payment approved and booking confirmed.`;
        email = { kind: "approved" };
      } else {
        patch = { payment_status: "part_paid", paid_cents: paid };
        message = `Recorded ${formatPrice(amount)}. ${formatPrice(b.total_cents - paid)} still owing.`;
        email = { kind: "part_paid", note: `Received ${formatPrice(amount)}; ${formatPrice(b.total_cents - paid)} still owing.` };
      }
      break;
    }
    case "place": {
      // Move a waiting-list booking into its classes if there is room now.
      for (const e of b.enrolments) {
        const { count } = await supabase.from("enrolments").select("id", { count: "exact", head: true }).eq("class_id", e.class_id).eq("status", "enrolled");
        if ((count ?? 0) >= e.classes.capacity) return { error: `${e.classes.name} is still full. Raise its capacity first.` };
      }
      const { error } = await supabase.from("enrolments").update({ status: "enrolled" }).eq("booking_id", id).eq("status", "waitlisted");
      if (error) return { error: error.message };
      patch = { status: "reserved" };
      message = "Moved into the class. Ask the parent to pay, then record the payment.";
      break;
    }
    case "note": {
      // Notes are kept on the child's profile (staff only), linked to this booking.
      if (!note) return { error: "Write a note first." };
      const { error } = await supabase.from("student_notes").insert({ student_id: b.student_id, booking_id: b.id, body: note });
      if (error) return { error: error.message };
      refresh();
      return { success: `Note saved to ${b.students.full_name}'s profile.` };
    }
    default:
      return { error: "Unknown action." };
  }
  const { error } = await supabase.from("bookings").update(patch).eq("id", id);
  if (error) return { error: error.message };
  await audit(admin.id, `booking.${action}`, "booking", id, { status: b.status, payment_status: b.payment_status, paid_cents: b.paid_cents }, patch);
  if (email) {
    const sent = await sendBookingEmail({
      kind: email.kind,
      note: email.note,
      to: b.profiles.email,
      parentName: b.profiles.full_name,
      childName: b.students.full_name,
      reference: b.reference,
      termName: b.terms.name,
      planName: b.plan_name,
      classes: b.enrolments.map((e) => classLabel(e.classes)),
      totalCents: b.total_cents,
      paymentMethod: b.payment_method,
      origin: await getOrigin(),
    });
    message += sent.sent ? ` A confirmation email was sent to ${b.profiles.email}.` : ` The confirmation email was NOT sent: ${sent.reason}.`;
  }
  refresh();
  return { success: message };
}

/** Staff note on a child's profile (from the Families page). */
export async function addStudentNote(_: FormState, fd: FormData): Promise<FormState> {
  await requireAdmin();
  const body = str(fd, "note").slice(0, 2000);
  if (!body) return { error: "Write a note first." };
  const supabase = await createClient();
  const { error } = await supabase.from("student_notes").insert({ student_id: str(fd, "student_id"), body });
  if (error) return { error: error.message };
  refresh();
  return { success: "Note saved." };
}

// ---------------------------------------------------------------------------
// Families
// ---------------------------------------------------------------------------

export async function updateChildAdmin(_: FormState, fd: FormData): Promise<FormState> {
  const admin = await requireAdmin();
  const id = str(fd, "id");
  const invited = fd.get("squad_invite") === "on";
  const level = str(fd, "level");
  const consentValue = str(fd, "photo_consent");
  const consent = consentValue === "yes" ? true : consentValue === "no" ? false : null;
  if (!playerOptions.level.includes(level)) return { error: "Choose a level." };
  const supabase = await createClient();
  const [{ data: before }, { data: invite }] = await Promise.all([
    supabase.from("students").select("level, photo_consent").eq("id", id).maybeSingle<{ level: string | null; photo_consent: boolean | null }>(),
    supabase.from("squad_invites").select("student_id").eq("student_id", id).maybeSingle(),
  ]);
  if (!before) return { error: "Child not found." };
  const changed = level !== before.level || consent !== before.photo_consent;
  if (changed) {
    const { error } = await supabase.from("students").update({ level, photo_consent: consent }).eq("id", id);
    if (error) return { error: error.message };
  }
  // A new invite emails the parent so they can book the Advanced Squad straight away.
  let inviteNote = "";
  if (invited && !invite) {
    const { error: inviteError } = await supabase.from("squad_invites").insert({ student_id: id, invited_by: admin.id });
    if (inviteError) return { error: inviteError.message };
    const { data: player } = await supabase
      .from("students")
      .select("full_name, profiles(full_name, email)")
      .eq("id", id)
      .maybeSingle<{ full_name: string; profiles: { full_name: string; email: string } | null }>();
    if (player?.profiles?.email) {
      const sent = await sendSquadInviteEmail({
        to: player.profiles.email,
        parentName: player.profiles.full_name,
        playerName: player.full_name,
        bookUrl: `${await getOrigin()}/portal/book?child=${id}&program=advanced`,
      });
      inviteNote = sent.sent ? ` Invite email sent to ${player.profiles.email}.` : ` The invite is saved, but the email wasn't sent (${sent.reason}).`;
    }
  }
  if (!invited && invite) await supabase.from("squad_invites").delete().eq("student_id", id);
  if (invited !== !!invite || changed)
    await audit(admin.id, "child.update", "student", id, { ...before, squad_invite: !!invite }, { level, photo_consent: consent, squad_invite: invited });
  refresh();
  return { success: `Saved.${inviteNote}` };
}

// ---------------------------------------------------------------------------
// Trial lesson and holiday camp prices (migration 0016)
// ---------------------------------------------------------------------------

export async function saveOneOffPrices(_: FormState, fd: FormData): Promise<FormState> {
  const admin = await requireAdmin();
  // Empty = to be confirmed (parents see TBC).
  const read = (key: string) => (str(fd, key) === "" ? null : cents(str(fd, key)));
  const fields = { trial_price_cents: read("trial_price"), camp_week_price_cents: read("camp_week_price"), updated_at: new Date().toISOString() };
  if (Number.isNaN(fields.trial_price_cents) || Number.isNaN(fields.camp_week_price_cents)) return { error: "Enter prices as numbers, or leave them empty." };
  const supabase = await createClient();
  const { data: before } = await supabase.from("academy_settings").select("*").eq("id", true).maybeSingle();
  const { error } = await supabase.from("academy_settings").upsert({ id: true, ...fields });
  if (error) return { error: /academy_settings/.test(error.message) ? "Run supabase/migrations/0016_trial_camp_prices.sql in Supabase first, then save again." : error.message };
  await audit(admin.id, "settings.prices", "settings", "academy", before, fields);
  revalidatePath("/portal/camps");
  revalidatePath("/academy/enrol");
  refresh();
  return { success: "Saved. New trial and camp bookings use these prices." };
}

/**
 * Deletes a booking (migration 0019). The note is required and emailed to the parent.
 * Its classes, make-ups and credits are removed with it, and freed places go to the waiting list.
 */
export async function deleteBooking(_: FormState, fd: FormData): Promise<FormState> {
  const admin = await requireAdmin();
  const id = str(fd, "id");
  const note = str(fd, "note").slice(0, 1000);
  if (note.length < 3) return { error: "Write a note for the parent. It's included in the email." };
  const supabase = await createClient();
  const { data: b } = await supabase
    .from("bookings")
    .select("*, students(full_name), profiles(full_name, email), terms(name), enrolments(id, status, class_id, classes(id, name, level, day_of_week, start_time, end_time, capacity))")
    .eq("id", id)
    .single<BookingJoined>();
  if (!b) return { error: "Booking not found." };

  // Without the 0019 policy the delete matches no rows, so check what was deleted.
  const { data: gone, error } = await supabase.from("bookings").delete().eq("id", id).select("id");
  if (error) return { error: error.message };
  if (!gone?.length) return { error: "The booking wasn't deleted. Run supabase/migrations/0019_admin_delete_bookings.sql in Supabase, then try again." };

  await audit(
    admin.id,
    "booking.deleted",
    "booking",
    id,
    { reference: b.reference, child: b.students.full_name, parent: b.profiles.email, term: b.terms.name, plan: b.plan_name, status: b.status, payment_status: b.payment_status, total_cents: b.total_cents, paid_cents: b.paid_cents, classes: b.enrolments.map((e) => classLabel(e.classes)) },
    null,
    note,
  );
  const origin = await getOrigin();
  await sendPlacementEmails(origin);
  const sent = await sendBookingDeletedEmail({
    to: b.profiles.email,
    parentName: b.profiles.full_name,
    childName: b.students.full_name,
    reference: b.reference,
    termName: b.terms.name,
    planName: b.plan_name,
    note,
    origin,
  });
  refresh();
  const q = new URLSearchParams({ term: b.term_id, show: "all", deleted: b.reference, email: sent.sent ? "sent" : "failed", to: b.profiles.email });
  if (!sent.sent) q.set("reason", sent.reason.slice(0, 200));
  redirect(`/portal/admin/bookings?${q}`);
}

// ---------------------------------------------------------------------------
// Court hire rates (migration 0021)
// ---------------------------------------------------------------------------

export async function saveCourtRates(_: FormState, fd: FormData): Promise<FormState> {
  const admin = await requireAdmin();
  const labels = fd.getAll("label").map((v) => String(v).trim());
  const prices = fd.getAll("price").map((v) => String(v).trim());
  const notes = fd.getAll("note").map((v) => String(v).trim());
  const rates: { label: string; price_cents: number; note: string }[] = [];
  for (let i = 0; i < labels.length; i++) {
    // A row with no name and no price is an empty slot.
    if (!labels[i] && !prices[i]) continue;
    if (!labels[i]) return { error: `Row ${i + 1}: enter a name, e.g. Off-peak.` };
    const c = prices[i] ? cents(prices[i]) : Number.NaN;
    if (Number.isNaN(c) || c < 0) return { error: `${labels[i]}: enter the price per court per hour, e.g. 15.` };
    if (labels[i].length > 40 || (notes[i] ?? "").length > 80) return { error: `${labels[i]}: keep the name under 40 characters and the times under 80.` };
    rates.push({ label: labels[i], price_cents: c, note: notes[i] ?? "" });
  }
  if (!rates.length) return { error: "Add at least one rate." };
  const supabase = await createClient();
  const { data: before } = await supabase.from("academy_settings").select("court_rates").eq("id", true).maybeSingle();
  const { error } = await supabase.from("academy_settings").upsert({ id: true, court_rates: rates, updated_at: new Date().toISOString() });
  if (error) return { error: /court_rates|academy_settings/.test(error.message) ? "Run supabase/migrations/0021_court_rates.sql in Supabase first, then save again." : error.message };
  await audit(admin.id, "settings.court_rates", "settings", "academy", before, { court_rates: rates });
  revalidatePath("/", "layout");
  return { success: "Saved. The Court hire page shows the new prices." };
}
