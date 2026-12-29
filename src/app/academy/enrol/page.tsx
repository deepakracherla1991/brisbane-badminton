import { getSiteImages } from "@/lib/site-images";
import { getOneOffPrices } from "@/lib/enrolment/prices";
import type { Metadata } from "next";
import Link from "next/link";
import { CalendarDays, Lock, MapPin, Mail, Phone } from "lucide-react";
import { PageHero } from "@/components/ui";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { getCurrentProfile } from "@/lib/portal/auth";
import { advancedSession, enrolmentTerm, familyDiscountNote, kidsSessions, openTerms, plans, programStructure, terms } from "@/content/enrolment";
import { site } from "@/content/site";

export const metadata: Metadata = {
  title: "Academy classes 2027",
  alternates: { canonical: "/academy/enrol" },
  description: `Brisbane Badminton Academy classes for ${enrolmentTerm.name}: weekly timetable, training plans, term dates and holiday camps. Enrol in the member portal.`,
};

const money = (cents: number) => `$${(cents / 100).toLocaleString("en-AU")}`;
const byDay = kidsSessions.reduce<Record<string, string[]>>((acc, s) => {
  (acc[s.day] ??= []).push(s.time);
  return acc;
}, {});

export default async function EnrolPage() {
  const img = await getSiteImages();
  const { campWeekCents } = await getOneOffPrices();
  const profile = isSupabaseConfigured ? await getCurrentProfile().catch(() => null) : null;
  const member = profile
    ? { name: profile.full_name, email: profile.email, phone: profile.phone ?? "", emergency: profile.emergency_contact ?? "", suburb: profile.suburb ?? "" }
    : null;

  return (
    <>
      <PageHero
        eyebrow="Academy classes"
        title={openTerms.length ? `${openTerms.map((t) => t.name).join(" & ")} enrolments open` : "Academy enrolment"}
        intro={`${openTerms.length ? `${enrolmentTerm.name}: ${enrolmentTerm.dates} (${enrolmentTerm.weeks} weeks). ` : ""}Group training, Advanced Squad, trial lessons and school holiday camps. Beginners welcome.`}
        image={img("enrol.hero")}
      />

      <section className="section">
        <div className="container-x space-y-10">
          {/* Term information */}
          <div className="grid gap-5 lg:grid-cols-3">
            <div className="card p-6">
              <h2 className="flex items-center gap-2 text-xl font-bold">
                <CalendarDays className="h-5 w-5 text-brand-300" aria-hidden="true" /> Program structure
              </h2>
              <ul className="mt-3 list-disc space-y-1 pl-5 text-sm text-zinc-300">
                {programStructure.map((p) => (
                  <li key={p}>{p}</li>
                ))}
              </ul>
            </div>
            <div id="timetable" className="card scroll-mt-24 p-6">
              <h2 className="text-xl font-bold">Weekly schedule</h2>
              <dl className="mt-3 space-y-1.5 text-sm">
                {Object.entries(byDay).map(([day, times]) => (
                  <div key={day} className="flex justify-between gap-3">
                    <dt className="text-zinc-400">{day}</dt>
                    <dd className="text-right text-zinc-200">{times.join(" & ")}</dd>
                  </div>
                ))}
                <div className="flex justify-between gap-3 border-t border-line pt-1.5">
                  <dt className="text-zinc-400">Advanced Squad</dt>
                  <dd className="text-right text-zinc-200">
                    {advancedSession.day} {advancedSession.time}
                    <span className="block text-xs text-zinc-500">Invite only</span>
                  </dd>
                </div>
              </dl>
            </div>
            <div className="card p-6">
              <h2 className="text-xl font-bold">Training plans</h2>
              <ul className="mt-3 space-y-1.5 text-sm">
                {plans.map((p) => (
                  <li key={p.id} className="flex justify-between gap-3">
                    <span className="text-zinc-300">{p.name}</span>
                    <span className="shrink-0 font-medium text-white">{money(p.priceCents)}</span>
                  </li>
                ))}
              </ul>
              <p className="mt-3 border-t border-line pt-3 text-xs text-zinc-500">
                Family discount: second child $25 off, third child and more $50 off per term. {familyDiscountNote}
              </p>
            </div>
          </div>

          {/* Term dates and holiday camps */}
          <div className="grid gap-5 lg:grid-cols-2">
            <div className="card p-6">
              <h2 className="text-xl font-bold">2027 term dates</h2>
              <ul className="mt-3 divide-y divide-line text-sm">
                {terms
                  .filter((t) => t.id.startsWith("2027"))
                  .map((t) => (
                    <li key={t.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                      <span>
                        <span className="font-medium text-white">{t.name.replace(", 2027", "")}</span>
                        <span className="block text-zinc-400">
                          {t.dates.replace(" 2027", "")} · {t.weeks} weeks
                        </span>
                      </span>
                      <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${t.open ? "bg-emerald-500/15 text-emerald-300" : "bg-white/10 text-zinc-400"}`}>
                        {t.open ? "Enrolling now" : "Opens later"}
                      </span>
                    </li>
                  ))}
              </ul>
            </div>
            <div id="camps" className="card scroll-mt-24 p-6">
              <h2 className="text-xl font-bold">School holiday camps 2027–28</h2>
              <p className="mt-1 text-sm text-zinc-400">
                {campWeekCents != null ? `$${campWeekCents / 100} per week. ` : ""}Book camps in the member portal under Trials &amp; camps.
              </p>
              <ul className="mt-3 space-y-3 text-sm">
                {terms
                  .filter((t) => t.camps.length)
                  .map((t) => (
                    <li key={t.id}>
                      <span className="font-medium text-white">After {t.name.replace(", 2027", "")}</span>
                      <ul className="mt-0.5 text-zinc-400">
                        {t.camps.map((c) => (
                          <li key={c.id}>{c.label}</li>
                        ))}
                      </ul>
                    </li>
                  ))}
              </ul>
            </div>
          </div>

          {/* All enrolment happens in the member portal */}
          <div id="enrol" className="scroll-mt-24 space-y-4">
            <div>
              <h2 className="text-2xl font-bold">Ready to enrol?</h2>
              <p className="mt-1 text-zinc-400">
                All enrolments, payments and changes are managed in the member portal.{" "}
                {member ? "You're signed in." : "Sign in or create a free account to continue."}
              </p>
            </div>
            <div className="grid gap-4 md:grid-cols-2">
              {[
                {
                  href: "/portal/book",
                  title: "Term group training & Advanced Squad",
                  body: "Choose your child, pick a plan, then choose their classes by day. See places left and your sibling and early-bird discounts before you pay.",
                  cta: "Book classes",
                },
                {
                  href: "/portal/camps",
                  title: "Trial lessons & holiday camps",
                  body: "Book a one-off trial lesson, or choose the school holiday camp weeks you'd like.",
                  cta: "Book trial or camp",
                },
              ].map((c) => (
                <div key={c.href} className="card flex flex-col justify-between gap-5 border-brand/40 bg-brand/5 p-6">
                  <div>
                    <h3 className="text-xl font-bold">{c.title}</h3>
                    <p className="mt-2 text-sm text-zinc-300">{c.body}</p>
                  </div>
                  {isSupabaseConfigured ? (
                    <Link
                      href={member ? c.href : `/portal/login?next=${encodeURIComponent(c.href)}`}
                      className="self-start rounded-full bg-brand px-6 py-3 font-display text-sm font-semibold uppercase tracking-wider text-white hover:bg-brand-600"
                    >
                      {member ? c.cta : "Sign in to continue"}
                    </Link>
                  ) : (
                    <p className="text-sm text-zinc-400">
                      Online enrolment is being set up. Email {site.contact.email} or call {site.contact.phones[0].display}.
                    </p>
                  )}
                </div>
              ))}
            </div>
            {isSupabaseConfigured && !member && (
              <p className="flex items-center gap-2 text-sm text-zinc-400">
                <Lock className="h-4 w-4" aria-hidden="true" /> New here?{" "}
                <Link href={`/portal/register?next=${encodeURIComponent("/portal/book")}`} className="text-brand-300 hover:text-white">
                  Create a free account
                </Link>
              </p>
            )}
          </div>

          <div className="card flex flex-col gap-4 p-6 text-sm text-zinc-300 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
            <span className="flex items-center gap-2">
              <MapPin className="h-4 w-4 text-brand-300" aria-hidden="true" /> {site.contact.addressFull}
            </span>
            <a href={`mailto:${site.contact.email}`} className="flex items-center gap-2 hover:text-white">
              <Mail className="h-4 w-4 text-brand-300" aria-hidden="true" /> {site.contact.email}
            </a>
            <a href={`tel:${site.contact.phones[0].number}`} className="flex items-center gap-2 hover:text-white">
              <Phone className="h-4 w-4 text-brand-300" aria-hidden="true" /> {site.contact.phones[0].display}
            </a>
            <span className="text-zinc-500">PlayOn QLD vouchers accepted for eligible junior players.</span>
          </div>
        </div>
      </section>
    </>
  );
}
