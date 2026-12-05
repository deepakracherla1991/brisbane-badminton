"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient, isAdminClientConfigured } from "@/lib/supabase/admin";
import { requireUser } from "@/lib/portal/auth";
import { getOrigin } from "@/lib/portal/origin";
import { createCheckout, describeSquareError, isSquareConfigured } from "@/lib/square";
import { sendBookingEmail } from "@/lib/email";
import { classLabel, type BookingClass } from "@/lib/booking/server";
import { formatPrice } from "@/lib/portal/format";
import type { Booking } from "@/lib/booking/types";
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

/** Cancels one session of a booked class for a class credit. */
export async function cancelSession(_: FormState, fd: FormData): Promise<FormState> {
  await requireUser("/portal");
  const date = String(fd.get("date") ?? "");
  if (!isoDate.test(date)) return { error: "Choose a date." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("cancel_class_session", { p_booking_id: String(fd.get("booking_id") ?? ""), p_class_id: String(fd.get("class_id") ?? ""), p_date: date });
  if (error) return { error: error.message };
  revalidatePath("/portal", "layout");
  return { success: "Class cancelled. You have a class credit to book a make-up." };
}

/** Uses a class credit to book a make-up session. The session is sent as "<class id>|<date>". */
export async function bookMakeup(_: FormState, fd: FormData): Promise<FormState> {
  await requireUser("/portal");
  const [classId, date] = String(fd.get("session") ?? "").split("|");
  if (!uuid.test(classId ?? "") || !isoDate.test(date ?? "")) return { error: "Choose a session." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("book_makeup", { p_credit_id: String(fd.get("credit_id") ?? ""), p_class_id: classId, p_date: date });
  if (error) return { error: error.message };
  revalidatePath("/portal", "layout");
  return { success: "Make-up booked." };
}

/** Cancels a booked make-up; the credit can be used again. */
export async function cancelMakeup(_: FormState, fd: FormData): Promise<FormState> {
  await requireUser("/portal");
  const supabase = await createClient();
  const { error } = await supabase.rpc("cancel_makeup", { p_credit_id: String(fd.get("credit_id") ?? "") });
  if (error) return { error: error.message };
  revalidatePath("/portal", "layout");
  return { success: "Make-up cancelled. Your credit is available again." };
}
