import type { Metadata } from "next";
import Link from "next/link";
import { CalendarDays, Check, Lock, MapPin, Mail, Phone } from "lucide-react";
import { getFamily } from "@/lib/enrolment/family";
import { EnrolmentForm } from "@/components/enrol/EnrolmentForm";
import { PageHero } from "@/components/ui";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { getCurrentProfile } from "@/lib/portal/auth";
import { isSquareConfigured } from "@/lib/square";
import { isAdminClientConfigured } from "@/lib/supabase/admin";
import { advancedSession, campPricePerWeekCents, enrolmentTerm, familyDiscountNote, kidsSessions, openTerms, plans, programStructure, terms } from "@/content/enrolment";
import { site } from "@/content/site";

export const metadata: Metadata = {
  title: "Academy enrolment 2027",
  description: `Enrol in Brisbane Badminton Academy for ${enrolmentTerm.name}: kids group training, Advanced Squad, trial lessons and school holiday camps.`,
};

const money = (cents: number) => `$${(cents / 100).toLocaleString("en-AU")}`;
const byDay = kidsSessions.reduce<Record<string, string[]>>((acc, s) => {
  (acc[s.day] ??= []).push(s.time);
  return acc;
}, {});

export default async function EnrolPage() {
  const profile = isSupabaseConfigured ? await getCurrentProfile().catch(() => null) : null;
  const family = profile ? await getFamily(profile.id) : null;
  const member = profile
    ? { name: profile.full_name, email: profile.email, phone: profile.phone ?? "", emergency: profile.emergency_contact ?? "", suburb: profile.suburb ?? "" }
    : null;
  const next = encodeURIComponent("/academy/enrol");

  return (
    <>
      <PageHero
        eyebrow="Academy enrolment"
        title={openTerms.length ? `${openTerms.map((t) => t.name).join(" & ")} enrolments open` : "Academy enrolment"}
        intro={`${openTerms.length ? `${enrolmentTerm.name}: ${enrolmentTerm.dates} (${enrolmentTerm.weeks} weeks). ` : ""}Group training, Advanced Squad, trial lessons and school holiday camps. Beginners welcome.`}
        image="/images/academy/training2.jpg"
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
            <div className="card p-6">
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
            <div className="card p-6">
              <h2 className="text-xl font-bold">School holiday camps 2027–28</h2>
              <p className="mt-1 text-sm text-zinc-400">
                {campPricePerWeekCents != null ? `$${campPricePerWeekCents / 100} per week. ` : ""}Book camps for the holidays after an open term using the form below.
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

          {/* Term classes are booked in the member portal */}
          <div className="card flex flex-col gap-5 border-brand/40 bg-brand/5 p-6 sm:flex-row sm:items-center sm:justify-between sm:p-8">
            <div>
              <h2 className="text-2xl font-bold">Book term classes in the member portal</h2>
              <p className="mt-2 max-w-2xl text-zinc-300">
                Choose your child, pick a plan, then choose their classes by day. You&apos;ll see places left and your sibling and early-bird discounts before
                you pay.
              </p>
            </div>
            <Link
              href={member ? "/portal/book" : `/portal/login?next=${encodeURIComponent("/portal/book")}`}
              className="shrink-0 rounded-full bg-brand px-6 py-3 text-center font-display text-sm font-semibold uppercase tracking-wider text-white hover:bg-brand-600"
            >
              {member ? "Book classes" : "Sign in to book"}
            </Link>
          </div>

          {/* Form (trial lessons and holiday camps) */}
          <div id="form" className="scroll-mt-24">
            {isSupabaseConfigured && member && family ? (
              <>
                <h2 className="mb-4 text-2xl font-bold">Trial lessons and holiday camps</h2>
                <EnrolmentForm
                  member={member}
                  students={family.students}
                  enrolledByTerm={family.enrolledByTerm}
                  cardEnabled={isSquareConfigured && isAdminClientConfigured}
                  allowedPrograms={["trial", "camp"]}
                />
              </>
            ) : isSupabaseConfigured ? (
              <div className="card mx-auto max-w-2xl p-6 text-center sm:p-10">
                <Lock className="mx-auto h-10 w-10 text-brand-300" aria-hidden="true" />
                <h2 className="mt-4 text-3xl font-bold">Sign in to enrol</h2>
                <p className="mx-auto mt-3 max-w-lg text-zinc-300">
                  Academy enrolment is for members. Sign in or create a free account. Your details and your children are saved, so you can enrol the whole family
                  in a few taps, this term and next.
                </p>
                <ul className="mx-auto mt-6 grid max-w-lg gap-2 text-left text-sm text-zinc-300 sm:grid-cols-3">
                  {["Enrol several children at once", "Sibling discounts applied automatically", "Track enrolments and payments"].map((t) => (
                    <li key={t} className="flex gap-2">
                      <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" aria-hidden="true" /> {t}
                    </li>
                  ))}
                </ul>
                <div className="mt-8 flex flex-wrap justify-center gap-3">
                  <Link href={`/portal/login?next=${next}`} className="rounded-full bg-brand px-6 py-3 font-display text-sm font-semibold uppercase tracking-wider text-white hover:bg-brand-600">
                    Sign in
                  </Link>
                  <Link href={`/portal/register?next=${next}`} className="rounded-full border border-white/25 px-6 py-3 font-display text-sm font-semibold uppercase tracking-wider text-white hover:bg-white/5">
                    Create an account
                  </Link>
                </div>
              </div>
            ) : (
              <div className="card p-8 text-center">
                <h2 className="text-2xl font-bold">Online enrolment is being set up</h2>
                <p className="mt-2 text-zinc-400">
                  Please email {site.contact.email} or call {site.contact.phones[0].display} to enrol for {enrolmentTerm.name}.
                </p>
              </div>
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
