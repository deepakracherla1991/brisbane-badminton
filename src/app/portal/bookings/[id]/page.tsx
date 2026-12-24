import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { CalendarDays, CalendarX2, ChevronLeft, CreditCard, RefreshCcw, Ticket } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { requireParent } from "@/lib/portal/auth";
import { classTime, formatPrice, formatTime } from "@/lib/portal/format";
import { isSquareConfigured } from "@/lib/square";
import { isAdminClientConfigured } from "@/lib/supabase/admin";
import { ActionForm, SubmitButton } from "@/components/portal/forms";
import { UpgradePanel, type UpgradeClass, type UpgradeOption } from "@/components/booking/UpgradePanel";
import { bookMakeup, cancelMakeup, cancelSession, cancelUnpaidBooking, payBalance, resumeCardPayment } from "../actions";
import { confirmBookingPayment } from "@/lib/booking/server";
import { getOrigin } from "@/lib/portal/origin";
import {
  BOOKING_PAYMENT_LABELS,
  BOOKING_STATUS_LABELS,
  CANCEL_NOTICE_HOURS,
  bookingStatusClass,
  ageCheckDate,
  ageOn,
  brisbaneToday,
  fitsAge,
  classesRule,
  perClassBreakdown,
  paymentClass,
  sessionDates,
  sessionStart,
  shortDate,
  type Booking,
  type BookingTerm,
  type ClassCredit,
  type ClassPlace,
  type Plan,
  planPrograms,
} from "@/lib/booking/types";
import type { AcademyClass } from "@/lib/portal/types";

export const metadata: Metadata = { title: "Manage booking" };

type Detail = Booking & {
  students: { id: string; full_name: string; level: string | null; date_of_birth: string | null };
  terms: BookingTerm;
  enrolments: { id: string; status: string; classes: AcademyClass }[];
};

type Adjustment = { class_id: string; session_date: string; cancelled: number; makeups: number };

export default async function ManageBookingPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const profile = await requireParent(`/portal/bookings/${id}`);
  const supabase = await createClient();
  const { data: b } = await supabase
    .from("bookings")
    .select("*, students(id, full_name, level, date_of_birth), terms(*), enrolments(id, status, classes(*))")
    .eq("id", id)
    .eq("parent_id", profile.id)
    .maybeSingle<Detail>();
  if (!b) notFound();

  // An unfinished card payment: ask Square whether it actually went through (e.g. the page closed after paying).
  if (b.status === "pending_payment" && ["pending", "failed"].includes(b.payment_status) && b.square_order_id && isSquareConfigured && isAdminClientConfigured) {
    const check = await confirmBookingPayment({ reference: b.reference }, await getOrigin());
    if (check.state === "paid") redirect(`/portal/bookings/${b.id}`);
  }
  const unfinishedCard = b.status === "pending_payment" && ["pending", "failed"].includes(b.payment_status);

  // Joined after the term started: missed sessions become make-up credits (up to the plan's limit). Safe to repeat.
  if (["reserved", "confirmed"].includes(b.status) && b.created_at.slice(0, 10) >= b.terms.starts_on) {
    const { error: lateErr } = await supabase.rpc("grant_late_join_credits", { p_booking_id: b.id });
    if (lateErr) console.error(`[credits] Late-join credits for ${b.reference} (run migration 0014?): ${lateErr.message}`);
  }

  const term = b.terms;
  const [{ data: plan }, { data: plans }, { data: classes }, { data: places }, { data: adjustments }, { data: credits }, { data: invite }] = await Promise.all([
    supabase.from("plans").select("*").eq("id", b.plan_id ?? "").maybeSingle<Plan>(),
    supabase.from("plans").select("*").eq("term_id", term.id).eq("active", true).order("sort_order").returns<Plan[]>(),
    supabase.from("classes").select("*").eq("term_id", term.id).eq("is_published", true).order("day_of_week").order("start_time").returns<AcademyClass[]>(),
    supabase.rpc("class_places", { p_term_id: term.id }),
    supabase.rpc("session_adjustments", { p_term_id: term.id }),
    supabase.from("class_credits").select("*").eq("booking_id", b.id).order("missed_on").returns<ClassCredit[]>(),
    supabase.from("squad_invites").select("student_id").eq("student_id", b.student_id).maybeSingle(),
  ]);

  const now = new Date();
  const today = brisbaneToday();
  const cardEnabled = isSquareConfigured && isAdminClientConfigured;
  const active = ["reserved", "confirmed"].includes(b.status);
  const mine = b.enrolments.filter((e) => e.status === "enrolled").map((e) => e.classes);
  const mineIds = new Set(mine.map((c) => c.id));
  const programs = plan ? planPrograms(plan) : [mine[0]?.program ?? "kids"];
  const invited = !!invite;
  const level = b.students.level;
  const enrolledCount = new Map(((places ?? []) as ClassPlace[]).map((p) => [p.class_id, p.enrolled]));
  const adj = new Map(((adjustments ?? []) as Adjustment[]).map((a) => [`${a.class_id}|${a.session_date}`, a]));
  const classById = new Map((classes ?? []).map((c) => [c.id, c]));
  const allCredits = credits ?? [];
  const missed = new Set(allCredits.map((c) => `${c.class_id}|${c.missed_on}`));
  const limit = plan?.makeup_limit ?? 2;
  const used = allCredits.length;
  const due = b.total_cents - b.paid_cents;
  const canPayBalance = active && cardEnabled && b.payment_status === "pending" && due > 0;
  const notice = term.cancel_notice_hours ?? CANCEL_NOTICE_HOURS;
  const noticeOk = (date: string, start: string) => sessionStart(date, start).getTime() - now.getTime() >= notice * 3600_000;
  const age = ageOn(b.students.date_of_birth, ageCheckDate(b.terms.starts_on, brisbaneToday()));
  const suits = (c: AcademyClass) =>
    programs.includes(c.program) && fitsAge(age, c.min_age, c.max_age) && (!c.invite_only || invited) && (!c.levels?.length || (level != null && c.levels.includes(level)));

  // Upcoming sessions of this booking's classes.
  const from = today > term.starts_on ? today : term.starts_on;
  const upcoming = mine
    .flatMap((c) => sessionDates(from, term.ends_on, c.day_of_week).map((date) => ({ c, date })))
    .filter(({ c, date }) => sessionStart(date, c.start_time) > now)
    .sort((x, y) => x.date.localeCompare(y.date) || x.c.start_time.localeCompare(y.c.start_time));

  // Plans without make-ups (Starter): their lessons are the first sessions from the term start, or from the booking date if booked later.
  const bookedOn = new Date(b.created_at).toLocaleDateString("en-CA", { timeZone: "Australia/Brisbane" });
  const lessonsFrom = bookedOn > term.starts_on ? bookedOn : term.starts_on;
  const planSessions = mine
    .flatMap((c) => sessionDates(lessonsFrom, term.ends_on, c.day_of_week).map((date) => ({ c, date })))
    .sort((x, y) => x.date.localeCompare(y.date) || x.c.start_time.localeCompare(y.c.start_time))
    .slice(0, b.lessons);

  // Sessions open for a make-up: suitable classes with a free place, in the future.
  const makeupSessions = (classes ?? [])
    .filter(suits)
    .flatMap((c) => sessionDates(from, term.ends_on, c.day_of_week).map((date) => ({ c, date })))
    .filter(({ c, date }) => {
      if (sessionStart(date, c.start_time) <= now) return false;
      if (mineIds.has(c.id) && !missed.has(`${c.id}|${date}`)) return false;
      if (allCredits.some((cr) => cr.makeup_class_id === c.id && cr.makeup_on === date)) return false;
      const a = adj.get(`${c.id}|${date}`);
      return (enrolledCount.get(c.id) ?? 0) - (a?.cancelled ?? 0) + (a?.makeups ?? 0) < c.capacity;
    })
    .sort((x, y) => x.date.localeCompare(y.date) || x.c.start_time.localeCompare(y.c.start_time));
  const byDate = makeupSessions.reduce<Record<string, typeof makeupSessions>>((acc, s) => ((acc[s.date] ??= []).push(s), acc), {});

  // Upgrade options: bigger plans in the same program, priced like the server does.
  const termOver = term.ends_on < today;
  const canUpgrade = active && !termOver && ["paid", "receipt_uploaded", "part_paid"].includes(b.payment_status);
  const options: UpgradeOption[] = (plans ?? [])
    .filter((p) => planPrograms(p).some((k) => programs.includes(k)) && p.price_cents > b.base_cents)
    .map((p) => {
      const eb = p.early_bird && (b.early_bird_cents > 0 || (term.early_bird_deadline != null && today <= term.early_bird_deadline)) ? Math.min(term.early_bird_cents, p.price_cents) : 0;
      const sibRaw = p.sibling_discount ? (b.sibling_position === 2 ? term.sibling2_cents : b.sibling_position >= 3 ? term.sibling3_cents : 0) : 0;
      const total = p.price_cents - eb - Math.min(sibRaw, p.price_cents - eb);
      return {
        planId: p.id,
        name: p.name,
        description: p.description,
        rule: [classesRule(p), perClassBreakdown(p)].filter(Boolean).join(" · "),
        required: p.classes_per_week,
        max: p.max_classes_per_week ?? 7,
        totalCents: total,
        dueCents: Math.max(total - b.total_cents, 0),
      };
    })
    .filter((o) => o.required == null ? o.max >= mine.length : o.required >= mine.length);
  const upgradeClasses: UpgradeClass[] = (classes ?? [])
    .filter((c) => suits(c) && !mineIds.has(c.id))
    .map((c) => ({ id: c.id, name: c.name, level: c.level, day: c.day_of_week, start: c.start_time, end: c.end_time, placesLeft: c.capacity - (enrolledCount.get(c.id) ?? 0) }));

  return (
    <div className="space-y-8">
      <Link href="/portal" className="inline-flex items-center gap-1 text-sm text-zinc-400 hover:text-white">
        <ChevronLeft className="h-4 w-4" /> My bookings
      </Link>

      <div>
        <p className="eyebrow mb-2">{term.name}</p>
        <h1 className="text-4xl font-bold">
          {b.students.full_name} · {b.plan_name}
        </h1>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${bookingStatusClass(b.status)}`}>{BOOKING_STATUS_LABELS[b.status]}</span>
          <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${paymentClass(b.payment_status)}`}>{BOOKING_PAYMENT_LABELS[b.payment_status]}</span>
          <span className="text-sm text-zinc-400">
            {formatPrice(b.total_cents)}
            {b.paid_cents > 0 && b.paid_cents < b.total_cents && ` · ${formatPrice(b.paid_cents)} paid`} · Ref <span className="font-mono text-zinc-300">{b.reference}</span>
          </span>
        </div>
        <ul className="mt-3 text-sm text-zinc-300">
          {mine.map((c) => (
            <li key={c.id}>
              {classTime(c)} · {c.name}
              {c.coach ? ` · Coach ${c.coach}` : ""}
            </li>
          ))}
        </ul>
      </div>

      {canPayBalance && (
        <div className="card flex flex-col gap-4 border-amber-500/40 p-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="flex items-center gap-2 text-lg font-bold">
              <CreditCard className="h-5 w-5 text-amber-300" aria-hidden="true" /> {formatPrice(due)} to pay
            </h2>
            <p className="mt-1 text-sm text-zinc-400">This booking has a balance to pay by card.</p>
          </div>
          <ActionForm action={payBalance}>
            <input type="hidden" name="id" value={b.id} />
            <SubmitButton pendingText="Opening…">Pay {formatPrice(due)} by card</SubmitButton>
          </ActionForm>
        </div>
      )}

      {unfinishedCard && (
        <section className="card space-y-4 border-amber-500/40 p-5 sm:p-6">
          <div>
            <h2 className="flex items-center gap-2 text-2xl font-bold">
              <CreditCard className="h-5 w-5 text-amber-300" aria-hidden="true" /> Finish your payment
            </h2>
            <p className="mt-1 text-sm text-zinc-400">
              The card payment for this booking wasn&apos;t completed, so nothing has been charged. Pay {formatPrice(b.total_cents - b.paid_cents)} now to keep
              these places, or cancel and book again (for example, to pay by bank transfer). Places are only held for 30 minutes while you pay.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            {cardEnabled && (
              <ActionForm action={resumeCardPayment}>
                <input type="hidden" name="id" value={b.id} />
                <SubmitButton pendingText="Opening…">Pay {formatPrice(b.total_cents - b.paid_cents)} by card</SubmitButton>
              </ActionForm>
            )}
            <ActionForm action={cancelUnpaidBooking} confirm="Cancel this unpaid booking? Its places will be released and you can book again.">
              <input type="hidden" name="id" value={b.id} />
              <SubmitButton variant="ghost" pendingText="Cancelling…">
                Cancel and book again
              </SubmitButton>
            </ActionForm>
          </div>
        </section>
      )}

      {!active && !unfinishedCard && (
        <p className="card p-5 text-sm text-zinc-400">
          {b.status === "waitlisted"
            ? "This booking is on the waiting list. We'll email you if a place opens."
            : b.status === "pending_payment"
              ? "This booking is waiting for card payment."
              : "This booking is no longer active."}
        </p>
      )}

      {active && (
        <section className="card space-y-4 p-5 sm:p-6">
          <div>
            <h2 className="flex items-center gap-2 text-2xl font-bold">
              {limit === 0 ? <CalendarDays className="h-5 w-5 text-brand-300" aria-hidden="true" /> : <CalendarX2 className="h-5 w-5 text-brand-300" aria-hidden="true" />}
              {limit === 0 ? "Your classes" : <>Can&apos;t make a class?</>}
            </h2>
            <p className="mt-1 text-sm text-zinc-400">
              {limit === 0
                ? `Your ${b.lessons} classes are below. The ${b.plan_name} doesn't include make-up lessons, so missed classes can't be swapped or credited.`
                : `Cancel a class at least ${notice} hours before it starts and you'll get a class credit for a make-up in another class this term. ${used} of ${limit} class credits used this term.`}
            </p>
          </div>
          {limit === 0 && (
            <ul className="divide-y divide-line rounded-xl border border-line">
              {planSessions.map(({ c, date }, i) => {
                const done = sessionStart(date, c.end_time) <= now;
                return (
                  <li key={`${c.id}|${date}`} className="flex flex-col gap-1 px-4 py-3 text-sm sm:flex-row sm:items-center sm:justify-between">
                    <span className={done ? "text-zinc-500" : "text-zinc-200"}>
                      <span className={done ? "font-medium" : "font-medium text-white"}>{shortDate(date)}</span> · {formatTime(c.start_time)} · {c.name}
                    </span>
                    <span className="text-xs text-zinc-500">{done ? "Done" : `Class ${i + 1} of ${b.lessons}`}</span>
                  </li>
                );
              })}
              {!planSessions.length && <li className="px-4 py-3 text-sm text-zinc-400">No classes left this term.</li>}
            </ul>
          )}
          {limit > 0 && (
            <ul className="divide-y divide-line rounded-xl border border-line">
              {upcoming.slice(0, 12).map(({ c, date }) => {
                const cancelled = missed.has(`${c.id}|${date}`);
                const tooLate = !noticeOk(date, c.start_time);
                return (
                  <li key={`${c.id}|${date}`} className="flex flex-col gap-2 px-4 py-3 text-sm sm:flex-row sm:items-center sm:justify-between">
                    <span className={cancelled ? "text-zinc-500 line-through" : "text-zinc-200"}>
                      <span className="font-medium text-white">{shortDate(date)}</span> · {formatTime(c.start_time)} · {c.name}
                    </span>
                    {cancelled ? (
                      <span className="text-xs font-semibold text-emerald-300">Cancelled · credit given</span>
                    ) : tooLate ? (
                      <span className="text-xs text-zinc-500">Less than {notice} hours away</span>
                    ) : used >= limit ? (
                      <span className="text-xs text-zinc-500">No credits left</span>
                    ) : (
                      <ActionForm action={cancelSession} confirm={`Cancel ${b.students.full_name}'s class on ${shortDate(date)}? You'll get a class credit for a make-up. This uses ${used + 1} of ${limit} cancellations for the term.`}>
                        <input type="hidden" name="booking_id" value={b.id} />
                        <input type="hidden" name="class_id" value={c.id} />
                        <input type="hidden" name="date" value={date} />
                        <SubmitButton variant="ghost" pendingText="Cancelling…" className="!px-3.5 !py-1.5 !text-xs">
                          Can&apos;t make it
                        </SubmitButton>
                      </ActionForm>
                    )}
                  </li>
                );
              })}
              {!upcoming.length && <li className="px-4 py-3 text-sm text-zinc-400">No more classes this term.</li>}
            </ul>
          )}
        </section>
      )}

      {allCredits.length > 0 && (
        <section className="card space-y-4 p-5 sm:p-6">
          <div>
            <h2 className="flex items-center gap-2 text-2xl font-bold">
              <Ticket className="h-5 w-5 text-brand-300" aria-hidden="true" /> Class credits & make-ups
            </h2>
            <p className="mt-1 text-sm text-zinc-400">Use each credit for one make-up session in any suitable class with a free place, by {shortDate(term.ends_on)}. Credits can&apos;t be carried over to another term.
              {allCredits.some((cr) => cr.kind === "late_join") && " You joined after the term started, so classes you missed before joining are credited here."}
            </p>
          </div>
          <ul className="space-y-3">
            {allCredits.map((cr) => {
              const missedClass = classById.get(cr.class_id);
              const makeupClass = cr.makeup_class_id ? classById.get(cr.makeup_class_id) : null;
              return (
                <li key={cr.id} className="rounded-xl border border-line p-4 text-sm">
                  <p className="text-zinc-400">
                    {cr.kind === "late_join" ? "Credit for" : "Credit from"} <span className="text-white">{shortDate(cr.missed_on)}</span>
                    {missedClass ? ` · ${missedClass.name}` : ""}
                    {cr.kind === "late_join" && " (before you joined)"}
                  </p>
                  {cr.makeup_on && makeupClass ? (
                    <div className="mt-2 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                      <p className="font-medium text-emerald-300">
                        Make-up booked: {shortDate(cr.makeup_on)} · {formatTime(makeupClass.start_time)} · {makeupClass.name}
                      </p>
                      {noticeOk(cr.makeup_on, makeupClass.start_time) && (
                        <ActionForm action={cancelMakeup} confirm="Cancel this make-up? Your credit will be available again.">
                          <input type="hidden" name="credit_id" value={cr.id} />
                          <SubmitButton variant="ghost" pendingText="Cancelling…" className="!px-3.5 !py-1.5 !text-xs">
                            Change make-up
                          </SubmitButton>
                        </ActionForm>
                      )}
                    </div>
                  ) : !active ? (
                    <p className="mt-2 text-zinc-500">This booking is no longer active.</p>
                  ) : Object.keys(byDate).length ? (
                    <ActionForm action={bookMakeup} className="mt-2 flex flex-col gap-2 sm:flex-row sm:items-center">
                      <input type="hidden" name="credit_id" value={cr.id} />
                      <select name="session" required defaultValue="" className="w-full rounded-lg border border-line bg-ink px-3 py-2 text-white focus:border-brand-300 focus:outline-none sm:flex-1">
                        <option value="" disabled>
                          Choose a make-up session…
                        </option>
                        {Object.entries(byDate).map(([date, list]) => (
                          <optgroup key={date} label={shortDate(date)}>
                            {list.map(({ c }) => (
                              <option key={c.id} value={`${c.id}|${date}`}>
                                {shortDate(date)} · {formatTime(c.start_time)} – {formatTime(c.end_time)} · {c.name}
                              </option>
                            ))}
                          </optgroup>
                        ))}
                      </select>
                      <SubmitButton pendingText="Booking…" className="!py-2 !text-xs">
                        Book make-up
                      </SubmitButton>
                    </ActionForm>
                  ) : (
                    <p className="mt-2 text-zinc-500">No sessions with free places right now. Check back later.</p>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {active && (
        <section className="card space-y-4 p-5 sm:p-6">
          <div>
            <h2 className="flex items-center gap-2 text-2xl font-bold">
              <RefreshCcw className="h-5 w-5 text-brand-300" aria-hidden="true" /> Upgrade plan
            </h2>
            <p className="mt-1 text-sm text-zinc-400">Move to a bigger plan this term. You keep your current classes and only pay the difference.</p>
          </div>
          {canUpgrade ? (
            <UpgradePanel
              bookingId={b.id}
              currentPlan={b.plan_name}
              currentClassCount={mine.length}
              options={options}
              classes={upgradeClasses}
              cardAllowed={cardEnabled && b.payment_status === "paid"}
              cardNote={cardEnabled && b.payment_status !== "paid" ? "Card payment is available once your original payment has been approved." : null}
              reference={`${b.students.full_name} ${term.name}`}
            />
          ) : (
            <p className="text-sm text-zinc-400">{termOver ? "This term has finished." : "You can upgrade once this booking's payment is sorted."}</p>
          )}
        </section>
      )}

      <p className="text-sm text-zinc-500">Bookings can&apos;t be cancelled or refunded. For anything else, contact the academy.</p>
    </div>
  );
}
