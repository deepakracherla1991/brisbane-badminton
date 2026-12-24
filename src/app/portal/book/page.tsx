import { planPrograms } from "@/lib/booking/types";
import { getBookingPrograms } from "@/lib/booking/programs";
import type { Metadata } from "next";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { requireParent } from "@/lib/portal/auth";
import { termDates } from "@/lib/portal/format";
import { isSquareConfigured } from "@/lib/square";
import { isAdminClientConfigured } from "@/lib/supabase/admin";
import { sortFamily } from "@/lib/booking/server";
import { brisbaneToday, familyPlaces, type BookingTerm, type ClassPlace, type Plan } from "@/lib/booking/types";
import { BookingWizard, type WizardChild, type WizardClass } from "@/components/booking/BookingWizard";
import type { AcademyClass, Student } from "@/lib/portal/types";

export const metadata: Metadata = { title: "Book classes" };

export default async function BookPage({ searchParams }: { searchParams: Promise<{ child?: string; program?: string }> }) {
  const { child, program } = await searchParams;
  const profile = await requireParent(program ? `/portal/book?program=${encodeURIComponent(program)}` : "/portal/book");
  const supabase = await createClient();

  const { data: term } = await supabase.from("terms").select("*").eq("status", "open").maybeSingle<BookingTerm>();
  if (!term) {
    const { data: next } = await supabase.from("terms").select("name, starts_on, ends_on").in("status", ["draft", "closed"]).gte("ends_on", brisbaneToday()).order("starts_on").limit(1).maybeSingle<Pick<BookingTerm, "name" | "starts_on" | "ends_on">>();
    return (
      <div className="card mx-auto max-w-2xl p-8 text-center">
        <p className="eyebrow mb-2">Book classes</p>
        <h1 className="text-3xl font-bold">Enrolments are closed</h1>
        <p className="mt-3 text-zinc-400">
          New bookings aren&apos;t open right now.{next ? ` ${next.name} (${termDates(next)}) opens soon.` : ""} Your existing bookings are still on{" "}
          <Link href="/portal" className="text-brand-300 hover:text-white">
            your dashboard
          </Link>
          .
        </p>
      </div>
    );
  }

  const allPrograms = (await getBookingPrograms(supabase)).filter((p) => p.bookable);
  // Opened from a program card (?program=): only that program. Junior Academy Training includes the Advanced Squad.
  const only = allPrograms.find((p) => p.key === program);
  const programs = allPrograms
    .filter((p) => !only || p.key === only.key || (only.key === "kids" && p.key === "advanced"))
    .map((p) => ({ key: p.key, name: p.name }));
  // Program age limits apply to every program's classes, including ones reached through a shared plan.
  const programAges = Object.fromEntries(allPrograms.map((p) => [p.key, { min: p.minAge ?? null, max: p.maxAge ?? null }]));
  const [{ data: plans }, { data: classes }, { data: places }, { data: students }] = await Promise.all([
    supabase.from("plans").select("*").eq("term_id", term.id).eq("active", true).order("sort_order").returns<Plan[]>(),
    supabase.from("classes").select("*").eq("term_id", term.id).eq("is_published", true).order("day_of_week").order("start_time").returns<AcademyClass[]>(),
    supabase.rpc("class_places", { p_term_id: term.id }),
    supabase.from("students").select("*").eq("owner_id", profile.id).eq("active", true).returns<Student[]>(),
  ]);
  const family = sortFamily(students ?? []);
  const ids = family.map((s) => s.id);
  const [{ data: invites }, { data: booked }] = ids.length
    ? await Promise.all([
        supabase.from("squad_invites").select("student_id").in("student_id", ids).returns<{ student_id: string }[]>(),
        supabase.from("enrolments").select("student_id, class_id").in("student_id", ids).neq("status", "withdrawn").returns<{ student_id: string; class_id: string }[]>(),
      ])
    : [{ data: [] }, { data: [] }];

  const famPlaces = familyPlaces(family, brisbaneToday());
  const children: WizardChild[] = family.map((s) => ({
    id: s.id,
    name: s.full_name,
    dob: s.date_of_birth,
    level: s.level ?? null,
    position: famPlaces.get(s.id)?.position ?? 1,
    adult: famPlaces.get(s.id)?.adult ?? false,
    invited: (invites ?? []).some((x) => x.student_id === s.id),
    bookedClassIds: (booked ?? []).filter((b) => b.student_id === s.id).map((b) => b.class_id),
  }));
  const wizardClasses: WizardClass[] = (classes ?? []).map((c) => {
    const p = ((places ?? []) as ClassPlace[]).find((x) => x.class_id === c.id);
    return {
      id: c.id,
      name: c.name,
      level: c.level,
      levels: c.levels ?? [],
      inviteOnly: c.invite_only ?? false,
      program: c.program,
      day: c.day_of_week,
      start: c.start_time,
      end: c.end_time,
      coach: c.coach,
      placesLeft: Math.max(0, c.capacity - (p?.enrolled ?? 0)),
      minAge: c.min_age ?? null,
      maxAge: c.max_age ?? null,
    };
  });

  return (
    <div className="space-y-6">
      <div>
        <p className="eyebrow mb-2">Book classes</p>
        <h1 className="text-4xl font-bold">{term.name}</h1>
        <p className="mt-2 text-zinc-400">
          {termDates(term)} · Choose a player, then a plan, then their classes.
          {term.early_bird_deadline && brisbaneToday() <= term.early_bird_deadline && (
            <span className="text-emerald-300"> Early bird: ${term.early_bird_cents / 100} off eligible plans until {new Date(term.early_bird_deadline + "T00:00:00").toLocaleDateString("en-AU", { day: "numeric", month: "long" })}.</span>
          )}
        </p>
        {only && (
          <p className="mt-3 inline-flex flex-wrap items-center gap-x-2 rounded-full border border-line px-4 py-1.5 text-sm text-zinc-300">
            Showing <span className="font-semibold text-white">{only.name}</span> only.
            <Link href={child ? `/portal/book?child=${child}` : "/portal/book"} className="text-brand-300 hover:text-white">
              Show all programs
            </Link>
          </p>
        )}
      </div>
      <BookingWizard
        term={term}
        programs={programs}
        programAges={programAges}
        plans={(plans ?? []).filter((p) => planPrograms(p).some((k) => programs.some((g) => g.key === k)))}
        classes={wizardClasses}
        family={children}
        initialChildId={children.some((c) => c.id === child) ? child : undefined}
        cardEnabled={isSquareConfigured && isAdminClientConfigured}
        today={brisbaneToday()}
        hasPhone={!!profile.phone}
      />
    </div>
  );
}
