import type { Metadata } from "next";
import Link from "next/link";
import { AlertCircle, CalendarClock, CalendarDays, History, UserCheck } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { requireAdmin } from "@/lib/portal/auth";
import { formatPrice, formatTime } from "@/lib/portal/format";
import {
  BOOKING_STATUS_LABELS,
  CHANGE_LABELS,
  addDays,
  bookingStatusClass,
  brisbaneToday,
  shortDate,
  type Booking,
  type BookingTerm,
  type ChangeEntry,
} from "@/lib/booking/types";
import type { AcademyClass } from "@/lib/portal/types";

export const metadata: Metadata = { title: "Today" };

const UPCOMING_DAYS = 7;

type Credit = { id: string; class_id: string; missed_on: string; makeup_class_id: string | null; makeup_on: string | null; students: { full_name: string } };
type Enrolled = { class_id: string; students: { full_name: string } };
type NewBooking = Pick<Booking, "id" | "reference" | "plan_name" | "status" | "total_cents" | "created_at"> & { students: { full_name: string }; profiles: { full_name: string } };
type ChangeBooking = { id: string; reference: string; students: { full_name: string }; profiles: { full_name: string } };

const time = (iso: string) => new Date(iso).toLocaleTimeString("en-AU", { timeZone: "Australia/Brisbane", hour: "numeric", minute: "2-digit" });

export default async function AdminTodayPage() {
  await requireAdmin();
  const supabase = await createClient();
  const today = brisbaneToday();
  const until = addDays(today, UPCOMING_DAYS);
  const dayStart = `${today}T00:00:00+10:00`;
  const dow = new Date(`${today}T00:00:00Z`).getUTCDay();

  const { data: terms } = await supabase.from("terms").select("id, name, starts_on, ends_on").lte("starts_on", until).gte("ends_on", today).returns<Pick<BookingTerm, "id" | "name" | "starts_on" | "ends_on">[]>();
  const termIds = (terms ?? []).map((t) => t.id);
  const termById = new Map((terms ?? []).map((t) => [t.id, t]));

  const [{ data: classes }, { data: changes }, { data: newBookings }, { data: away }, { data: makeups }, review, waiting, owing] = await Promise.all([
    termIds.length
      ? supabase.from("classes").select("*").in("term_id", termIds).eq("is_published", true).order("start_time").returns<AcademyClass[]>()
      : Promise.resolve({ data: [] as AcademyClass[] }),
    supabase.from("audit_log").select("id, action, created_at, entity_id, after").in("action", Object.keys(CHANGE_LABELS)).gte("created_at", dayStart).order("created_at", { ascending: false }).returns<ChangeEntry[]>(),
    supabase
      .from("bookings")
      .select("id, reference, plan_name, status, total_cents, created_at, students(full_name), profiles(full_name)")
      .gte("created_at", dayStart)
      .not("status", "in", "(expired)")
      .order("created_at", { ascending: false })
      .returns<NewBooking[]>(),
    supabase.from("class_credits").select("id, class_id, missed_on, makeup_class_id, makeup_on, students(full_name)").gte("missed_on", today).lte("missed_on", until).order("missed_on").returns<Credit[]>(),
    supabase.from("class_credits").select("id, class_id, missed_on, makeup_class_id, makeup_on, students(full_name)").gte("makeup_on", today).lte("makeup_on", until).order("makeup_on").returns<Credit[]>(),
    supabase.from("bookings").select("id", { count: "exact", head: true }).in("payment_status", ["receipt_uploaded", "part_paid", "processing"]).not("status", "in", "(cancelled,expired)"),
    supabase.from("bookings").select("id", { count: "exact", head: true }).eq("status", "waitlisted"),
    supabase.from("bookings").select("id", { count: "exact", head: true }).in("status", ["reserved", "confirmed"]).eq("payment_status", "pending"),
  ]);

  const classById = new Map((classes ?? []).map((c) => [c.id, c]));
  const changeIds = [...new Set((changes ?? []).map((c) => c.entity_id))];
  const { data: changeBookings } = changeIds.length
    ? await supabase.from("bookings").select("id, reference, students(full_name), profiles(full_name)").in("id", changeIds).returns<ChangeBooking[]>()
    : { data: [] as ChangeBooking[] };
  const bookingById = new Map((changeBookings ?? []).map((b) => [b.id, b]));

  // Today's sessions: classes on today's weekday in a term that is running today.
  const todays = (classes ?? []).filter((c) => {
    const t = termById.get(c.term_id);
    return c.day_of_week === dow && t && t.starts_on <= today && t.ends_on >= today;
  });
  const { data: roster } = todays.length
    ? await supabase.from("enrolments").select("class_id, students(full_name)").in("class_id", todays.map((c) => c.id)).eq("status", "enrolled").returns<Enrolled[]>()
    : { data: [] as Enrolled[] };

  // Upcoming changes after today, grouped by date.
  const upcoming = [
    ...(away ?? []).filter((a) => a.missed_on > today).map((a) => ({ id: `a-${a.id}`, date: a.missed_on, classId: a.class_id, name: a.students.full_name, kind: "away" as const })),
    ...(makeups ?? []).filter((m) => m.makeup_on! > today).map((m) => ({ id: `m-${m.id}`, date: m.makeup_on!, classId: m.makeup_class_id!, name: m.students.full_name, kind: "makeup" as const })),
  ].sort((x, y) => x.date.localeCompare(y.date) || (classById.get(x.classId)?.start_time ?? "").localeCompare(classById.get(y.classId)?.start_time ?? ""));
  const upcomingByDate = upcoming.reduce<Record<string, typeof upcoming>>((acc, u) => ((acc[u.date] ??= []).push(u), acc), {});

  // Next 7 days at a glance: classes running, who is away, who is coming for a make-up.
  const week = Array.from({ length: UPCOMING_DAYS }, (_, i) => addDays(today, i + 1)).map((date) => {
    const d = new Date(`${date}T00:00:00Z`).getUTCDay();
    const running = (classes ?? []).filter((c) => {
      const t = termById.get(c.term_id);
      return c.day_of_week === d && t && t.starts_on <= date && t.ends_on >= date;
    }).length;
    const list = upcomingByDate[date] ?? [];
    return { date, running, away: list.filter((u) => u.kind === "away").length, makeups: list.filter((u) => u.kind === "makeup").length };
  });

  const attention = [
    { label: "Receipts to review", count: review.count ?? 0, href: "/portal/admin/bookings?show=review" },
    { label: "On the waiting list", count: waiting.count ?? 0, href: "/portal/admin/bookings?show=waitlisted" },
    { label: "Card balance owing", count: owing.count ?? 0, href: "/portal/admin/bookings?show=unpaid" },
  ];

  return (
    <div className="space-y-8">
      <div>
        <p className="eyebrow mb-2">Admin</p>
        <h1 className="text-4xl font-bold">Today</h1>
        <p className="mt-1 text-zinc-400">
          {new Date(`${today}T00:00:00Z`).toLocaleDateString("en-AU", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" })}
        </p>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        {attention.map((a) => (
          <Link key={a.label} href={a.href} className={`card flex items-center justify-between gap-3 p-5 hover:border-white/30 ${a.count ? "border-amber-500/40" : ""}`}>
            <span className="text-sm text-zinc-300">{a.label}</span>
            <span className={`font-display text-3xl font-bold ${a.count ? "text-amber-300" : "text-zinc-500"}`}>{a.count}</span>
          </Link>
        ))}
      </div>

      <section className="space-y-3">
        <h2 className="flex items-center gap-2 text-2xl font-bold">
          <CalendarDays className="h-5 w-5 text-brand-300" aria-hidden="true" /> Next 7 days
        </h2>
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7">
          {week.map((d) => {
            const changed = d.away + d.makeups > 0;
            return (
              <li key={d.date}>
                <a
                  href={changed ? `#d-${d.date}` : undefined}
                  className={`card block h-full p-4 text-sm ${changed ? "border-amber-500/40 hover:border-white/30" : ""}`}
                >
                  <span className="block font-semibold text-white">{shortDate(d.date)}</span>
                  <span className="block text-xs text-zinc-500">
                    {d.running ? `${d.running} class${d.running === 1 ? "" : "es"}` : "No classes"}
                  </span>
                  <span className="mt-3 flex items-baseline justify-between gap-2">
                    <span className="text-xs text-zinc-400">Away</span>
                    <span className={`font-display text-xl font-bold ${d.away ? "text-amber-300" : "text-zinc-600"}`}>{d.away}</span>
                  </span>
                  <span className="flex items-baseline justify-between gap-2">
                    <span className="text-xs text-zinc-400">Make-ups</span>
                    <span className={`font-display text-xl font-bold ${d.makeups ? "text-emerald-300" : "text-zinc-600"}`}>{d.makeups}</span>
                  </span>
                </a>
              </li>
            );
          })}
        </ul>
      </section>

      <section className="space-y-3">
        <h2 className="flex items-center gap-2 text-2xl font-bold">
          <UserCheck className="h-5 w-5 text-brand-300" aria-hidden="true" /> Today&apos;s classes
        </h2>
        {todays.length ? (
          <div className="grid gap-4 lg:grid-cols-2">
            {todays.map((c) => {
              const booked = (roster ?? []).filter((r) => r.class_id === c.id).map((r) => r.students.full_name);
              const out = (away ?? []).filter((a) => a.class_id === c.id && a.missed_on === today).map((a) => a.students.full_name);
              const extra = (makeups ?? []).filter((m) => m.makeup_class_id === c.id && m.makeup_on === today).map((m) => m.students.full_name);
              const expected = booked.filter((n) => !out.includes(n)).concat(extra);
              return (
                <div key={c.id} className="card p-5">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <Link href={`/portal/admin/classes/${c.id}`} className="text-lg font-bold text-white hover:text-brand-300">
                        {c.name}
                      </Link>
                      <p className="text-sm text-zinc-400">
                        {formatTime(c.start_time)} – {formatTime(c.end_time)}
                        {c.coach ? ` · Coach ${c.coach}` : ""}
                      </p>
                    </div>
                    <span className="shrink-0 text-right">
                      <span className="block font-display text-2xl font-bold text-white">
                        {expected.length}/{c.capacity}
                      </span>
                      <span className="text-xs text-zinc-500">expected</span>
                    </span>
                  </div>
                  <ul className="mt-3 flex flex-wrap gap-1.5 text-xs">
                    {booked.map((n) => (
                      <li key={`b-${n}`} className={`rounded-full px-2.5 py-1 ${out.includes(n) ? "bg-amber-500/15 text-amber-300 line-through" : "bg-white/10 text-zinc-200"}`}>
                        {n}
                        {out.includes(n) && <span className="no-underline"> · away</span>}
                      </li>
                    ))}
                    {extra.map((n) => (
                      <li key={`m-${n}`} className="rounded-full bg-emerald-500/15 px-2.5 py-1 text-emerald-300">
                        {n} · make-up
                      </li>
                    ))}
                    {!booked.length && !extra.length && <li className="text-zinc-500">No one booked.</li>}
                  </ul>
                </div>
              );
            })}
          </div>
        ) : (
          <p className="card p-6 text-sm text-zinc-400">No classes today.</p>
        )}
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="space-y-3">
          <h2 className="flex items-center gap-2 text-2xl font-bold">
            <History className="h-5 w-5 text-brand-300" aria-hidden="true" /> Changes today
          </h2>
          <ul className="card divide-y divide-line text-sm">
            {(newBookings ?? []).map((b) => (
              <li key={`n-${b.id}`} className="flex items-start justify-between gap-3 px-4 py-3">
                <span className="min-w-0">
                  <span className="font-semibold text-white">New booking</span>
                  <span className="text-zinc-300">
                    {" · "}
                    {b.students.full_name} · {b.plan_name} · {formatPrice(b.total_cents)}
                  </span>
                  <span className="block text-xs text-zinc-500">
                    {b.profiles.full_name} · {time(b.created_at)} ·{" "}
                    <span className={`rounded-full px-1.5 py-0.5 ${bookingStatusClass(b.status)}`}>{BOOKING_STATUS_LABELS[b.status]}</span>
                  </span>
                </span>
                <Link href={`/portal/admin/bookings/${b.id}`} className="shrink-0 font-mono text-xs text-brand-300 hover:text-white">
                  {b.reference}
                </Link>
              </li>
            ))}
            {(changes ?? []).map((c) => {
              const b = bookingById.get(c.entity_id);
              const kind = CHANGE_LABELS[c.action];
              const a = c.after ?? {};
              return (
                <li key={c.id} className="flex items-start justify-between gap-3 px-4 py-3">
                  <span className="min-w-0">
                    <span className={`font-semibold ${kind?.tone ?? "text-white"}`}>{kind?.label ?? c.action}</span>
                    <span className="text-zinc-300">
                      {" · "}
                      {a.student ?? b?.students.full_name}
                      {a.date && ` · ${shortDate(a.date)}`}
                      {a.start_time && ` · ${formatTime(a.start_time)}`}
                      {a.class && ` · ${a.class}`}
                      {a.plan && ` → ${a.plan}`}
                      {a.due_cents != null && a.due_cents > 0 && ` (+${formatPrice(a.due_cents)})`}
                    </span>
                    <span className="block text-xs text-zinc-500">
                      {b?.profiles.full_name} · {time(c.created_at)}
                    </span>
                  </span>
                  {b && (
                    <Link href={`/portal/admin/bookings/${b.id}`} className="shrink-0 font-mono text-xs text-brand-300 hover:text-white">
                      {b.reference}
                    </Link>
                  )}
                </li>
              );
            })}
            {!(newBookings ?? []).length && !(changes ?? []).length && <li className="px-4 py-8 text-center text-zinc-400">No changes yet today.</li>}
          </ul>
          <Link href="/portal/admin/bookings?show=changes" className="inline-block text-sm text-brand-300 hover:text-white">
            All recent parent changes →
          </Link>
        </section>

        <section className="space-y-3">
          <h2 className="flex items-center gap-2 text-2xl font-bold">
            <CalendarClock className="h-5 w-5 text-brand-300" aria-hidden="true" /> Upcoming changes
          </h2>
          <p className="text-sm text-zinc-400">Who&apos;s away and who&apos;s coming for a make-up over the next {UPCOMING_DAYS} days.</p>
          {Object.keys(upcomingByDate).length ? (
            <div className="space-y-3">
              {Object.entries(upcomingByDate).map(([date, list]) => (
                <div key={date} id={`d-${date}`} className="card scroll-mt-24 p-4 text-sm">
                  <p className="flex items-center gap-2 font-semibold text-white">
                    <CalendarDays className="h-4 w-4 text-zinc-400" aria-hidden="true" /> {shortDate(date)}
                  </p>
                  <ul className="mt-2 space-y-1">
                    {list.map((u) => {
                      const c = classById.get(u.classId);
                      return (
                        <li key={u.id} className="flex justify-between gap-3">
                          <span className="text-zinc-300">
                            {u.name}
                            {c && <span className="text-zinc-500"> · {formatTime(c.start_time)} {c.name}</span>}
                          </span>
                          <span className={`shrink-0 text-xs font-semibold ${u.kind === "away" ? "text-amber-300" : "text-emerald-300"}`}>{u.kind === "away" ? "Away" : "Make-up"}</span>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              ))}
            </div>
          ) : (
            <p className="card flex items-center gap-2 p-6 text-sm text-zinc-400">
              <AlertCircle className="h-4 w-4" aria-hidden="true" /> No upcoming absences or make-ups.
            </p>
          )}
        </section>
      </div>
    </div>
  );
}
