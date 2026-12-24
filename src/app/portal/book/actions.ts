"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { sendPlacementEmails } from "@/lib/booking/placements";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient, isAdminClientConfigured } from "@/lib/supabase/admin";
import { requireUser } from "@/lib/portal/auth";
import { getOrigin } from "@/lib/portal/origin";
import { createCheckout, describeSquareError, isSquareConfigured } from "@/lib/square";
import { sendBookingEmail } from "@/lib/email";
import { classLabel, type BookingClass } from "@/lib/booking/server";
import { playerOptions } from "@/content/enrolment";
import { ageCheckDate, ageOn, brisbaneToday, fitsAge, type Booking } from "@/lib/booking/types";
import { getBookingPrograms } from "@/lib/booking/programs";

export type BookingInput = {
  planId: string;
  studentId: string;
  classIds: string[];
  paymentMethod: Booking["payment_method"];
  voucher: string;
  files: string[];
  agree: boolean;
};

export type BookingResult =
  | { ok: true; reference: string; status: Booking["status"]; totalCents: number; checkoutUrl?: string }
  | { ok: false; error: string };

const uuid = /^[0-9a-f-]{36}$/i;

export async function createBooking(input: BookingInput): Promise<BookingResult> {
  const profile = await requireUser("/portal/book");
  if (!input.agree) return { ok: false, error: "Please read and accept the important notes." };
  if (!uuid.test(input.planId) || !uuid.test(input.studentId) || !Array.isArray(input.classIds) || !input.classIds.every((c) => uuid.test(c))) {
    return { ok: false, error: "Something's not right with this booking. Please start again." };
  }
  if (!profile.phone) return { ok: false, error: "Please add your mobile number on the Account page first, so our coaches can reach you." };
  const card = input.paymentMethod === "card";
  if (card && !(isSquareConfigured && isAdminClientConfigured)) return { ok: false, error: "Card payments aren't available yet. Please choose bank transfer or PlayOn." };

  const supabase = await createClient();
  // Classes with age limits only take players of that age (on the term start, or today once it has started).
  // Programs can have age limits too (Admin → Programs).
  const [{ data: player }, { data: limits }, programs] = await Promise.all([
    supabase.from("students").select("date_of_birth").eq("id", input.studentId).maybeSingle<{ date_of_birth: string | null }>(),
    supabase
      .from("classes")
      .select("name, program, min_age, max_age, terms(starts_on)")
      .in("id", input.classIds)
      .returns<{ name: string; program: string; min_age: number | null; max_age: number | null; terms: { starts_on: string } | null }[]>(),
    getBookingPrograms(supabase),
  ]);
  const ages = (min: number | null | undefined, max: number | null | undefined) => (max != null ? `${min ?? 0}–${max}` : `${min ?? 0}+`);
  for (const c of limits ?? []) {
    const age = ageOn(player?.date_of_birth, ageCheckDate(c.terms?.starts_on ?? brisbaneToday(), brisbaneToday()));
    if (!fitsAge(age, c.min_age, c.max_age))
      return { ok: false, error: `${c.name} is for ages ${ages(c.min_age, c.max_age)}. Please choose a class for this player's age.` };
    const prog = programs.find((p) => p.key === c.program);
    if (prog && !fitsAge(age, prog.minAge, prog.maxAge))
      return { ok: false, error: `${prog.name} is for ages ${ages(prog.minAge, prog.maxAge)}. Please choose a program for this player's age.` };
  }
  const { data: booking, error } = await supabase
    .rpc("create_booking", {
      p_plan_id: input.planId,
      p_student_id: input.studentId,
      p_class_ids: input.classIds,
      p_payment_method: input.paymentMethod,
      p_voucher: input.voucher?.slice(0, 60) || null,
      p_files: card ? [] : (input.files ?? []).slice(0, 5),
    })
    .single<Booking>();
  if (error || !booking) return { ok: false, error: error?.message ?? "Couldn't make the booking. Please try again." };

  // Bank transfer and PlayOn need the receipt, and PlayOn its voucher number (not needed on the waiting list).
  if (booking.status !== "waitlisted" && !card) {
    const missing = !(input.files ?? []).length
      ? "Upload your payment receipt or PlayOn voucher."
      : (input.paymentMethod === "playon" || input.paymentMethod === "playon-bank") && !input.voucher?.trim()
        ? "Enter your PlayOn voucher number."
        : null;
    if (missing) {
      await supabase.rpc("cancel_booking", { p_booking_id: booking.id });
      return { ok: false, error: missing };
    }
  }

  const origin = await getOrigin();
  // Expired card holds may have freed places for waiting-list families.
  after(() => sendPlacementEmails(origin));
  const [{ data: student }, { data: term }, { data: classes }] = await Promise.all([
    supabase.from("students").select("full_name").eq("id", booking.student_id).single<{ full_name: string }>(),
    supabase.from("terms").select("name").eq("id", booking.term_id).single<{ name: string }>(),
    supabase.from("classes").select("id, name, level, day_of_week, start_time, end_time").in("id", input.classIds).returns<BookingClass[]>(),
  ]);
  const childName = student?.full_name ?? "Your child";
  const termName = term?.name ?? "";
  const classNames = (classes ?? []).map(classLabel);

  if (booking.status === "pending_payment" && booking.total_cents > 0) {
    try {
      const checkout = await createCheckout({
        reference: booking.reference,
        name: `${termName} – ${booking.plan_name} – ${childName}`,
        amountCents: booking.total_cents,
        buyerEmail: profile.email,
        redirectUrl: `${origin}/portal/book/complete?ref=${booking.reference}`,
        note: `${booking.reference} · ${childName} · ${booking.plan_name}`,
      });
      const { error: saveError } = await createAdminClient().from("bookings").update({ square_order_id: checkout.orderId }).eq("id", booking.id);
      if (saveError) throw new Error(saveError.message);
      revalidatePath("/portal", "layout");
      return { ok: true, reference: booking.reference, status: booking.status, totalCents: booking.total_cents, checkoutUrl: checkout.url };
    } catch (e) {
      console.error(`[square] Checkout for ${booking.reference} failed: ${describeSquareError(e)}`);
      await supabase.rpc("cancel_booking", { p_booking_id: booking.id });
      return { ok: false, error: "We couldn't start the card payment, so nothing was booked or charged. Please try again or choose bank transfer." };
    }
  }

  // A $0 card booking (fully discounted) needs no payment.
  if (booking.status === "pending_payment") await createAdminClient().from("bookings").update({ status: "confirmed", payment_status: "paid" }).eq("id", booking.id);

  await sendBookingEmail({
    kind: booking.status === "waitlisted" ? "waitlisted" : "received",
    to: profile.email,
    parentName: profile.full_name,
    childName,
    reference: booking.reference,
    termName,
    planName: booking.plan_name,
    classes: classNames,
    totalCents: booking.total_cents,
    paymentMethod: booking.payment_method,
    origin,
  });
  revalidatePath("/portal", "layout");
  return { ok: true, reference: booking.reference, status: booking.status, totalCents: booking.total_cents };
}

/** Parent sets a child's level (needed to show suitable classes). */
export async function setChildLevel(studentId: string, level: string): Promise<{ ok: boolean; error?: string }> {
  await requireUser("/portal/book");
  if (!playerOptions.level.includes(level) || !uuid.test(studentId)) return { ok: false, error: "Choose a level." };
  const supabase = await createClient();
  const { error } = await supabase.from("students").update({ level }).eq("id", studentId);
  if (error) return { ok: false, error: "Couldn't save the level." };
  revalidatePath("/portal", "layout");
  return { ok: true };
}
