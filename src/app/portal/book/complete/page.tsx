import type { Metadata } from "next";
import Link from "next/link";
import { CheckCircle2, Clock } from "lucide-react";
import { confirmBookingPayment } from "@/lib/booking/server";
import { isAdminClientConfigured } from "@/lib/supabase/admin";
import { getOrigin } from "@/lib/portal/origin";
import { formatPrice } from "@/lib/portal/format";
import { requireUser } from "@/lib/portal/auth";
import { site } from "@/content/site";

export const metadata: Metadata = { title: "Booking payment" };

/** Square sends parents back here after paying for a booking by card. */
export default async function BookingCompletePage({ searchParams }: { searchParams: Promise<{ ref?: string }> }) {
  const profile = await requireUser("/portal");
  const { ref = "" } = await searchParams;
  const reference = /^BB-[A-Z0-9]{2,6}-[A-Z0-9]{5}$/.test(ref) ? ref : "";
  const result = reference && isAdminClientConfigured ? await confirmBookingPayment({ reference }, await getOrigin()) : { state: "not-found" as const, booking: null };
  // Only show details of the signed-in parent's own booking.
  const booking = result.booking?.parent_id === profile.id ? result.booking : null;
  const paid = result.state === "paid" && booking;

  return (
    <div className="card mx-auto max-w-xl p-6 text-center sm:p-10">
      {paid ? (
        <>
          <CheckCircle2 className="mx-auto h-14 w-14 text-emerald-400" aria-hidden="true" />
          <h1 className="mt-4 text-3xl font-bold">Payment received, you&apos;re booked in!</h1>
          <p className="mt-2 text-zinc-300">
            We&apos;ve received {formatPrice(booking.total_cents)} for the {booking.plan_name}. A confirmation is on its way to {profile.email}.
          </p>
        </>
      ) : booking && (result.state === "unpaid" || result.state === "error") ? (
        <>
          <Clock className="mx-auto h-14 w-14 text-amber-300" aria-hidden="true" />
          <h1 className="mt-4 text-3xl font-bold">We&apos;re confirming your payment</h1>
          <p className="mt-2 text-zinc-300">
            Square hasn&apos;t confirmed the payment yet. If you paid, it will show on your dashboard within a few minutes. If you didn&apos;t finish paying,
            your places are held for 30 minutes.
          </p>
        </>
      ) : (
        <>
          <h1 className="text-3xl font-bold">Booking not found</h1>
          <p className="mt-2 text-zinc-300">
            We couldn&apos;t find that booking. Please check your dashboard, or call {site.contact.phones[0].display}.
          </p>
        </>
      )}
      {booking && (
        <p className="mx-auto mt-6 max-w-sm rounded-2xl border border-line bg-ink p-4 font-mono text-lg tracking-wider text-white">{booking.reference}</p>
      )}
      <Link href="/portal" className="mt-8 inline-block rounded-full bg-brand px-6 py-3 font-display text-sm font-semibold uppercase tracking-wider text-white hover:bg-brand-600">
        View my bookings
      </Link>
    </div>
  );
}
