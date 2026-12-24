import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@supabase/supabase-js";
import { CalendarDays, Clock, Users } from "lucide-react";
import { ButtonLink, PageHero, SectionHeading } from "@/components/ui";
import { isSupabaseConfigured, supabaseKey, supabaseUrl } from "@/lib/supabase/config";
import { dayName, formatPrice, formatTime, termDates } from "@/lib/portal/format";
import { classesRule, perClassBreakdown, type BookingTerm, type ClassPlace, type Plan } from "@/lib/booking/types";
import type { AcademyClass } from "@/lib/portal/types";
import { site } from "@/content/site";

// Public: anyone can see a program's plans, prices and class times. Logging in is only needed to book.
export const revalidate = 300;

type ProgramRow = { slug: string; name: string; audience: string; summary: string; image_url: string | null; booking_key: string | null; bookable: boolean };

const db = () => createClient(supabaseUrl, supabaseKey, { auth: { persistSession: false, autoRefreshToken: false } });

async function getProgram(slug: string) {
  if (!isSupabaseConfigured) return null;
  const { data } = await db()
    .from("academy_programs")
    .select("slug, name, audience, summary, image_url, booking_key, bookable")
    .eq("slug", slug)
    .maybeSingle<ProgramRow>();
  return data;
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const p = await getProgram((await params).slug);
  return p ? { title: `${p.name} | Academy`, description: p.summary } : {};
}

const ages = (c: AcademyClass) =>
  c.min_age == null && c.max_age == null ? null : c.max_age == null ? `Ages ${c.min_age}+` : c.min_age == null ? `Up to ${c.max_age}` : `Ages ${c.min_age}–${c.max_age}`;

export default async function ProgramPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const program = await getProgram(slug);
  if (!program?.booking_key || !program.bookable) notFound();
  const key = program.booking_key;
  const supabase = db();

  const { data: term } = await supabase.from("terms").select("*").eq("status", "open").maybeSingle<BookingTerm>();
  const [{ data: plans }, { data: classes }, { data: places }] = term
    ? await Promise.all([
        supabase.from("plans").select("*").eq("term_id", term.id).eq("program", key).eq("active", true).order("sort_order").returns<Plan[]>(),
        supabase.from("classes").select("*").eq("term_id", term.id).eq("program", key).eq("is_published", true).returns<AcademyClass[]>(),
        supabase.rpc("class_places", { p_term_id: term.id }),
      ])
    : [{ data: [] as Plan[] }, { data: [] as AcademyClass[] }, { data: [] }];

  // Monday first, Sunday last, then by start time. Invite-only classes aren't listed publicly.
  const list = (classes ?? [])
    .filter((c) => !c.invite_only)
    .sort((a, b) => ((a.day_of_week + 6) % 7) - ((b.day_of_week + 6) % 7) || a.start_time.localeCompare(b.start_time));
  const left = (c: AcademyClass) => Math.max(0, c.capacity - (((places ?? []) as ClassPlace[]).find((p) => p.class_id === c.id)?.enrolled ?? 0));
  const bookHref = `/portal/book?program=${encodeURIComponent(key)}`;
  const open = !!term && (plans ?? []).length > 0 && list.length > 0;

  return (
    <>
      <PageHero eyebrow={program.audience || "Academy"} title={program.name} intro={program.summary} image={program.image_url || undefined}>
        <div className="flex flex-wrap gap-3">
          {open ? <ButtonLink href={bookHref}>Book now</ButtonLink> : <ButtonLink href="/contact">Ask about this program</ButtonLink>}
          <ButtonLink href="/academy#programs" variant="ghost">
            All programs
          </ButtonLink>
        </div>
      </PageHero>

      {!open ? (
        <section className="section">
          <div className="container-x max-w-3xl text-center">
            <h2 className="text-3xl font-bold">Enrolments open soon</h2>
            <p className="mt-3 text-zinc-400">
              {program.name} classes for the next term aren&apos;t open for booking yet. Contact us at{" "}
              <a href={`mailto:${site.contact.email}`} className="text-brand-300 hover:text-white">
                {site.contact.email}
              </a>{" "}
              or {site.contact.phones[1].display} and we&apos;ll let you know when they open.
            </p>
          </div>
        </section>
      ) : (
        <>
          <section className="section">
            <div className="container-x">
              <SectionHeading eyebrow={term!.name} title="Plans and prices" intro={`${termDates(term!)}. Choose a plan when you book.`} />
              <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {(plans ?? []).map((p) => (
                  <li key={p.id} className={`card flex flex-col p-6 ${p.is_main ? "border-brand/60" : ""}`}>
                    {p.is_main && <span className="mb-2 self-start rounded-full bg-brand/20 px-2.5 py-0.5 text-xs text-brand-300">Recommended</span>}
                    <h3 className="font-display text-xl font-bold uppercase">{p.name}</h3>
                    <p className="mt-1 text-3xl font-bold text-white">{formatPrice(p.price_cents)}</p>
                    <p className="text-sm text-zinc-500">{perClassBreakdown(p) ?? `${p.lessons} classes`} · per term</p>
                    {p.description && <p className="mt-3 text-sm text-zinc-300">{p.description}</p>}
                    <p className="mt-3 text-sm text-zinc-400">
                      {classesRule(p)} · {p.makeup_limit ? `${p.makeup_limit} make-ups` : "No make-ups"}
                    </p>
                  </li>
                ))}
              </ul>
            </div>
          </section>

          <section className="section border-t border-line bg-ink-2">
            <div className="container-x">
              <SectionHeading eyebrow="Timetable" title="Classes" intro="Pick your classes when you book. Full classes take waiting-list bookings." />
              <ul className="grid gap-3 md:grid-cols-2">
                {list.map((c) => {
                  const n = left(c);
                  return (
                    <li key={c.id} className="card p-5">
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <p className="font-display text-lg font-bold uppercase text-white">{c.name}</p>
                          <p className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-zinc-300">
                            <span className="inline-flex items-center gap-1.5">
                              <CalendarDays className="h-4 w-4 text-brand-300" aria-hidden="true" /> {dayName(c.day_of_week)}
                            </span>
                            <span className="inline-flex items-center gap-1.5">
                              <Clock className="h-4 w-4 text-brand-300" aria-hidden="true" /> {formatTime(c.start_time)} – {formatTime(c.end_time)}
                            </span>
                          </p>
                        </div>
                        <span className={`shrink-0 rounded-full px-2.5 py-1 text-xs ${n > 0 ? "bg-emerald-500/15 text-emerald-300" : "bg-amber-400/15 text-amber-200"}`}>
                          {n > 0 ? `${n} place${n === 1 ? "" : "s"} left` : "Full · waiting list"}
                        </span>
                      </div>
                      <p className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-zinc-400">
                        <span className="inline-flex items-center gap-1.5">
                          <Users className="h-4 w-4" aria-hidden="true" /> {c.levels?.length ? c.levels.join(", ") : "All levels"}
                        </span>
                        {ages(c) && <span>{ages(c)}</span>}
                        {c.coach && <span>Coach {c.coach}</span>}
                      </p>
                      {c.description && <p className="mt-2 text-sm text-zinc-400">{c.description}</p>}
                    </li>
                  );
                })}
              </ul>
              <div className="mt-10 flex flex-col items-start gap-3 sm:flex-row sm:items-center">
                <ButtonLink href={bookHref}>Book now</ButtonLink>
                <p className="text-sm text-zinc-400">
                  You&apos;ll log in or create a free account to book.{" "}
                  <Link href="/portal/camps" className="text-brand-300 hover:text-white">
                    Want a trial lesson first?
                  </Link>
                </p>
              </div>
            </div>
          </section>
        </>
      )}
    </>
  );
}
