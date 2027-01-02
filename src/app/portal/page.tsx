import Link from "next/link";
import { CalendarDays, CreditCard, GraduationCap, Phone, UserPlus, Users } from "lucide-react";
import { ActionForm, SubmitButton, inputClass, labelClass } from "@/components/portal/forms";
import { PhoneVerify } from "@/components/portal/PhoneVerify";
import { isSmsVerifyConfigured, needsPhoneVerification } from "@/lib/sms-verify";
import { savePhone } from "./actions";
import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { ADMIN_HOME, getCurrentProfile } from "@/lib/portal/auth";
import { classTime, formatPrice } from "@/lib/portal/format";
import { PaymentBadge, StatusBadge } from "@/components/portal/badges";
import { ButtonLink } from "@/components/ui";
import { site } from "@/content/site";
import type { AcademyClass, Enrolment, Student, Term } from "@/lib/portal/types";
import { plans } from "@/content/enrolment";
import { PAYMENT_LABELS, STATUS_LABELS, statusClass, type Application } from "@/lib/enrolment/types";
import { ACTIVE_BOOKING, BOOKING_PAYMENT_LABELS, BOOKING_STATUS_LABELS, bookingStatusClass, paymentClass, type Booking } from "@/lib/booking/types";

type FamilyBooking = Booking & {
  students: { full_name: string };
  terms: { name: string; ends_on: string };
  enrolments: { status: string; classes: Pick<AcademyClass, "id" | "name" | "level" | "day_of_week" | "start_time" | "end_time" | "coach"> }[];
};

function BookingCard({ booking: b }: { booking: FamilyBooking }) {
  const places = b.enrolments.filter((e) => e.status !== "withdrawn" || !ACTIVE_BOOKING.includes(b.status));
  const canManage = ["reserved", "confirmed"].includes(b.status);
  const owing = canManage && b.payment_status === "pending" && b.total_cents > b.paid_cents;
  const unfinishedCard = b.status === "pending_payment" && ["pending", "failed"].includes(b.payment_status);
  return (
    <li className="card p-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${bookingStatusClass(b.status)}`}>{BOOKING_STATUS_LABELS[b.status]}</span>
            {b.status !== "waitlisted" && <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${paymentClass(b.payment_status)}`}>{BOOKING_PAYMENT_LABELS[b.payment_status]}</span>}
          </div>
          <h3 className="mt-2 text-xl font-bold">
            {b.students.full_name} · {b.plan_name}
          </h3>
          <ul className="mt-1 text-sm text-zinc-300">
            {places.map((e) => (
              <li key={e.classes.id}>
                {classTime(e.classes)} · {e.classes.name}
                {e.classes.coach ? ` · Coach ${e.classes.coach}` : ""}
                {e.status === "waitlisted" && <span className="text-amber-300"> (waiting list)</span>}
              </li>
            ))}
          </ul>
          <p className="mt-1 text-sm text-zinc-400">
            {b.terms.name} · {formatPrice(b.total_cents)}
            {b.early_bird_cents + b.sibling_cents > 0 && ` after ${formatPrice(b.early_bird_cents + b.sibling_cents)} discounts`} · Ref{" "}
            <span className="font-mono text-zinc-300">{b.reference}</span>
          </p>
          {owing && <p className="mt-1 text-sm font-medium text-amber-300">{formatPrice(b.total_cents - b.paid_cents)} still to pay for your upgrade</p>}
          {unfinishedCard && <p className="mt-1 text-sm font-medium text-amber-300">Card payment not finished. Open the booking to pay or cancel.</p>}
        </div>
        {(canManage || unfinishedCard) && (
          <Link href={`/portal/bookings/${b.id}`} className={unfinishedCard ? "inline-flex shrink-0 items-center justify-center rounded-full bg-brand px-4 py-2 font-display text-xs font-semibold uppercase tracking-wider text-white hover:bg-brand-600" : "inline-flex shrink-0 items-center justify-center rounded-full border border-white/25 px-4 py-2 font-display text-xs font-semibold uppercase tracking-wider text-white hover:border-white hover:bg-white/5"}>
            {unfinishedCard ? "Finish payment" : "Manage · upgrade · make-ups"}
          </Link>
        )}
      </div>
    </li>
  );
}

type Row = Enrolment & {
  students: Pick<Student, "id" | "full_name">;
  classes: AcademyClass & { terms: Pick<Term, "name" | "ends_on"> };
};

function Landing() {
  const steps = [
    { Icon: UserPlus, title: "Create an account", body: "One login for the whole family." },
    { Icon: Users, title: "Add your students", body: "Yourself, your kids, or both." },
    { Icon: CalendarDays, title: "Pick a class", body: "See times, coaches and spots left. Join the waitlist if it's full." },
    { Icon: CreditCard, title: "Manage it all", body: "View enrolments and payments, or withdraw any time." },
  ];
  return (
    <div className="mx-auto max-w-4xl text-center">
      <p className="eyebrow mb-3">Academy portal</p>
      <h1 className="text-4xl font-bold sm:text-6xl">Enrol in the academy</h1>
      <p className="mx-auto mt-4 max-w-2xl text-lg text-zinc-400">
        Register for term classes, manage your family&apos;s enrolments and keep track of payments, all in one place.
      </p>
      <div className="mt-8 flex flex-wrap justify-center gap-3">
        <ButtonLink href="/portal/register">Create an account</ButtonLink>
        <ButtonLink href="/portal/login" variant="ghost">
          Sign in
        </ButtonLink>
      </div>
      <ul className="mt-14 grid gap-4 text-left sm:grid-cols-2 lg:grid-cols-4">
        {steps.map(({ Icon, title, body }) => (
          <li key={title} className="card p-5">
            <Icon className="h-6 w-6 text-brand-300" aria-hidden="true" />
            <h2 className="mt-3 text-lg font-bold">{title}</h2>
            <p className="mt-1 text-sm text-zinc-400">{body}</p>
          </li>
        ))}
      </ul>
      <p className="mt-10 text-sm text-zinc-400">
        Just looking?{" "}
        <Link href="/academy/enrol" className="text-brand-300 hover:text-white">
          Browse this term&apos;s classes →
        </Link>
      </p>
    </div>
  );
}

export default async function PortalHome() {
  const profile = await getCurrentProfile();
  if (!profile) return <Landing />;
  if (profile.role === "admin") redirect(ADMIN_HOME);
  // A mobile number is required before anything else in the portal.
  if (!profile.phone || needsPhoneVerification(profile))
    return <MobileGate name={profile.full_name.split(" ")[0] || "there"} phone={profile.phone ?? ""} verify={isSmsVerifyConfigured} />;

  const supabase = await createClient();
  const [{ data: students }, { data: rows }, { data: forms }, { data: bookings }] = await Promise.all([
    supabase.from("students").select("id, full_name").eq("owner_id", profile.id).order("created_at"),
    supabase
      .from("enrolments")
      .select("*, students!inner(id, full_name, owner_id), classes(*, terms(name, ends_on))")
      .eq("students.owner_id", profile.id)
      .neq("status", "withdrawn")
      // Classes booked through a plan are shown with their booking instead.
      .is("booking_id", null)
      .order("created_at")
      .returns<Row[]>(),
    supabase
      .from("enrolment_applications")
      .select("id, reference, term, player_name, plan, program, status, payment_status, total_cents, created_at")
      .eq("user_id", profile.id)
      .order("created_at", { ascending: false })
      .limit(20)
      .returns<Pick<Application, "id" | "reference" | "term" | "player_name" | "plan" | "program" | "status" | "payment_status" | "total_cents" | "created_at">[]>(),
    supabase
      .from("bookings")
      .select("*, students(full_name), terms(name, ends_on), enrolments(status, classes(id, name, level, day_of_week, start_time, end_time, coach))")
      .eq("parent_id", profile.id)
      .order("created_at", { ascending: false })
      .returns<FamilyBooking[]>(),
  ]);

  const today = new Date().toISOString().slice(0, 10);
  const current = (rows ?? []).filter((r) => r.classes.terms.ends_on >= today);
  const isCurrent = (b: FamilyBooking) => ACTIVE_BOOKING.includes(b.status) && b.terms.ends_on >= today;
  const currentBookings = (bookings ?? []).filter(isCurrent);
  const pastBookings = (bookings ?? []).filter((b) => !isCurrent(b));
  const unpaid = current.filter((r) => r.status === "enrolled" && r.payment_status === "unpaid");
  const unpaidTotal = unpaid.reduce((sum, r) => sum + r.classes.price_cents, 0);
  const firstName = profile.full_name.split(" ")[0] || "there";

  return (
    <div className="space-y-10">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="eyebrow mb-2">My classes</p>
          <h1 className="text-4xl font-bold">Hi {firstName}!</h1>
        </div>
        <ButtonLink href="/portal/book">Book classes</ButtonLink>
      </div>

      {!students?.length && (
        <div className="card flex flex-col gap-4 border-brand/40 p-6 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-xl font-bold">First, add a player</h2>
            <p className="mt-1 text-sm text-zinc-400">Add yourself and/or your children so you can enrol them in classes.</p>
          </div>
          <ButtonLink href="/portal/students">Add a player</ButtonLink>
        </div>
      )}

      {unpaidTotal > 0 && (
        <div className="card border-brand/40 bg-brand/5 p-5">
          <h2 className="flex items-center gap-2 text-lg font-bold">
            <CreditCard className="h-5 w-5 text-brand-300" aria-hidden="true" /> {formatPrice(unpaidTotal)} awaiting payment
          </h2>
          <p className="mt-1 text-sm text-zinc-300">{site.academy.paymentInstructions}</p>
        </div>
      )}

      <section>
        <h2 className="mb-4 text-2xl font-bold">Bookings</h2>
        {currentBookings.length ? (
          <ul className="space-y-3">
            {currentBookings.map((b) => (
              <BookingCard key={b.id} booking={b} />
            ))}
          </ul>
        ) : (
          <div className="card p-8 text-center">
            <GraduationCap className="mx-auto h-8 w-8 text-zinc-500" aria-hidden="true" />
            <p className="mt-3 text-zinc-400">No current bookings.</p>
            <Link href="/portal/book" className="mt-2 inline-block text-brand-300 hover:text-white">
              Book classes →
            </Link>
          </div>
        )}
        {pastBookings.length > 0 && (
          <details className="mt-4">
            <summary className="cursor-pointer text-sm text-zinc-400 hover:text-white">Past and cancelled bookings ({pastBookings.length})</summary>
            <ul className="mt-3 space-y-3">
              {pastBookings.map((b) => (
                <BookingCard key={b.id} booking={b} />
              ))}
            </ul>
          </details>
        )}
      </section>

      {!!forms?.length && (
        <section>
          <h2 className="mb-4 text-2xl font-bold">Group training enrolments</h2>
          <ul className="space-y-3">
            {forms.map((f) => (
              <li key={f.id} className="card flex flex-col gap-2 p-5 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="font-bold text-white">
                    {f.player_name} · {plans.find((p) => p.id === f.plan)?.name ?? (f.program === "trial" ? "Trial lesson" : "Group training")}
                  </p>
                  <p className="text-sm text-zinc-400">
                    {f.term} · Ref <span className="font-mono">{f.reference}</span>
                    {f.total_cents != null && ` · ${formatPrice(f.total_cents)}`}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${statusClass(f.status)}`}>{STATUS_LABELS[f.status]}</span>
                  <span className="rounded-full bg-white/10 px-2.5 py-0.5 text-xs text-zinc-300">{PAYMENT_LABELS[f.payment_status]}</span>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      {current.length > 0 && (
      <section>
        <h2 className="mb-4 text-2xl font-bold">Other class enrolments</h2>
        {current.length ? (
          <ul className="space-y-3">
            {current.map((r) => {
              const label = [r.classes.name, r.classes.level].filter(Boolean).join(" – ");
              return (
                <li key={r.id} className="card flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <StatusBadge status={r.status} />
                      {r.status === "enrolled" && <PaymentBadge status={r.payment_status} />}
                    </div>
                    <h3 className="mt-2 text-xl font-bold">{label}</h3>
                    <p className="mt-1 text-sm text-zinc-400">
                      <span className="text-white">{r.students.full_name}</span> · {classTime(r.classes)} · {r.classes.terms.name} ·{" "}
                      {formatPrice(r.classes.price_cents)}
                      {r.classes.coach ? ` · Coach ${r.classes.coach}` : ""}
                    </p>
                  </div>
                </li>
              );
            })}
          </ul>
        ) : (
          <div className="card p-8 text-center">
            <GraduationCap className="mx-auto h-8 w-8 text-zinc-500" aria-hidden="true" />
            <p className="mt-3 text-zinc-400">No current enrolments yet.</p>
            <Link href="/portal/book" className="mt-2 inline-block text-brand-300 hover:text-white">
              Book classes →
            </Link>
          </div>
        )}
      </section>
      )}

      <Link href="/app" className="hide-in-app card flex items-center justify-between gap-4 p-5 hover:border-brand/60">
        <span>
          <span className="block font-bold text-white">Get the Brisbane Badminton app</span>
          <span className="text-sm text-zinc-400">Add the portal to your phone&apos;s home screen for one-tap access.</span>
        </span>
        <span aria-hidden="true" className="text-brand-300">→</span>
      </Link>

      <p className="text-sm text-zinc-500">
        Questions about classes or payments? Call {site.contact.phones[0].display} or email{" "}
        <a href={`mailto:${site.contact.email}`} className="text-zinc-300 hover:text-white">
          {site.contact.email}
        </a>
        .
      </p>
    </div>
  );
}

/** Shown instead of the dashboard until the parent saves (and, once SMS codes are set up, verifies) a mobile number. */
function MobileGate({ name, phone, verify }: { name: string; phone: string; verify: boolean }) {
  return (
    <div className="mx-auto max-w-xl space-y-6">
      <div>
        <p className="eyebrow mb-2">Welcome</p>
        <h1 className="text-4xl font-bold">Hi {name}!</h1>
      </div>
      <div className="card border-brand/40 p-6 sm:p-8">
        <h2 className="flex items-center gap-2 text-2xl font-bold">
          <Phone className="h-6 w-6 text-brand-300" aria-hidden="true" /> {verify ? "Verify your mobile number" : "Add your mobile number"}
        </h2>
        <p className="mt-2 text-zinc-400">
          {verify
            ? "Please confirm your mobile before you continue, so our coaches can reach you about your bookings."
            : "We need a contact number before you can continue, so our coaches can reach you."}
        </p>
        {verify ? (
          <PhoneVerify initialPhone={phone} />
        ) : (
          <ActionForm action={savePhone} className="mt-5">
            <label className={labelClass}>
              Mobile number <span className="text-brand-300">*</span>
              <input name="phone" type="tel" required maxLength={30} autoComplete="tel" placeholder="04xx xxx xxx" className={inputClass} />
            </label>
            <div className="mt-4">
              <SubmitButton pendingText="Saving…">Save and continue</SubmitButton>
            </div>
          </ActionForm>
        )}
      </div>
    </div>
  );
}
