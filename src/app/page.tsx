import { getSiteImages } from "@/lib/site-images";
import Image from "next/image";
import Link from "next/link";
import { Award, BadgeDollarSign, GraduationCap, LayoutGrid, Ticket, Users, type LucideIcon } from "lucide-react";
import { ButtonLink, CtaBand, FeatureSplit, SectionHeading } from "@/components/ui";
import { site } from "@/content/site";
import { fromPrice, getCourtRates } from "@/lib/court-rates";
import { HeroVideo } from "@/components/HeroVideo";
import type { Metadata } from "next";

export const metadata: Metadata = {
  alternates: { canonical: "/" },
};

const icons: Record<string, LucideIcon> = {
  courts: LayoutGrid,
  academy: GraduationCap,
  award: Award,
  ticket: Ticket,
  community: Users,
  value: BadgeDollarSign,
};

export default async function HomePage() {
  const [img, courtRates] = await Promise.all([getSiteImages(), getCourtRates()]);
  const courtPoints = site.courtHire.points.map((p) => (/^From \$/.test(p) ? `From ${fromPrice(courtRates)}/hr` : p));
  return (
    <>
      {/* Hero */}
      {/* Full-screen background video with an even tint, so the footage stays visible behind the text. */}
      <section className="theme-dark relative flex min-h-[calc(100svh-4rem)] items-center overflow-hidden bg-ink">
        <Image src={img("home.hero")} alt="" fill priority sizes="100vw" className="object-cover" />
        <HeroVideo poster={img("home.hero")} />
        <div className="absolute inset-0 bg-ink/55" />
        <div className="absolute inset-0 bg-gradient-to-r from-ink/80 via-ink/35 to-transparent" />
        <div className="absolute inset-x-0 bottom-0 h-40 bg-gradient-to-t from-ink to-transparent" />
        <div className="container-x relative py-20 sm:py-28">
          <div className="max-w-3xl">
            <p className="eyebrow mb-5">{site.strapline}</p>
            <h1 className="text-5xl font-bold leading-[0.95] sm:text-7xl lg:text-8xl">
              Built for
              <br />
              <span className="text-brand">badminton.</span>
            </h1>
            <p className="mt-6 max-w-xl text-lg text-zinc-300 sm:text-xl">
              Queensland&apos;s first dedicated badminton venue. Nine BWF-standard courts under the state&apos;s
              highest ceilings, open seven days in Crestmead.
            </p>
            <div className="mt-9 flex flex-wrap gap-3">
              <ButtonLink href={site.links.bookCourt}>Book a court</ButtonLink>
              <ButtonLink href="/academy" variant="ghost">
                Explore the academy
              </ButtonLink>
            </div>
          </div>
        </div>
      </section>

      {/* Highlights strip */}
      <section aria-label="Highlights" className="border-y border-line bg-ink-2">
        <ul className="container-x grid grid-cols-2 gap-x-6 gap-y-5 py-8 sm:grid-cols-3 lg:grid-cols-6">
          {site.highlights.map((h) => {
            const Icon = icons[h.icon];
            return (
              <li key={h.label} className="flex items-center gap-3">
                <Icon className="h-6 w-6 shrink-0 text-brand-300" aria-hidden="true" />
                <span className="font-display text-sm uppercase leading-tight tracking-wide text-zinc-200">{h.label}</span>
              </li>
            );
          })}
        </ul>
      </section>

      {/* What we offer */}
      <section className="section">
        <div className="container-x">
          <SectionHeading
            eyebrow="More than just courts"
            title="Everything badminton, under one roof"
            intro="Hire a court, learn from our coaches, play socially or join an affiliated club. Whatever your level, there's a place for you here."
          />
          <div className="space-y-8">
            <FeatureSplit
              eyebrow="Court hire"
              title="Play more, pay less"
              body="Purpose-built badminton courts with the ceiling height for clean, high clears. Book online in seconds."
              points={courtPoints}
              cta={{ href: "/court-hire", label: "Court hire & rates" }}
              label="Courts"
              image={img("home.court-hire")}
            />
            <FeatureSplit
              eyebrow="Academy"
              title="Train with purpose"
              body="Structured coaching for juniors and adults, from first-time players to tournament competitors. Over 100 active academy members."
              points={site.academy.points}
              cta={{ href: "/academy", label: "View programs" }}
              label="Academy"
              image={img("home.academy")}
              tone="court"
              reverse
            />
            <FeatureSplit
              eyebrow="Socials"
              title="Find your game"
              body="Social sessions, leagues and community bookings for every age and skill level. Bring friends or meet new ones."
              points={site.socials.points}
              cta={{ href: "/socials", label: "Get involved" }}
              label="Social"
              image={img("home.socials")}
            />
          </div>
        </div>
      </section>

      {/* Services + club teaser */}
      <section className="section border-t border-line bg-ink-2">
        <div className="container-x grid gap-6 md:grid-cols-2">
          <Link href="/pro-shop#restringing" className="card group p-8 transition-colors hover:border-brand/60 sm:p-10">
            <p className="eyebrow mb-3">Pro shop</p>
            <h2 className="text-3xl font-bold">Racquet restringing</h2>
            <p className="mt-3 text-zinc-400">
              Same-day and express restringing using the 4-knot method. Wide range of strings, or bring your own.
            </p>
            <span className="mt-6 inline-block font-display text-sm uppercase tracking-wider text-brand-300 group-hover:text-white">
              Restringing & pro shop →
            </span>
          </Link>
          <Link href="/club" className="card group p-8 transition-colors hover:border-brand/60 sm:p-10">
            <p className="eyebrow mb-3">Club</p>
            <h2 className="text-3xl font-bold">Join the club</h2>
            <p className="mt-3 text-zinc-400">
              A QBA-affiliated club recognised by Badminton Australia, with pathways to tournaments, state squads and
              representative teams.
            </p>
            <span className="mt-6 inline-block font-display text-sm uppercase tracking-wider text-brand-300 group-hover:text-white">
              Club membership →
            </span>
          </Link>
        </div>
      </section>

      <CtaBand
        title="Ready to play?"
        body="Courts are open seven days a week. Grab a racquet and book your next game."
        primary={{ href: site.links.bookCourt, label: "Book a court" }}
        secondary={{ href: "/contact", label: "Contact us" }}
      />
    </>
  );
}
