"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { requireAdmin } from "@/lib/portal/auth";
import { getOrigin } from "@/lib/portal/origin";
import { sendBookingEmail } from "@/lib/email";
import { classLabel, type BookingClass } from "@/lib/booking/server";
import type { Booking, Plan, TermStatus } from "@/lib/booking/types";
import type { FormState } from "@/lib/portal/types";

const str = (fd: FormData, key: string) => String(fd.get(key) ?? "").trim();
const isDate = (v: string) => /^\d{4}-\d{2}-\d{2}$/.test(v);
const cents = (v: string) => {
  const n = Number.parseFloat(v);
  return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) : NaN;
};

function refresh() {
  revalidatePath("/portal", "layout");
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
  return {
    program: str(fd, "program") === "advanced" ? "advanced" : "kids",
    name: str(fd, "name").slice(0, 80),
    description: str(fd, "description").slice(0, 300) || null,
    price_cents: cents(str(fd, "price")),
    lessons: Number.parseInt(str(fd, "lessons"), 10),
    classes_per_week: perWeek === "" || perWeek === "flex" ? null : Number.parseInt(perWeek, 10),
    max_classes_per_week: maxWeek === "" ? null : Number.parseInt(maxWeek, 10),
    makeup_limit: Number.parseInt(str(fd, "makeup_limit") || "0", 10),
    sibling_discount: fd.get("sibling_discount") === "on",
    early_bird: fd.get("early_bird") === "on",
    is_main: fd.get("is_main") === "on",
    active: fd.get("active") === "on",
    sort_order: Number.parseInt(str(fd, "sort_order") || "0", 10),
  } satisfies Omit<Plan, "id" | "term_id">;
}

function validatePlan(p: ReturnType<typeof planFields>) {
  if (!p.name) return "Enter a plan name.";
  if (Number.isNaN(p.price_cents)) return "Enter a valid price.";
  if (!(p.lessons > 0)) return "Lessons must be at least 1.";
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
  if (!id) {
    const termId = str(fd, "term_id");
    const { data, error } = await supabase.from("plans").insert({ ...fields, term_id: termId }).select("id").single<{ id: string }>();
    if (error || !data) return { error: error?.message ?? "Couldn't add the plan." };
    await audit(admin.id, "plan.create", "plan", data.id, null, fields);
    refresh();
    return { success: `${fields.name} added.` };
  }
  const { data: before } = await supabase.from("plans").select("*").eq("id", id).single();
  const { error } = await supabase.from("plans").update(fields).eq("id", id);
  if (error) return { error: error.message };
  await audit(admin.id, "plan.update", "plan", id, before, fields);
  refresh();
  return { success: "Saved. Existing bookings keep the price they were booked at." };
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

  const emailParent = async (kind: "approved" | "rejected") =>
    sendBookingEmail({
      kind,
      to: b.profiles.email,
      parentName: b.profiles.full_name,
      childName: b.students.full_name,
      reference: b.reference,
      termName: b.terms.name,
      planName: b.plan_name,
      classes: b.enrolments.map((e) => classLabel(e.classes)),
      totalCents: b.total_cents,
      paymentMethod: b.payment_method,
      note,
      origin: await getOrigin(),
    });

  let patch: Partial<Booking> = {};
  let message = "Saved.";
  switch (action) {
    case "approve": {
      if (b.status === "waitlisted") return { error: "This booking is on the waiting list. Move it into the class first." };
      patch = { payment_status: "paid", paid_cents: b.total_cents, paid_at: new Date().toISOString(), status: b.status === "reserved" || b.status === "pending_payment" ? "confirmed" : b.status };
      message = "Payment approved and booking confirmed. The parent has been emailed.";
      break;
    }
    case "part_paid": {
      const amount = cents(str(fd, "amount"));
      if (Number.isNaN(amount) || amount <= 0 || amount >= b.total_cents) return { error: "Enter the amount received (less than the total)." };
      patch = { payment_status: "part_paid", paid_cents: amount };
      message = "Recorded as part paid.";
      break;
    }
    case "reject": {
      if (!note) return { error: "Add a note for the parent explaining what's needed." };
      patch = { payment_status: "pending" };
      message = "Payment marked as not verified. The parent has been emailed.";
      break;
    }
    case "refund": {
      if (!note) return { error: "A reason is required for refunds." };
      patch = { payment_status: "refunded" };
      message = "Recorded as refunded. Refund the money in Square or by bank transfer.";
      break;
    }
    case "cancel": {
      if (!note) return { error: "A reason is required to cancel a booking." };
      const { error } = await supabase.rpc("cancel_booking", { p_booking_id: id });
      if (error) return { error: error.message };
      await audit(admin.id, "booking.cancel", "booking", id, { status: b.status }, { status: "cancelled" }, note);
      refresh();
      return { success: "Booking cancelled and places released." };
    }
    case "place": {
      // Move a waiting-list booking into its classes if there is room now.
      for (const e of b.enrolments) {
        const { count } = await supabase.from("enrolments").select("id", { count: "exact", head: true }).eq("class_id", e.class_id).eq("status", "enrolled");
        if ((count ?? 0) >= e.classes.capacity) return { error: `${e.classes.name} is still full. Raise its capacity first, or cancel another booking.` };
      }
      const { error } = await supabase.from("enrolments").update({ status: "enrolled" }).eq("booking_id", id).eq("status", "waitlisted");
      if (error) return { error: error.message };
      patch = { status: "reserved" };
      message = "Moved into the class. Ask the parent to pay, then approve the payment.";
      break;
    }
    case "note":
      patch = {};
      break;
    default:
      return { error: "Unknown action." };
  }
  const notes = note && action === "note" ? [b.admin_notes, `${new Date().toLocaleDateString("en-AU")}: ${note}`].filter(Boolean).join("\n") : b.admin_notes;
  const { error } = await supabase.from("bookings").update({ ...patch, admin_notes: notes }).eq("id", id);
  if (error) return { error: error.message };
  await audit(admin.id, `booking.${action}`, "booking", id, { status: b.status, payment_status: b.payment_status, paid_cents: b.paid_cents }, patch, note);
  if (action === "approve") await emailParent("approved");
  if (action === "reject") await emailParent("rejected");
  refresh();
  return { success: action === "note" ? "Note added." : message };
}

// ---------------------------------------------------------------------------
// Families
// ---------------------------------------------------------------------------

export async function updateChildAdmin(_: FormState, fd: FormData): Promise<FormState> {
  const admin = await requireAdmin();
  const id = str(fd, "id");
  const order = str(fd, "sibling_order");
  const invited = fd.get("squad_invite") === "on";
  const reason = str(fd, "reason").slice(0, 500);
  const supabase = await createClient();
  const [{ data: before }, { data: invite }] = await Promise.all([
    supabase.from("students").select("sibling_order, level").eq("id", id).single<{ sibling_order: number | null; level: string | null }>(),
    supabase.from("squad_invites").select("student_id").eq("student_id", id).maybeSingle(),
  ]);
  if (!before) return { error: "Child not found." };
  const siblingOrder = order === "" ? null : Number.parseInt(order, 10);
  if (siblingOrder != null && !(siblingOrder >= 1 && siblingOrder <= 20)) return { error: "Family order must be between 1 and 20." };
  if (siblingOrder !== before.sibling_order && !reason) return { error: "Add a reason for changing the family order (it affects discounts)." };
  const { error } = await supabase.from("students").update({ sibling_order: siblingOrder }).eq("id", id);
  if (error) return { error: error.message };
  if (invited && !invite) await supabase.from("squad_invites").insert({ student_id: id, invited_by: admin.id });
  if (!invited && invite) await supabase.from("squad_invites").delete().eq("student_id", id);
  await audit(admin.id, "child.update", "student", id, { ...before, squad_invite: !!invite }, { sibling_order: siblingOrder, squad_invite: invited }, reason);
  refresh();
  return { success: "Saved." };
}
