import { getSiteImages } from "@/lib/site-images";
import type { Metadata } from "next";
import { ButtonLink, CheckList, CtaBand, Media, PageHero, SectionHeading, TodoNote } from "@/components/ui";
import { site } from "@/content/site";

export const metadata: Metadata = {
  title: "Services",
  description: "Same-day and express badminton racquet restringing in Brisbane.",
};

export default async function ServicesPage() {
  const img = await getSiteImages();
  return (
    <>
      <PageHero
        eyebrow="Services"
        title="Restringing & more"
        intro="Best-value racquet restringing in Queensland, with same-day and express options."
        image={img("services.hero")}
      >
        <ButtonLink href="/contact">Book a restring</ButtonLink>
      </PageHero>

      <section className="section">
        <div className="container-x grid gap-12 lg:grid-cols-2 lg:items-center">
          <Media image={img("services.restringing")} alt="Freshly strung racquets ready for collection" label="Strings" className="aspect-[4/3] rounded-3xl" />
          <div>
            <SectionHeading
              eyebrow="Restringing"
              title="Back on court, fast"
              intro="Drop your racquet at the front desk. We'll restring it with the tension and string you choose."
            />
            <CheckList items={site.services.restringing} />
            <TodoNote>Add restringing prices and turnaround times.</TodoNote>
          </div>
        </div>
      </section>

      <CtaBand
        title="Planning an event?"
        body="Corporate events, school programs and birthday parties are now on our Events & Tournaments page."
        primary={{ href: "/events#host", label: "Events & tournaments" }}
      />
    </>
  );
}
