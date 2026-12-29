import Image from "next/image";
import type { Metadata } from "next";
import { pageMetadata } from "@/lib/seo";
import { CalendarDays, MapPin } from "lucide-react";
import { getSiteImages } from "@/lib/site-images";
import { ButtonLink, CtaBand, PageHero, SectionHeading } from "@/components/ui";
import { eventDates, getUpcomingEvents } from "@/lib/events";
import { site } from "@/content/site";

export const metadata: Metadata = pageMetadata({
  title: "Badminton Events & Tournaments Brisbane | What's On",
  description: "Upcoming badminton tournaments and events at Brisbane Badminton in Crestmead, plus corporate events, school programs and birthday parties on our nine courts.",
  path: "/events",
});

export default async function EventsPage() {
  const [img, events] = await Promise.all([getSiteImages(), getUpcomingEvents()]);
  return (
    <>
      <PageHero
        eyebrow="Events & tournaments"
        heading="Badminton events & tournaments in Brisbane"
        title="Game on"
        intro="From open tournaments and club championships to junior days and social events, this is where you'll find what's coming up at Brisbane Badminton."
        image={img("events.hero")}
      >
        {events.length > 0 && <ButtonLink href="#upcoming">See what&apos;s on</ButtonLink>}
      </PageHero>

      <section id="upcoming" className="section scroll-mt-20">
        <div className="container-x">
          <SectionHeading
            eyebrow="Upcoming"
            title="What's on"
            intro="Tournaments for every level, plus events for juniors, families and our social players. Entry details are on each poster."
          />
          {events.length ? (
            <ul className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {events.map((e) => {
                const dates = eventDates(e);
                return (
                  <li key={e.id} className="card flex flex-col overflow-hidden">
                    {e.poster_url && (
                      <a href={e.poster_url} target="_blank" rel="noopener noreferrer" className="relative block aspect-[4/5] bg-ink-3" aria-label={`Open the ${e.title} poster`}>
                        <Image src={e.poster_url} alt={`${e.title} poster`} fill sizes="(min-width: 1024px) 30vw, (min-width: 640px) 45vw, 100vw" className="object-contain" />
                      </a>
                    )}
                    <div className="flex flex-1 flex-col p-6">
                      <p className="font-display text-xs font-semibold uppercase tracking-[0.2em] text-brand-300">{e.kind === "tournament" ? "Tournament" : "Event"}</p>
                      <h3 className="mt-1 text-2xl font-bold">{e.title}</h3>
                      <div className="mt-3 space-y-1 text-sm text-zinc-300">
                        {dates && (
                          <p className="flex items-center gap-2">
                            <CalendarDays className="h-4 w-4 shrink-0 text-brand-300" aria-hidden="true" /> {dates}
                          </p>
                        )}
                        {e.location && (
                          <p className="flex items-center gap-2">
                            <MapPin className="h-4 w-4 shrink-0 text-brand-300" aria-hidden="true" /> {e.location}
                          </p>
                        )}
                      </div>
                      {e.description && <p className="mt-4 text-sm leading-relaxed whitespace-pre-line text-zinc-400">{e.description}</p>}
                      {e.link_url && (
                        <div className="mt-auto pt-5">
                          <ButtonLink href={e.link_url}>{e.link_label || "Register now"}</ButtonLink>
                        </div>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          ) : (
            <div className="card mx-auto max-w-2xl p-10 text-center">
              <CalendarDays className="mx-auto h-10 w-10 text-brand-300" aria-hidden="true" />
              <p className="mt-4 text-2xl font-bold">No upcoming events or tournaments for now.</p>
              <p className="mt-2 text-zinc-400">Stay tuned… New dates are posted here and on our socials first.</p>
              <div className="mt-6 flex flex-wrap justify-center gap-3">
                <ButtonLink href={site.contact.instagram}>Follow on Instagram</ButtonLink>
                <ButtonLink href={site.contact.facebook} variant="ghost">
                  Facebook
                </ButtonLink>
              </div>
            </div>
          )}
        </div>
      </section>

      <section id="host" className="section scroll-mt-20 border-t border-line bg-ink-2">
        <div className="container-x">
          <SectionHeading eyebrow="Host your event" title="Events & programs" intro="Bring your team, school or party to our 9 courts. We'll put a package together for you." />
          <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {site.services.other.map((s) => (
              <li key={s.name} className="card p-7">
                <h3 className="text-xl font-bold">{s.name}</h3>
                <p className="mt-2 text-zinc-400">{s.detail}</p>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <CtaBand
        title="Planning an event?"
        body="Tournaments, club days, corporate events, school programs and parties. Tell us what you have in mind."
        primary={{ href: "/contact", label: "Enquire now" }}
      />
    </>
  );
}
