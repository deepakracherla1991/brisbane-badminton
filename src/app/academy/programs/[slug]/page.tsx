import type { Metadata } from "next";
import { JsonLd } from "@/components/JsonLd";
import { VENUE_ID, absoluteUrl, breadcrumbJsonLd, pageMetadata } from "@/lib/seo";
import { notFound } from "next/navigation";
import { createClient } from "@supabase/supabase-js";
import { ProgramView, type ProgramViewClass } from "@/components/academy/ProgramView";
import { isSupabaseConfigured, supabaseKey, supabaseUrl } from "@/lib/supabase/config";
import type { BookingTerm, ClassPlace, Plan } from "@/lib/booking/types";
import type { AcademyClass } from "@/lib/portal/types";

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
  if (!p) return {};
  return pageMetadata({
    title: `${p.name} | Badminton Classes Brisbane | Brisbane Badminton Academy`,
    description: `${p.summary} Badminton coaching at Brisbane Badminton Academy in Crestmead, Brisbane. See plans, prices and the timetable, then enrol online.`.slice(0, 300),
    path: `/academy/programs/${p.slug}`,
    image: p.image_url ?? undefined,
  });
}

export default async function ProgramPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const program = await getProgram(slug);
  if (!program?.booking_key || !program.bookable) notFound();
  const key = program.booking_key;
  const supabase = db();

  const { data: term } = await supabase.from("terms").select("*").eq("status", "open").maybeSingle<BookingTerm>();
  const [{ data: plans }, { data: classes }, { data: places }] = term
    ? await Promise.all([
        // Plans for this program, including plans shared with other programs (migration 0022).
        supabase
          .from("plans")
          .select("*")
          .eq("term_id", term.id)
          .contains("programs", [key])
          .eq("active", true)
          .order("sort_order")
          .returns<Plan[]>()
          .then((r) => (r.error ? supabase.from("plans").select("*").eq("term_id", term.id).eq("program", key).eq("active", true).order("sort_order").returns<Plan[]>() : r)),
        supabase.from("classes").select("*").eq("term_id", term.id).eq("program", key).eq("is_published", true).returns<AcademyClass[]>(),
        supabase.rpc("class_places", { p_term_id: term.id }),
      ])
    : [{ data: [] as Plan[] }, { data: [] as AcademyClass[] }, { data: [] }];

  // Invite-only classes aren't listed publicly.
  const list: ProgramViewClass[] = (classes ?? [])
    .filter((c) => !c.invite_only)
    .sort((a, b) => a.start_time.localeCompare(b.start_time))
    .map((c) => ({ ...c, placesLeft: Math.max(0, c.capacity - (((places ?? []) as ClassPlace[]).find((p) => p.class_id === c.id)?.enrolled ?? 0)) }));

  return (
    <>
      <JsonLd data={breadcrumbJsonLd([["Academy", "/academy"], [program.name, `/academy/programs/${program.slug}`]])} />
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "Service",
          name: program.name,
          serviceType: "Badminton coaching",
          description: program.summary,
          url: absoluteUrl(`/academy/programs/${program.slug}`),
          provider: { "@id": VENUE_ID },
          areaServed: ["Brisbane", "Logan City"],
          ...(program.audience ? { audience: { "@type": "PeopleAudience", audienceType: program.audience } } : {}),
        }}
      />
      <ProgramView program={program} term={term ?? null} plans={plans ?? []} classes={list} enrolHref={`/portal/book?program=${encodeURIComponent(key)}`} />
    </>
  );
}
