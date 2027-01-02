import type { SiteImageKey } from "@/content/site-images";
import { getSiteImages } from "@/lib/site-images";
import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight, Award, Building2, ChevronDown, ClipboardList, TrendingUp, Trophy, Users, type LucideIcon } from "lucide-react";
import { ButtonLink, SectionHeading, TodoNote } from "@/components/ui";
import { coachesIntro, site } from "@/content/site";
import { getPublicCoaches } from "@/lib/coaches";
import { getPublicPrograms } from "@/lib/programs";
import { getOneOffProgramCards } from "@/lib/enrolment/one-off-cards";
import { JsonLd } from "@/components/JsonLd";
import { NEARBY_SUBURBS, VENUE_ID, absoluteUrl, breadcrumbJsonLd, faqJsonLd } from "@/lib/seo";

// Programs are edited by admins in the portal; refresh at least every 10 minutes.
export const revalidate = 600;

const TITLE = "Badminton Coaching Brisbane | Junior & Adult Academy";
const DESCRIPTION =
  "Badminton coaching in Brisbane for kids, juniors and adults: term classes, private lessons and holiday camps with accredited coaches in Crestmead, Logan.";

export const metadata: Metadata = {
  title: { absolute: TITLE },
  description: DESCRIPTION,
  alternates: { canonical: "/academy" },
  openGraph: { title: TITLE, description: DESCRIPTION, url: "/academy", images: ["/images/academy/training2.jpg"] },
  twitter: { title: TITLE, description: DESCRIPTION, images: ["/images/academy/training2.jpg"] },
};

const BENEFIT_ICONS: Record<string, LucideIcon> = {
  award: Award,
  building: Building2,
  curriculum: ClipboardList,
  progress: TrendingUp,
  group: Users,
  trophy: Trophy,
};

/** Trial lessons and holiday camps are booked in the member portal. */
const TRIAL_HREF = "/portal/camps?program=trial";
/** Until the player-level quiz is built, "Find your level" asks for an assessment. */
const LEVEL_HREF = "/contact";

const FACILITY_PHOTOS = [
  { src: "/images/gallery/courts1.jpg", alt: "Nine indoor badminton courts under high ceilings at Brisbane Badminton, Crestmead" },
  { src: "/images/gallery/courts3.jpg", alt: "Badminton courts at the Crestmead centre" },
  { src: "/images/academy/training2.jpg", alt: "Junior academy training session on court" },
  { src: "/images/gallery/building.jpg", alt: "Brisbane Badminton entrance on Quilton Place, Crestmead" },
];

export default async function AcademyPage() {
  const img = await getSiteImages();
  const { benefits, levels, steps, faqs } = site.academy;
  const [termPrograms, coaches, oneOff] = await Promise.all([getPublicPrograms(), getPublicCoaches(), getOneOffProgramCards()]);
  // Trial classes and holiday camps are their own programs, after the term programs.
  const programs = [...termPrograms.filter((p) => !oneOff.some((o) => o.slug === p.slug)), ...oneOff];
  const allFaqs = [
    ...faqs,
    {
      q: "Where is Brisbane Badminton Academy located?",
      a: (
        <>
          {site.contact.address}, in Logan on Brisbane&apos;s southside.{" "}
          <a href={site.contact.mapsUrl} target="_blank" rel="noopener noreferrer" className="font-medium text-brand-300 underline-offset-4 hover:underline">
            Get directions
          </a>
        </>
      ),
    },
  ];
  // Plain-text answers for Google (the location answer above has a link in it).
  const faqData = [...faqs, { q: "Where is Brisbane Badminton Academy located?", a: `${site.contact.address}, in Logan on Brisbane's southside.` }];
  const courseJsonLd = {
    "@context": "https://schema.org",
    "@type": "Service",
    name: "Brisbane Badminton Academy",
    serviceType: "Badminton coaching",
    description: DESCRIPTION,
    url: absoluteUrl("/academy"),
    provider: { "@id": VENUE_ID },
    areaServed: ["Brisbane", "Logan City", ...NEARBY_SUBURBS.slice(2, 10)],
    audience: { "@type": "PeopleAudience", audienceType: "Kids, juniors and adults" },
    hasOfferCatalog: {
      "@type": "OfferCatalog",
      name: "Badminton training programs",
      itemListElement: programs.map((p) => ({
        "@type": "Offer",
        itemOffered: { "@type": "Service", name: p.name, description: p.summary, url: absoluteUrl(p.href.startsWith("/") ? p.href : "/academy") },
      })),
    },
  };

  return (
    <>
      <JsonLd data={courseJsonLd} />
      <JsonLd data={faqJsonLd(faqData)} />
      <JsonLd data={breadcrumbJsonLd([["Academy", "/academy"]])} />
      {/* Hero */}
      <section className="theme-dark relative overflow-hidden border-b border-line bg-ink">
        <Image src={img("academy.hero")} alt="" fill priority sizes="100vw" className="object-cover" />
        <div className="absolute inset-0 bg-gradient-to-r from-ink via-ink/85 to-ink/40" />
        <div className="absolute inset-0 bg-gradient-to-t from-ink/80 to-transparent" />
        <div className="container-x relative py-16 sm:py-28">
          <h1 className="eyebrow mb-4">Brisbane Badminton Academy – Professional Badminton Coaching</h1>
          <p className="max-w-3xl font-display text-5xl font-bold uppercase leading-[1.02] tracking-wide text-white sm:text-7xl">
            Building skills.
            <br />
            Developing champions.
          </p>
          <p className="mt-6 max-w-2xl text-lg text-zinc-300">
            From your first shuttle to competitive badminton. Discover structured coaching, professional facilities and a clear pathway to
            becoming a better player.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <ButtonLink href="#programs">Explore training programs</ButtonLink>
            <ButtonLink href={TRIAL_HREF} variant="ghost">
              Book a trial
            </ButtonLink>
          </div>
          <p className="mt-8 font-display text-sm font-semibold uppercase tracking-widest text-zinc-300">
            9 dedicated courts <span className="mx-2 text-brand-300">|</span> 4 development levels
          </p>
        </div>
      </section>

      {/* Why choose us */}
      <section className="section">
        <div className="container-x">
          <SectionHeading
            eyebrow="Why our academy"
            title="Why choose our academy?"
            intro="Badminton coaching in Brisbane, built around a clear development pathway for juniors and adults."
          />
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {benefits.map((b) => {
              const Icon = BENEFIT_ICONS[b.icon] ?? Award;
              return (
                <li key={b.title} className="card flex h-full gap-4 p-6">
                  <Icon className="h-7 w-7 shrink-0 text-brand-300" strokeWidth={1.75} aria-hidden="true" />
                  <div>
                    <h3 className="font-sans text-lg font-bold normal-case tracking-normal">{b.title}</h3>
                    <p className="mt-1.5 text-sm text-zinc-400">{b.body}</p>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      </section>

      {/* Programs */}
      <section id="programs" className="section scroll-mt-16 border-t border-line bg-ink-2">
        <div className="container-x">
          <SectionHeading eyebrow="Programs" title="Find your training program" intro="Discover the right badminton training program for your age, ability and goals." />
          <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {programs.map((p) => (
              <li key={p.slug} id={p.slug} className="card flex scroll-mt-24 flex-col overflow-hidden bg-ink">
                <div className="relative aspect-[16/10]">
                  {p.image && <Image src={p.image} alt={`${p.name} at Brisbane Badminton Academy`} fill sizes="(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw" className="object-cover" />}
                </div>
                <div className="flex flex-1 flex-col p-6">
                  <p className="text-xs font-semibold uppercase tracking-widest text-brand-300">{p.audience}</p>
                  <h3 className="mt-2 text-2xl font-bold">{p.name}</h3>
                  <p className="mt-3 flex-1 text-sm text-zinc-400">{p.summary}</p>
                  <Link
                    href={p.href}
                    className="group mt-6 inline-flex items-center justify-between rounded-xl bg-brand px-5 py-3 font-display text-sm font-semibold uppercase tracking-wider text-white transition-colors hover:bg-brand-600"
                  >
                    {p.slug === "trial-class" ? "Book a trial class" : p.slug === "holiday-camps" ? "Book camp weeks" : "Explore program"} <span className="sr-only">: {p.name}</span>
                    <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
                  </Link>
                </div>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* Player pathway */}
      <section id="pathway" className="section scroll-mt-16">
        <div className="container-x">
          <SectionHeading
            eyebrow="Player pathway"
            title="Every champion starts somewhere"
            intro="Junior badminton training in four development levels, from first lessons to tournament play."
          />
          <ol className="grid gap-4 lg:grid-cols-2">
            {levels.map((l, i) => (
              <li key={l.name} className="card flex items-stretch gap-5 p-4 sm:p-5">
                <span className="grid w-16 shrink-0 place-items-center rounded-xl bg-brand font-display text-3xl font-bold text-white sm:w-20" aria-hidden="true">
                  {String(i + 1).padStart(2, "0")}
                </span>
                <div className="py-1">
                  <h3 className="text-2xl font-bold">{l.name}</h3>
                  <p className="mt-0.5 font-semibold text-brand-300">{l.tagline}</p>
                  <p className="mt-1.5 text-sm text-zinc-300">{l.body}</p>
                </div>
              </li>
            ))}
          </ol>
          <div className="mt-6 flex flex-col gap-4 rounded-2xl border border-line bg-ink-2 p-5 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm text-zinc-400">
              Not sure where you fit? Our coaches will recommend a level; final placement is always based on a coach assessment. Advanced+ is by coach
              invitation, and levels change between terms.
            </p>
            <ButtonLink href={LEVEL_HREF} className="shrink-0">
              Find your player level
            </ButtonLink>
          </div>
        </div>
      </section>

      {/* How it works */}
      <section className="section border-t border-line bg-ink-2">
        <div className="container-x">
          <SectionHeading eyebrow="Enrolment journey" title="How our academy works" />
          <ol className="relative grid gap-8 lg:grid-cols-5 lg:gap-6">
            {/* Connecting line: vertical on mobile, horizontal on desktop */}
            <span className="absolute top-6 bottom-6 left-6 w-px bg-line lg:top-6 lg:right-[10%] lg:bottom-auto lg:left-[10%] lg:h-px lg:w-auto" aria-hidden="true" />
            {steps.map((s, i) => (
              <li key={s.title} className="relative flex gap-5 lg:flex-col lg:items-center lg:text-center">
                <span className="relative grid h-12 w-12 shrink-0 place-items-center rounded-full bg-brand font-display text-xl font-bold text-white ring-8 ring-ink-2" aria-hidden="true">
                  {i + 1}
                </span>
                <div>
                  <h3 className="font-sans text-lg font-bold normal-case tracking-normal">{s.title}</h3>
                  <p className="mt-1 text-sm text-zinc-400">{s.body}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* Coaches */}
      {coaches.length > 0 && (
      <section id="coaches" className="section scroll-mt-16">
        <div className="container-x">
          <SectionHeading eyebrow="Coaching team" title="Meet our coaching team" intro={coachesIntro} />
          <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {coaches.map((c) => (
              <li key={c.name} className="card flex flex-col items-center px-6 py-8 text-center">
                <div className="relative h-40 w-40 overflow-hidden rounded-full bg-ink ring-4 ring-brand ring-offset-4 ring-offset-ink-2">
                  {c.image && <Image src={c.image} alt={`Coach ${c.name}`} fill sizes="160px" className="object-cover object-top" />}
                </div>
                <p className="mt-6 font-display text-2xl font-bold uppercase tracking-wide text-white">{c.name}</p>
                <p className="mt-1 text-sm text-zinc-400">{c.role}</p>
                {c.bio && <p className="mt-4 text-sm leading-relaxed text-zinc-300">{c.bio}</p>}
              </li>
            ))}
          </ul>
        </div>
      </section>
      )}

      {/* Facility */}
      <section className="section border-t border-line bg-ink-2">
        <div className="container-x">
          <SectionHeading
            eyebrow="Our training facility"
            title="A dedicated environment built for badminton"
            intro="Train at our nine-court indoor badminton centre in Crestmead, providing a dedicated environment for junior development, adult coaching and competitive training."
          />
          <ul className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
            {FACILITY_PHOTOS.map((photo, i) => ({ ...photo, src: img(`academy.facility-${i + 1}` as SiteImageKey) })).map((photo, i) => (
              <li key={i} className={`relative overflow-hidden rounded-2xl ${i === 0 ? "col-span-2 aspect-[16/9] lg:col-span-2 lg:row-span-2 lg:aspect-auto" : "aspect-[4/3]"}`}>
                <Image src={photo.src} alt={photo.alt} fill sizes={i === 0 ? "(min-width: 1024px) 50vw, 100vw" : "(min-width: 1024px) 25vw, 50vw"} className="object-cover" />
              </li>
            ))}
          </ul>
        </div>
      </section>

      <div className="container-x">
        <TodoNote>Add three genuine, consented parent testimonials (skill improvement, confidence, coaching quality).</TodoNote>
      </div>

      {/* FAQ */}
      <section className="section">
        <div className="container-x max-w-4xl">
          <SectionHeading eyebrow="Near you" title="Badminton lessons on Brisbane's southside" />
          <div className="space-y-4 text-zinc-300">
            <p>
              Brisbane Badminton Academy runs badminton coaching for kids, juniors and adults at our dedicated nine-court centre in Crestmead. Classes follow a
              structured pathway from Little Smashers and Beginner through to the Advanced Squad, with term group training, private lessons, sparring and school
              holiday camps.
            </p>
            <p>
              Families come to us from {NEARBY_SUBURBS.slice(1, 10).join(", ")} and across Brisbane&apos;s south. Not sure where to start? Book a trial lesson and
              our coaches will recommend the right level.
            </p>
          </div>
        </div>
      </section>

      <section id="faq" className="section scroll-mt-16">
        <div className="container-x max-w-3xl">
          <SectionHeading eyebrow="FAQ" title="Answers to parents' questions" align="center" />
          <div className="divide-y divide-line rounded-2xl border border-line bg-ink-2">
            {allFaqs.map((f) => (
              <details key={f.q} className="group">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 rounded-2xl px-5 py-4 font-semibold text-white hover:text-brand-300 [&::-webkit-details-marker]:hidden">
                  <span>{f.q}</span>
                  <ChevronDown className="h-5 w-5 shrink-0 text-zinc-400 transition-transform group-open:rotate-180" aria-hidden="true" />
                </summary>
                <p className="px-5 pb-5 text-zinc-400">{f.a}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      {/* Final call to action */}
      <section className="section pt-0">
        <div className="container-x">
          <div className="relative overflow-hidden rounded-3xl bg-brand px-6 py-14 text-center sm:px-12 sm:py-20">
            <Image
              src="/logos/emblem-white.png"
              alt=""
              width={259}
              height={259}
              className="pointer-events-none absolute -right-16 -bottom-20 h-72 w-72 opacity-15 sm:h-96 sm:w-96"
            />
            <div className="relative mx-auto max-w-2xl">
              <h2 className="text-3xl font-bold sm:text-5xl">Your badminton journey starts here</h2>
              <p className="mt-4 text-lg text-white">Build confidence. Develop skills. Discover your potential.</p>
              <div className="mt-8 flex flex-wrap justify-center gap-3">
                <Link
                  href={site.links.academyEnrol}
                  className="inline-flex items-center gap-2 rounded-full bg-ink px-6 py-3 font-display text-sm font-semibold uppercase tracking-wider text-white transition-colors hover:bg-ink-3"
                >
                  Enrol in academy training <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
                <Link
                  href={TRIAL_HREF}
                  className="inline-flex items-center gap-2 rounded-full bg-white px-6 py-3 font-display text-sm font-semibold uppercase tracking-wider text-ink transition-colors hover:bg-shuttle"
                >
                  Book a trial session <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
              </div>
              <p className="mt-6 text-sm text-white">
                PlayOn vouchers accepted ·{" "}
                <Link href={site.links.academyClasses} className="underline underline-offset-4 hover:text-white">
                  Classes &amp; timetable
                </Link>
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Mobile: sticky enrol button, kept clear of the chat button on the right */}
      <div className="h-20 lg:hidden" aria-hidden="true" />
      <div className="fixed right-24 bottom-[calc(1.25rem+env(safe-area-inset-bottom))] left-3 z-40 lg:hidden">
        <Link
          href={site.links.academyEnrol}
          className="flex h-16 items-center justify-center gap-2 rounded-full bg-brand px-5 font-display text-base font-semibold uppercase tracking-wider text-white shadow-xl shadow-black/50 hover:bg-brand-600"
        >
          Enrol now <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </Link>
      </div>
    </>
  );
}
