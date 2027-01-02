import Image from "next/image";
import Link from "next/link";
import { CalendarDays, Check, ClipboardList, CreditCard, GraduationCap, Mail, Phone, UserPlus, Users } from "lucide-react";
import { ButtonLink } from "@/components/ui";
import { dayName, formatPrice, formatTime, termDates } from "@/lib/portal/format";
import { classesRule, perClassBreakdown, type BookingTerm, type Plan } from "@/lib/booking/types";
import type { AcademyClass } from "@/lib/portal/types";
import { site } from "@/content/site";

export type ProgramViewClass = AcademyClass & { placesLeft: number };

const DAY_ORDER = [1, 2, 3, 4, 5, 6, 0];

function ageText(min: number | null | undefined, max: number | null | undefined) {
  if (min == null && max == null) return null;
  if (max == null) return `Ages ${min}+`;
  if (min == null) return `Up to age ${max}`;
  return `Ages ${min}–${max}`;
}

/** The public page for one academy program: what it is, its plans and prices, and its timetable. */
export function ProgramView({
  program,
  term,
  plans,
  classes,
  enrolHref,
}: {
  program: { name: string; audience: string; summary: string; image_url: string | null };
  term: BookingTerm | null;
  plans: Plan[];
  classes: ProgramViewClass[];
  enrolHref: string;
}) {
  const open = !!term && plans.length > 0 && classes.length > 0;
  const days = DAY_ORDER.filter((d) => classes.some((c) => c.day_of_week === d));
  const mins = classes.map((c) => c.min_age).filter((n): n is number => n != null);
  const maxes = classes.map((c) => c.max_age).filter((n): n is number => n != null);
  const ages = ageText(mins.length ? Math.min(...mins) : null, maxes.length === classes.length && maxes.length ? Math.max(...maxes) : null);
  const levels = [...new Set(classes.flatMap((c) => c.levels ?? []))];
  const fromPrice = plans.length ? Math.min(...plans.map((p) => p.price_cents)) : null;
  const phone = site.contact.phones[1] ?? site.contact.phones[0];

  const facts = [
    term && { icon: CalendarDays, label: term.name, value: termDates(term) },
    ages && { icon: Users, label: "Who", value: ages },
    levels.length > 0 && { icon: GraduationCap, label: "Levels", value: levels.length === 4 ? "All levels" : levels.join(", ") },
    days.length > 0 && { icon: ClipboardList, label: "Classes on", value: days.map((d) => dayName(d).slice(0, 3)).join(", ") },
  ].filter(Boolean) as { icon: typeof CalendarDays; label: string; value: string }[];

  return (
    <>
      {/* Hero: text and photo side by side */}
      <section className="relative overflow-hidden border-b border-line">
        <div className="absolute inset-0 bg-gradient-to-br from-brand/15 via-transparent to-transparent" />
        <div className="container-x relative grid items-center gap-10 py-12 sm:py-16 lg:grid-cols-[1.1fr_1fr] lg:gap-14 lg:py-20">
          <div>
            <Link href="/academy#programs" className="text-sm text-zinc-400 hover:text-white">
              ← All programs
            </Link>
            {program.audience && <p className="eyebrow mt-6 mb-3">{program.audience}</p>}
            <h1 className="text-4xl font-bold leading-[1.05] sm:text-6xl">{program.name}</h1>
            <p className="mt-5 max-w-xl text-lg leading-relaxed text-zinc-300">{program.summary}</p>
            {fromPrice != null && (
              <p className="mt-5 text-zinc-300">
                From <span className="text-2xl font-bold text-white">{formatPrice(fromPrice)}</span> <span className="text-zinc-400">per term</span>
              </p>
            )}
            <div className="mt-7 flex flex-wrap gap-3">
              {open ? <ButtonLink href={enrolHref}>Enrol now</ButtonLink> : <ButtonLink href="/contact">Ask about this program</ButtonLink>}
              <ButtonLink href="/portal/camps?program=trial" variant="ghost">
                Book a trial lesson
              </ButtonLink>
            </div>
          </div>
          {program.image_url && (
            <div className="relative aspect-[4/3] overflow-hidden rounded-3xl border border-line shadow-2xl shadow-black/40 lg:order-last">
              <Image src={program.image_url} alt={`${program.name} at Brisbane Badminton`} fill priority sizes="(min-width: 1024px) 45vw, 100vw" className="object-cover" />
            </div>
          )}
        </div>
        {facts.length > 0 && (
          <div className="relative border-t border-line bg-ink-2/80">
            <dl className="container-x grid grid-cols-2 gap-x-4 lg:grid-cols-4">
              {facts.map((f) => (
                <div key={f.label} className="flex items-center gap-3 py-4 sm:py-5">
                  <f.icon className="h-6 w-6 shrink-0 text-brand-300" strokeWidth={1.75} aria-hidden="true" />
                  <div>
                    <dt className="text-xs font-semibold uppercase tracking-wider text-zinc-500">{f.label}</dt>
                    <dd className="font-medium text-white">{f.value}</dd>
                  </div>
                </div>
              ))}
            </dl>
          </div>
        )}
      </section>

      {!open ? (
        <section className="section">
          <div className="container-x max-w-2xl text-center">
            <h2 className="text-3xl font-bold sm:text-4xl">Enrolments open soon</h2>
            <p className="mt-4 text-lg text-zinc-400">
              {program.name} classes for the next term aren&apos;t open yet. Get in touch and we&apos;ll let you know as soon as they are.
            </p>
            <ContactLinks phone={phone} />
          </div>
        </section>
      ) : (
        <>
          {/* How it works */}
          <section className="section pb-0">
            <div className="container-x">
              <h2 className="text-2xl font-bold sm:text-3xl">How enrolment works</h2>
              <ol className="mt-6 grid gap-4 md:grid-cols-3">
                {[
                  { icon: UserPlus, title: "Create your account", body: "Sign up free and add each player with their date of birth and level." },
                  { icon: ClipboardList, title: "Choose a plan and classes", body: "Pick how many classes a week, then the days and times that suit you." },
                  { icon: CreditCard, title: "Pay and you're in", body: "Pay by card, bank transfer or PlayOn voucher. We email your confirmation." },
                ].map((s, i) => (
                  <li key={s.title} className="card flex gap-4 p-5">
                    <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-brand/15 font-display text-lg font-bold text-brand-300">{i + 1}</span>
                    <div>
                      <h3 className="font-sans text-base font-bold normal-case tracking-normal text-white">{s.title}</h3>
                      <p className="mt-1 text-sm leading-relaxed text-zinc-400">{s.body}</p>
                    </div>
                  </li>
                ))}
              </ol>
            </div>
          </section>

          {/* Plans */}
          <section className="section">
            <div className="container-x">
              <div className="mb-8 max-w-2xl">
                <p className="eyebrow mb-3">{term!.name}</p>
                <h2 className="text-3xl font-bold sm:text-4xl">Plans and prices</h2>
                <p className="mt-3 text-zinc-400">Prices are for the whole term. You choose your plan when you enrol.</p>
              </div>
              <ul className={`grid gap-5 sm:grid-cols-2 ${plans.length === 4 ? "xl:grid-cols-4" : plans.length >= 3 ? "lg:grid-cols-3" : ""}`}>
                {plans.map((p) => {
                  const perks = [
                    classesRule(p),
                    perClassBreakdown(p) ?? `${p.lessons} classes in the term`,
                    p.makeup_limit ? `Up to ${p.makeup_limit} make-up classes` : "No make-up classes",
                    p.sibling_discount && "Sibling discount applies",
                    p.early_bird && term!.early_bird_cents > 0 && "Early bird discount applies",
                  ].filter(Boolean) as string[];
                  return (
                    <li key={p.id} className={`relative flex flex-col rounded-3xl border p-6 sm:p-7 ${p.is_main ? "border-brand bg-brand/[0.07] shadow-xl shadow-brand/10" : "border-line bg-ink-2"}`}>
                      {p.is_main && (
                        <span className="absolute -top-3 left-6 rounded-full bg-brand px-3 py-1 font-display text-xs font-semibold uppercase tracking-wider text-white">Recommended</span>
                      )}
                      <h3 className="font-display text-2xl font-bold uppercase tracking-wide text-white">{p.name}</h3>
                      <p className="mt-3">
                        <span className="text-4xl font-bold text-white">{formatPrice(p.price_cents)}</span>
                        <span className="ml-1.5 text-zinc-400">/ term</span>
                      </p>
                      {p.description && <p className="mt-3 text-sm leading-relaxed text-zinc-300">{p.description}</p>}
                      <ul className="mt-5 space-y-2.5 border-t border-line pt-5 text-sm">
                        {perks.map((t) => (
                          <li key={t} className="flex gap-2.5 text-zinc-200">
                            <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" aria-hidden="true" /> {t}
                          </li>
                        ))}
                      </ul>
                      <div className="mt-auto pt-6">
                        <ButtonLink href={enrolHref} variant={p.is_main ? "primary" : "ghost"} className="w-full">
                          Enrol now
                        </ButtonLink>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>
          </section>

          {/* Timetable */}
          <section className="section border-t border-line bg-ink-2">
            <div className="container-x">
              <div className="mb-8 max-w-2xl">
                <p className="eyebrow mb-3">Timetable</p>
                <h2 className="text-3xl font-bold sm:text-4xl">Class times</h2>
                <p className="mt-3 text-zinc-400">Choose your days and times when you enrol. Full classes take waiting-list bookings, and we let you know when a place opens.</p>
              </div>
              <div className="space-y-6">
                {days.map((d) => (
                  <div key={d}>
                    <h3 className="mb-3 font-display text-lg font-bold uppercase tracking-wider text-brand-300">{dayName(d)}</h3>
                    <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-ink">
                      {classes
                        .filter((c) => c.day_of_week === d)
                        .map((c) => {
                          const age = ageText(c.min_age, c.max_age);
                          return (
                            <li key={c.id} className="grid gap-2 p-4 sm:grid-cols-[9rem_1fr_auto] sm:items-center sm:gap-6 sm:px-6">
                              <p className="font-display text-lg font-semibold text-white tabular-nums">
                                {formatTime(c.start_time)} – {formatTime(c.end_time)}
                              </p>
                              <div>
                                <p className="font-semibold text-white">{c.name}</p>
                                <p className="mt-0.5 text-sm text-zinc-400">
                                  {[c.levels?.length && c.levels.length < 4 ? c.levels.join(", ") : "All levels", age, c.coach && `Coach ${c.coach}`].filter(Boolean).join(" · ")}
                                </p>
                              </div>
                              <span
                                className={`justify-self-start rounded-full px-3 py-1 text-xs font-medium sm:justify-self-end ${
                                  c.placesLeft > 3 ? "bg-emerald-500/15 text-emerald-300" : c.placesLeft > 0 ? "bg-amber-400/15 text-amber-200" : "bg-white/10 text-zinc-300"
                                }`}
                              >
                                {c.placesLeft > 0 ? `${c.placesLeft} place${c.placesLeft === 1 ? "" : "s"} left` : "Full – join the waiting list"}
                              </span>
                            </li>
                          );
                        })}
                    </ul>
                  </div>
                ))}
              </div>
            </div>
          </section>

          {/* Closing call to action */}
          <section className="section">
            <div className="container-x">
              <div className="rounded-3xl border border-line bg-gradient-to-br from-brand/20 via-ink-2 to-ink-2 px-6 py-12 text-center sm:px-12">
                <h2 className="text-3xl font-bold sm:text-4xl">Ready to join {program.name}?</h2>
                <p className="mx-auto mt-3 max-w-xl text-zinc-300">Enrol online in a few minutes. You&apos;ll log in or create a free account first.</p>
                <div className="mt-7 flex flex-wrap justify-center gap-3">
                  <ButtonLink href={enrolHref}>Enrol now</ButtonLink>
                  <ButtonLink href="/contact" variant="ghost">
                    Ask a question
                  </ButtonLink>
                </div>
                <ContactLinks phone={phone} />
              </div>
            </div>
          </section>
        </>
      )}
    </>
  );
}

function ContactLinks({ phone }: { phone: { number: string; display: string } }) {
  return (
    <p className="mt-6 flex flex-wrap justify-center gap-x-6 gap-y-2 text-sm text-zinc-400">
      <a href={`tel:${phone.number}`} className="inline-flex items-center gap-1.5 hover:text-white">
        <Phone className="h-4 w-4 text-brand-300" aria-hidden="true" /> {phone.display}
      </a>
      <a href={`mailto:${site.contact.email}`} className="inline-flex items-center gap-1.5 hover:text-white">
        <Mail className="h-4 w-4 text-brand-300" aria-hidden="true" /> {site.contact.email}
      </a>
    </p>
  );
}
