import { createAdminClient, isAdminClientConfigured } from "@/lib/supabase/admin";
import { sendBookingEmail } from "@/lib/email";
import { getOrigin } from "@/lib/portal/origin";
import { classLabel, type BookingClass } from "@/lib/booking/server";

type Placed = {
  id: string;
  reference: string;
  plan_name: string;
  total_cents: number;
  paid_cents: number;
  payment_method: string;
  payment_status: string;
  profiles: { full_name: string; email: string } | null;
  students: { full_name: string } | null;
  terms: { name: string } | null;
  enrolments: { status: string; classes: BookingClass }[];
};

/**
 * Emails parents whose child the database moved off a waiting list
 * (see migration 0012). Each booking is claimed before sending, so a parent
 * is emailed once even if this runs in several places at the same time.
 * Never throws: a failed email must not break the page that called it.
 * Returns how many parents were emailed.
 */
export async function sendPlacementEmails(origin?: string): Promise<number> {
  if (!isAdminClientConfigured) return 0;
  try {
    const db = createAdminClient();
    const { data, error } = await db
      .from("bookings")
      .update({ placed_notified_at: new Date().toISOString() })
      .not("placed_at", "is", null)
      .is("placed_notified_at", null)
      .select(
        "id, reference, plan_name, total_cents, paid_cents, payment_method, payment_status, profiles(full_name, email), students(full_name), terms(name), enrolments(status, classes(id, name, level, day_of_week, start_time, end_time))",
      )
      .returns<Placed[]>();
    if (error || !data?.length) return 0;
    const siteOrigin = origin ?? (await getOrigin());
    for (const b of data) {
      if (!b.profiles?.email) continue;
      const owing = b.total_cents > b.paid_cents;
      const note = !owing
        ? "Your booking is all set."
        : b.payment_method === "card" && b.payment_status === "pending"
          ? "Please pay in the portal (My bookings → Manage) to keep the place."
          : "We'll check your payment and confirm shortly.";
      await sendBookingEmail({
        kind: "placed",
        to: b.profiles.email,
        parentName: b.profiles.full_name,
        childName: b.students?.full_name ?? "Your child",
        reference: b.reference,
        termName: b.terms?.name ?? "",
        planName: b.plan_name,
        classes: b.enrolments.filter((e) => e.status === "enrolled").map((e) => classLabel(e.classes)),
        totalCents: b.total_cents,
        paymentMethod: b.payment_method,
        note,
        origin: siteOrigin,
      }).catch((e) => console.error(`[waitlist] Couldn't email ${b.reference}:`, e));
    }
    return data.length;
  } catch (e) {
    console.error("[waitlist] Placement emails failed:", e);
    return 0;
  }
}
