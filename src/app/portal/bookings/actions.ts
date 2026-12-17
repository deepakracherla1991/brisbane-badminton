"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient, isAdminClientConfigured } from "@/lib/supabase/admin";
import { requireUser } from "@/lib/portal/auth";
import { getOrigin } from "@/lib/portal/origin";
import { createCheckout, describeSquareError, isSquareConfigured } from "@/lib/square";
import { sendBookingChangeEmail, sendBookingEmail } from "@/lib/email";
import { classLabel, confirmBookingPayment, type BookingClass } from "@/lib/booking/server";
import { formatPrice, formatTime } from "@/lib/portal/format";
import { shortDate, type Booking } from "@/lib/booking/types";
import type { FormState } from "@/lib/portal/types";

const uuid = /^[0-9a-f-]{36}$/i;
const isoDate = /^\d{4}-\d{2}-\d{2}$/;

type Loaded = Booking & { students: { full_name: string }; terms: { name: string }; enrolments: { status: string; classes: BookingClass }[] };

async function loadBooking(id: string) {
  const supabase = await createClient();
  const { data } = await supabase
    .from("bookings")
    .select("*, students(full_name), terms(name), enrolments(status, classes(id, name, level, day_of_week, start_time, end_time))")
    .eq("id", id)
    .maybeSingle<Loaded>();
  return data;
}

/** Starts a Square checkout for whatever is still owing on a booking. Returns the checkout URL. */
async function startBalanceCheckout(b: Loaded, email: string) {
  const due = b.total_cents - b.paid_cents;
  const origin = await getOrigin();
  const checkout = await createCheckout({
    reference: b.reference,
    name: `${b.terms.name} – ${b.plan_name} – ${b.students.full_name}${b.paid_cents > 0 ? " (balance)" : ""}`,
    amountCents: due,
    buyerEmail: email,
    redirectUrl: `${origin}/portal/book/complete?ref=${b.reference}`,
    note: `${b.reference} · ${b.students.full_name} · ${b.plan_name}${b.paid_cents > 0 ? ` · balance ${formatPrice(due)}` : ""}`,
  });
  const { error } = await createAdminClient().from("bookings").update({ square_order_id: checkout.orderId }).eq("id", b.id);
  if (error) throw new Error(error.message);
  return checkout.url;
}

export type UpgradeInput = {
  bookingId: string;
  planId: string;
  addClassIds: string[];
  paymentMethod: Booking["payment_method"];
  voucher: string;
  files: string[];
  agree: boolean;
};

export type UpgradeResult = { ok: true; dueCents: number; checkoutUrl?: string; message: string } | { ok: false; error: string };

/** Upgrades a booking to a bigger plan (keeping its classes, adding more) and takes payment for the difference. */
export async function upgradeBooking(input: UpgradeInput): Promise<UpgradeResult> {
  const profile = await requireUser("/portal");
  if (!input.agree) return { ok: false, error: "Please read and accept the important notes." };
  if (!uuid.test(input.bookingId) || !uuid.test(input.planId) || !Array.isArray(input.addClassIds) || !input.addClassIds.every((c) => uuid.test(c))) {
    return { ok: false, error: "Something's not right. Please reload the page and try again." };
  }
  const card = input.paymentMethod === "card";
  if (card && !(isSquareConfigured && isAdminClientConfigured)) return { ok: false, error: "Card payments aren't available yet. Please choose bank transfer or PlayOn." };

  const supabase = await createClient();
  const { data, error } = await supabase
    .rpc("upgrade_booking", {
      p_booking_id: input.bookingId,
      p_plan_id: input.planId,
      p_add_class_ids: input.addClassIds,
      p_payment_method: input.paymentMethod,
      p_voucher: input.voucher?.slice(0, 60) || null,
      p_files: card ? [] : (input.files ?? []).slice(0, 5),
    })
    .single<{ booking_id: string; due_cents: number }>();
  if (error || !data) return { ok: false, error: error?.message ?? "Couldn't upgrade the booking. Please try again." };
  revalidatePath("/portal", "layout");

  const b = await loadBooking(input.bookingId);
  if (!b) return { ok: true, dueCents: data.due_cents, message: "Booking upgraded." };
  const due = data.due_cents;

  if (card && due > 0) {
    try {
      const url = await startBalanceCheckout(b, profile.email);
      return { ok: true, dueCents: due, checkoutUrl: url, message: "Taking you to card payment…" };
    } catch (e) {
      console.error(`[square] Upgrade checkout for ${b.reference} failed: ${describeSquareError(e)}`);
      return { ok: true, dueCents: due, message: `Upgraded to the ${b.plan_name}, but we couldn't start the card payment. Use "Pay ${formatPrice(due)} by card" to try again.` };
    }
  }

  const origin = await getOrigin();
  await sendBookingEmail({
    kind: "upgraded",
    to: profile.email,
    parentName: profile.full_name,
    childName: b.students.full_name,
    reference: b.reference,
    termName: b.terms.name,
    planName: b.plan_name,
    classes: b.enrolments.filter((e) => e.status === "enrolled").map((e) => classLabel(e.classes)),
    totalCents: b.total_cents,
    paymentMethod: input.paymentMethod,
    note: due > 0 ? `We're checking your payment of ${formatPrice(due)} for the difference.` : "There's nothing extra to pay.",
    origin,
  });
  return { ok: true, dueCents: due, message: `Upgraded to the ${b.plan_name}.${due > 0 ? ` We'll confirm once we've checked your ${formatPrice(due)} payment.` : ""}` };
}

/** Pays whatever is owing on a booking (e.g. after an upgrade) by card. */
export async function payBalance(_: FormState, fd: FormData): Promise<FormState> {
  const profile = await requireUser("/portal");
  if (!(isSquareConfigured && isAdminClientConfigured)) return { error: "Card payments aren't available right now." };
  const b = await loadBooking(String(fd.get("id") ?? ""));
  if (!b || b.parent_id !== profile.id) return { error: "Booking not found." };
  if (!["reserved", "confirmed"].includes(b.status) || b.payment_status !== "pending" || b.total_cents <= b.paid_cents) return { error: "There's nothing to pay on this booking." };
  let url: string;
  try {
    url = await startBalanceCheckout(b, profile.email);
  } catch (e) {
    console.error(`[square] Balance checkout for ${b.reference} failed: ${describeSquareError(e)}`);
    return { error: "We couldn't start the card payment. Please try again." };
  }
  redirect(url);
}

/** "Mon 3 Feb · 5:00pm · Monday Multi-Level" for a class on a date. */
async function sessionLabel(classId: string, date: string) {
  const supabase = await createClient();
  const { data: c } = await supabase.from("classes").select("name, start_time").eq("id", classId).maybeSingle<{ name: string; start_time: string }>();
  return [shortDate(date), c ? formatTime(c.start_time) : null, c?.name].filter(Boolean).join(" · ");
}

/** Emails the parent and the academy about a change; never blocks the change itself. */
async function notifyChange(kind: "class_cancelled" | "makeup_booked" | "makeup_cancelled", bookingId: string, session: string) {
  try {
    const profile = await requireUser("/portal");
    const b = await loadBooking(bookingId);
    if (!b) return;
    await sendBookingChangeEmail({ kind, to: profile.email, parentName: profile.full_name, childName: b.students.full_name, reference: b.reference, session, bookingId, origin: await getOrigin() });
  } catch (e) {
    console.error("[email] Booking change notification failed:", e);
  }
}

type CreditRow = { id: string; booking_id: string; makeup_class_id: string | null; makeup_on: string | null };

/** Cancels one session of a booked class for a class credit. */
export async function cancelSession(_: FormState, fd: FormData): Promise<FormState> {
  await requireUser("/portal");
  const date = String(fd.get("date") ?? "");
  const bookingId = String(fd.get("booking_id") ?? "");
  const classId = String(fd.get("class_id") ?? "");
  if (!isoDate.test(date)) return { error: "Choose a date." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("cancel_class_session", { p_booking_id: bookingId, p_class_id: classId, p_date: date });
  if (error) return { error: error.message };
  await notifyChange("class_cancelled", bookingId, await sessionLabel(classId, date));
  revalidatePath("/portal", "layout");
  return { success: "Class cancelled. You have a class credit to book a make-up." };
}

/** Uses a class credit to book a make-up session. The session is sent as "<class id>|<date>". */
export async function bookMakeup(_: FormState, fd: FormData): Promise<FormState> {
  await requireUser("/portal");
  const [classId, date] = String(fd.get("session") ?? "").split("|");
  if (!uuid.test(classId ?? "") || !isoDate.test(date ?? "")) return { error: "Choose a session." };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("book_makeup", { p_credit_id: String(fd.get("credit_id") ?? ""), p_class_id: classId, p_date: date }).single<CreditRow>();
  if (error || !data) return { error: error?.message ?? "Couldn't book the make-up." };
  await notifyChange("makeup_booked", data.booking_id, await sessionLabel(classId, date));
  revalidatePath("/portal", "layout");
  return { success: "Make-up booked." };
}

/** Cancels a booked make-up; the credit can be used again. */
export async function cancelMakeup(_: FormState, fd: FormData): Promise<FormState> {
  await requireUser("/portal");
  const creditId = String(fd.get("credit_id") ?? "");
  const supabase = await createClient();
  const { data: before } = await supabase.from("class_credits").select("id, booking_id, makeup_class_id, makeup_on").eq("id", creditId).maybeSingle<CreditRow>();
  const { error } = await supabase.rpc("cancel_makeup", { p_credit_id: creditId });
  if (error) return { error: error.message };
  if (before?.makeup_class_id && before.makeup_on) await notifyChange("makeup_cancelled", before.booking_id, await sessionLabel(before.makeup_class_id, before.makeup_on));
  revalidatePath("/portal", "layout");
  return { success: "Make-up cancelled. Your credit is available again." };
}

// ---------------------------------------------------------------------------
// Card bookings whose checkout wasn't finished ("Awaiting payment")
// ---------------------------------------------------------------------------

/** Loads the parent's unfinished card booking, and checks with Square that the earlier checkout wasn't paid. */
async function unfinishedCardBooking(id: string) {
  const profile = await requireUser("/portal");
  const b = await loadBooking(id);
  if (!b || b.parent_id !== profile.id) return { error: "Booking not found." } as const;
  if (b.status !== "pending_payment" || !["pending", "failed"].includes(b.payment_status)) return { error: "This booking isn't waiting for a card payment. Refresh the page to see its status." } as const;
  if (b.square_order_id && isSquareConfigured && isAdminClientConfigured) {
    const r = await confirmBookingPayment({ reference: b.reference }, await getOrigin());
    if (r.state === "paid") {
      revalidatePath("/portal", "layout");
      return { paid: true, message: "Good news: your earlier card payment went through, so you're booked in. A confirmation email is on its way." } as const;
    }
    if (r.state === "error") return { error: "We couldn't check your earlier payment with Square. Please try again in a minute." } as const;
  }
  return { b, profile } as const;
}

/** Starts a fresh card checkout for an unfinished card booking. */
export async function resumeCardPayment(_: FormState, fd: FormData): Promise<FormState> {
  if (!(isSquareConfigured && isAdminClientConfigured)) return { error: "Card payments aren't available right now. Cancel this booking and book again with bank transfer, or contact us." };
  const found = await unfinishedCardBooking(String(fd.get("id") ?? ""));
  if ("error" in found) return { error: found.error };
  if ("paid" in found) return { success: found.message };
  const { b, profile } = found;
  if (!b.enrolments.some((e) => e.status === "enrolled")) return { error: "The places for this booking are no longer held. Please cancel it and book again." };
  let url: string;
  try {
    const origin = await getOrigin();
    const checkout = await createCheckout({
      reference: b.reference,
      name: `${b.terms.name} – ${b.plan_name} – ${b.students.full_name}`,
      amountCents: b.total_cents - b.paid_cents,
      buyerEmail: profile.email,
      redirectUrl: `${origin}/portal/book/complete?ref=${b.reference}`,
      note: `${b.reference} · ${b.students.full_name} · ${b.plan_name}`,
      attempt: Date.now().toString(36),
    });
    // Point the booking at the new order and restart the 30-minute hold, so the places stay held while they pay.
    const { error } = await createAdminClient()
      .from("bookings")
      .update({ square_order_id: checkout.orderId, payment_status: "pending", created_at: new Date().toISOString() })
      .eq("id", b.id)
      .eq("status", "pending_payment");
    if (error) throw new Error(error.message);
    url = checkout.url;
  } catch (e) {
    console.error(`[square] Retry checkout for ${b.reference} failed: ${describeSquareError(e)}`);
    return { error: "We couldn't start the card payment. Please try again, or cancel this booking and book again with bank transfer." };
  }
  redirect(url);
}

/** Cancels an unfinished card booking (nothing was paid) so the parent can book again. */
export async function cancelUnpaidBooking(_: FormState, fd: FormData): Promise<FormState> {
  const found = await unfinishedCardBooking(String(fd.get("id") ?? ""));
  if ("error" in found) return { error: found.error };
  if ("paid" in found) return { success: found.message };
  const supabase = await createClient();
  const { error } = await supabase.rpc("cancel_booking", { p_booking_id: found.b.id });
  if (error) return { error: error.message };
  revalidatePath("/portal", "layout");
  redirect("/portal/book");
}
