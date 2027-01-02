import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { checkOrderPaid, describeSquareError } from "@/lib/square";
import { sendEnrolmentReceived } from "@/lib/email";
import { plans, programs } from "@/content/enrolment";
import { sessionLabeler } from "./trial";
import type { Application } from "./types";

export type CardPaymentState = "paid" | "unpaid" | "not-found" | "not-card" | "error";

/**
 * Checks a card enrolment's Square order and, if paid, marks every child in it as verified
 * and sends the emails. Safe to call repeatedly (return page, webhook): it only updates and emails once.
 * `reference` is the group reference shown to the parent (older single enrolments use their own reference).
 */
export async function confirmCardPayment(by: { reference?: string; orderId?: string }, origin: string): Promise<{ state: CardPaymentState; apps: Application[] }> {
  const db = createAdminClient();
  let apps: Application[] = [];
  if (by.reference) {
    const { data } = await db.from("enrolment_applications").select("*").or(`group_ref.eq.${by.reference},reference.eq.${by.reference}`).returns<Application[]>();
    apps = data ?? [];
  } else if (by.orderId) {
    const { data } = await db.from("enrolment_applications").select("*").eq("square_order_id", by.orderId).returns<Application[]>();
    apps = data ?? [];
  }
  if (!apps.length) return { state: "not-found", apps };

  const orderId = apps[0].square_order_id;
  if (apps[0].payment_method !== "card" || !orderId || apps.some((a) => a.total_cents == null || a.square_order_id !== orderId)) return { state: "not-card", apps };
  if (apps.every((a) => a.payment_status === "verified")) return { state: "paid", apps };

  try {
    const expected = apps.reduce((sum, a) => sum + (a.total_cents ?? 0), 0);
    const result = await checkOrderPaid(orderId, expected);
    if (!result.paid) return { state: "unpaid", apps };

    // Only the first caller to flip pending -> verified sends the emails.
    const { data: updated } = await db
      .from("enrolment_applications")
      .update({ payment_status: "verified", square_payment_id: result.paymentId, paid_at: new Date().toISOString() })
      .eq("square_order_id", orderId)
      .eq("payment_status", "pending")
      .select("*")
      .returns<Application[]>();

    if (updated?.length) {
      const first = updated[0];
      await sendEnrolmentReceived({
        reference: first.group_ref ?? first.reference,
        termName: first.term,
        parentEmail: first.email,
        parentName: first.parent_name,
        players: apps.map((a) => ({ name: a.player_name, totalCents: a.total_cents, discountCents: a.discount_cents })),
        program: programs.find((p) => p.id === first.program)?.name ?? first.program,
        programId: first.program,
        plan: plans.find((p) => p.id === first.plan)?.name ?? (first.program === "camp" ? "Holiday camp" : first.program === "trial" ? "Trial lesson" : ""),
        sessions: first.sessions.map(await sessionLabeler(db, first.sessions)),
        totalCents: expected,
        paymentMethod: "card",
        paid: true,
        origin,
      });
    }
    return { state: "paid", apps: updated?.length ? updated : apps };
  } catch (e) {
    console.error(`[square] Couldn't check order ${orderId}: ${describeSquareError(e)}`);
    return { state: "error", apps };
  }
}
