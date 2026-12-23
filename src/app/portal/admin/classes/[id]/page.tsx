import { getBookingPrograms } from "@/lib/booking/programs";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { requireAdmin } from "@/lib/portal/auth";
import { ageFromDob, classTime, dayName, nameDayMismatch } from "@/lib/portal/format";
import { ClassForm } from "@/components/portal/ClassForm";
import { PaymentSelect } from "@/components/portal/PaymentSelect";
import { AdminWithdrawButton } from "@/components/portal/AdminWithdrawButton";
import { ActionForm, SubmitButton } from "@/components/portal/forms";
import { deleteClass } from "../../actions";
import type { AcademyClass, Enrolment, Profile, Student, Term } from "@/lib/portal/types";
import { BOOKING_PAYMENT_LABELS, brisbaneToday, shortDate, type BookingPayment } from "@/lib/booking/types";

type SessionChange = { id: string; missed_on: string; students: { full_name: string } };

export const metadata: Metadata = { title: "Class roster" };

type RosterRow = Enrolment & {
  students: Pick<Student, "full_name" | "date_of_birth" | "notes" | "level" | "medical" | "photo_consent"> & { profiles: Pick<Profile, "full_name" | "email" | "phone"> };
  bookings: { id: string; reference: string; plan_name: string; payment_status: BookingPayment } | null;
};

export default async function ClassAdminPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ created?: string }>;
}) {
  await requireAdmin();
  const { id } = await params;
  const { created } = await searchParams;
  const supabase = await createClient();

  const today = brisbaneToday();
  const [{ data: cls }, { data: terms }, { data: roster }, { data: away }, { data: makeups }] = await Promise.all([
    supabase.from("classes").select("*").eq("id", id).maybeSingle<AcademyClass>(),
    supabase.from("terms").select("*").order("starts_on", { ascending: false }).returns<Term[]>(),
    supabase
      .from("enrolments")
      .select("*, students(full_name, date_of_birth, notes, level, medical, photo_consent, profiles(full_name, email, phone)), bookings(id, reference, plan_name, payment_status)")
      .eq("class_id", id)
      .order("created_at")
      .returns<RosterRow[]>(),
    supabase.from("class_credits").select("id, missed_on, students(full_name)").eq("class_id", id).gte("missed_on", today).order("missed_on").returns<SessionChange[]>(),
    supabase.from("class_credits").select("id, makeup_on, students(full_name)").eq("makeup_class_id", id).gte("makeup_on", today).order("makeup_on").returns<(Omit<SessionChange, "missed_on"> & { makeup_on: string })[]>(),
  ]);
  if (!cls) notFound();

  const enrolled = (roster ?? []).filter((r) => r.status === "enrolled");
  const waitlisted = (roster ?? []).filter((r) => r.status === "waitlisted");
  const withdrawn = (roster ?? []).filter((r) => r.status === "withdrawn");

  const Person = ({ r }: { r: RosterRow }) => {
    const age = ageFromDob(r.students.date_of_birth);
    const parent = r.students.profiles;
    return (
      <div className="min-w-0">
        <p className="font-medium text-white">
          {r.students.full_name}
          {age != null && <span className="text-zinc-400"> · {age}</span>}
        </p>
        <p className="truncate text-xs text-zinc-400">
          {parent.full_name} ·{" "}
          <a href={`mailto:${parent.email}`} className="hover:text-white">
            {parent.email}
          </a>
          {parent.phone && (
            <>
              {" "}
              ·{" "}
              <a href={`tel:${parent.phone}`} className="hover:text-white">
                {parent.phone}
              </a>
            </>
          )}
        </p>
        {r.bookings && (
          <p className="text-xs text-zinc-400">
            <Link href={`/portal/admin/bookings/${r.bookings.id}`} className="text-brand-300 hover:text-white">
              {r.bookings.plan_name} · {r.bookings.reference}
            </Link>{" "}
            · {r.students.level ?? "level not set"} · {BOOKING_PAYMENT_LABELS[r.bookings.payment_status]}
          </p>
        )}
        {r.students.medical && r.students.medical.toLowerCase() !== "none" && <p className="mt-1 text-xs text-amber-200/80">Medical: {r.students.medical}</p>}
        {r.students.photo_consent === false && <p className="text-xs text-amber-200/80">No photos or videos</p>}
        {r.students.notes && <p className="mt-1 text-xs text-amber-200/80">Note: {r.students.notes}</p>}
      </div>
    );
  };

  return (
    <div className="space-y-8">
      <div>
        <Link href={`/portal/admin?term=${cls.term_id}`} className="text-sm text-zinc-400 hover:text-white">
          ← All classes
        </Link>
        <h1 className="mt-3 text-4xl font-bold">
          {cls.name}
          {cls.level && <span className="text-zinc-400"> · {cls.level}</span>}
        </h1>
        <p className="mt-1 text-zinc-400">
          {classTime(cls)} · {enrolled.length}/{cls.capacity} enrolled · {waitlisted.length} waitlisted
        </p>
        {nameDayMismatch(cls.name, cls.day_of_week) && (
          <p role="alert" className="mt-3 rounded-lg border border-amber-400/40 bg-amber-400/10 px-3 py-2 text-sm text-amber-200">
            The name says {nameDayMismatch(cls.name, cls.day_of_week)}, but this class runs on {dayName(cls.day_of_week)}, so parents see it under {dayName(cls.day_of_week)}. Change the day or the name below.
          </p>
        )}
        {created && <p className="mt-3 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 py-2 text-sm text-emerald-200">Class created.</p>}
      </div>

      <div className="grid gap-8 xl:grid-cols-[1.2fr_1fr]">
        <div className="space-y-8">
          <section className="card">
            <h2 className="border-b border-line px-5 py-4 text-xl font-bold">Enrolled ({enrolled.length})</h2>
            {enrolled.length ? (
              <ul className="divide-y divide-line">
                {enrolled.map((r) => (
                  <li key={r.id} className="flex flex-col gap-3 px-5 py-3 sm:flex-row sm:items-center sm:justify-between">
                    <Person r={r} />
                    <div className="flex shrink-0 items-center gap-2">
                      {!r.bookings && <PaymentSelect enrolmentId={r.id} value={r.payment_status} />}
                      <AdminWithdrawButton enrolmentId={r.id} name={r.students.full_name} />
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="px-5 py-6 text-zinc-400">Nobody enrolled yet.</p>
            )}
          </section>

          <section className="card">
            <h2 className="border-b border-line px-5 py-4 text-xl font-bold">Waitlist ({waitlisted.length})</h2>
            {waitlisted.length ? (
              <ol className="divide-y divide-line">
                {waitlisted.map((r, i) => (
                  <li key={r.id} className="flex flex-col gap-3 px-5 py-3 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex min-w-0 gap-3">
                      <span className="font-display text-lg text-amber-300">{i + 1}</span>
                      <Person r={r} />
                    </div>
                    <AdminWithdrawButton enrolmentId={r.id} name={r.students.full_name} />
                  </li>
                ))}
              </ol>
            ) : (
              <p className="px-5 py-6 text-zinc-400">No one is waiting. Waiting-list bookings are moved into the class from their booking page.</p>
            )}
          </section>

          {((away ?? []).length > 0 || (makeups ?? []).length > 0) && (
            <section className="card">
              <h2 className="border-b border-line px-5 py-4 text-xl font-bold">Upcoming changes</h2>
              <ul className="divide-y divide-line text-sm">
                {[
                  ...(away ?? []).map((a) => ({ id: a.id, date: a.missed_on, name: a.students.full_name, kind: "away" as const })),
                  ...(makeups ?? []).map((m) => ({ id: m.id, date: m.makeup_on, name: m.students.full_name, kind: "makeup" as const })),
                ]
                  .sort((x, y) => x.date.localeCompare(y.date))
                  .map((c) => (
                    <li key={`${c.kind}-${c.id}`} className="flex justify-between gap-3 px-5 py-2.5">
                      <span className="text-zinc-200">
                        <span className="font-medium text-white">{shortDate(c.date)}</span> · {c.name}
                      </span>
                      <span className={c.kind === "away" ? "text-amber-300" : "text-emerald-300"}>{c.kind === "away" ? "Away (credit)" : "Make-up"}</span>
                    </li>
                  ))}
              </ul>
            </section>
          )}

          {withdrawn.length > 0 && (
            <details className="card px-5 py-4">
              <summary className="cursor-pointer text-sm text-zinc-400">Withdrawn ({withdrawn.length})</summary>
              <ul className="mt-3 space-y-2">
                {withdrawn.map((r) => (
                  <li key={r.id}>
                    <Person r={r} />
                  </li>
                ))}
              </ul>
            </details>
          )}
        </div>

        <section className="space-y-4">
          <div className="card p-6">
            <h2 className="mb-5 text-xl font-bold">Class details</h2>
            <ClassForm terms={terms ?? []} programs={await getBookingPrograms(supabase)} cls={cls} />
          </div>
          <ActionForm action={deleteClass} confirm="Delete this class? This can't be undone." className="card p-5">
            <input type="hidden" name="id" value={cls.id} />
            <p className="mb-3 text-sm text-zinc-400">Delete this class. Only possible when nobody is enrolled or waitlisted.</p>
            <SubmitButton variant="danger" pendingText="Deleting…" className="!py-1.5 !text-xs">
              Delete class
            </SubmitButton>
          </ActionForm>
        </section>
      </div>
    </div>
  );
}
