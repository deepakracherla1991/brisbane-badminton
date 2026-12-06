import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { checkOrderPaid, describeSquareError } from "@/lib/square";
import { sendBookingEmail } from "@/lib/email";
import { classTime } from "@/lib/portal/format";
import type { AcademyClass } from "@/lib/portal/types";
import type { Booking } from "./types";

export type BookingClass = Pick<AcademyClass, "id" | "name" | "level" | "day_of_week" | "start_time" | "end_time">;
export const classLabel = (c: BookingClass) => `${c.name} (${classTime(c)})`;

/** Family order used for sibling discounts: the order children were added (older admin-set orders first). */
export function sortFamily<T extends { sibling_order?: number | null; created_at: string; id: string }>(list: T[]) {
  return [...list].sort(
    (a, b) => (a.sibling_order ?? 1000) - (b.sibling_order ?? 1000) || a.created_at.localeCompare(b.created_at) || a.id.localeCompare(b.id),
  );
}

export type CardState = "paid" | "unpaid" | "not-found" | "not-card" | "error";

type BookingWithJoins = Booking & {
  students: { full_name: string };
  profiles: { full_name: string; email: string };
  terms: { name: string };
  enrolments: { status: string; classes: BookingClass }[];
};

/**
 * Checks a card booking's Square order and, if paid, confirms it and sends the emails.
 * Safe to call repeatedly (return page and webhook): only the first caller updates and emails.
 */
export async function confirmBookingPayment(by: { reference?: string; orderId?: string }, origin: string): Promise<{ state: CardState; booking: Booking | null }> {
  const db = createAdminClient();
  let q = db.from("bookings").select("*, students(full_name), profiles(full_name, email), terms(name), enrolments(status, classes(id, name, level, day_of_week, start_time, end_time))");
  q = by.reference ? q.eq("reference", by.reference) : q.eq("square_order_id", by.orderId ?? "");
  const { data: b } = await q.maybeSingle<BookingWithJoins>();
  if (!b) return { state: "not-found", booking: null };
  // Card payments: the original booking, or the balance after an upgrade.
  if (!b.square_order_id) return { state: "not-card", booking: b };
  if (b.payment_status === "paid") return { state: "paid", booking: b };

  try {
    const due = b.total_cents - b.paid_cents;
    const result = await checkOrderPaid(b.square_order_id, due);
    if (!result.paid) return { state: "unpaid", booking: b };
    const seatsHeld = b.enrolments.some((e) => e.status === "enrolled");
    const { data: updated } = await db
      .from("bookings")
      .update({
        payment_status: "paid",
        paid_cents: b.total_cents,
        square_payment_id: result.paymentId,
        paid_at: new Date().toISOString(),
        // If the 30-minute hold ran out before Square told us, keep the money on record and flag it for the academy.
        ...(seatsHeld ? { status: "confirmed" } : { admin_notes: [b.admin_notes, "Paid after the seat hold expired. Please re-confirm the places."].filter(Boolean).join("\n") }),
      })
      .eq("id", b.id)
      .neq("payment_status", "paid")
      .select("*")
      .returns<Booking[]>();
    if (updated?.length) {
      await db.from("audit_log").insert({ actor_id: null, action: "payment.square_paid", entity: "booking", entity_id: b.id, after: { payment_id: result.paymentId, amount: due } });
      await sendBookingEmail({
        kind: "paid",
        to: b.profiles.email,
        parentName: b.profiles.full_name,
        childName: b.students.full_name,
        reference: b.reference,
        termName: b.terms.name,
        planName: b.plan_name,
        classes: b.enrolments.map((e) => classLabel(e.classes)),
        totalCents: b.total_cents,
        paymentMethod: "card",
        origin,
      });
    }
    return { state: "paid", booking: updated?.[0] ?? b };
  } catch (e) {
    console.error(`[square] Couldn't check booking order ${b.square_order_id}: ${describeSquareError(e)}`);
    return { state: "error", booking: b };
  }
}
