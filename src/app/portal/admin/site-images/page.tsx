import type { Metadata } from "next";
import Link from "next/link";
import { requireAdmin } from "@/lib/portal/auth";
import { ActionForm, SubmitButton } from "@/components/portal/forms";
import { ProgramImageField } from "@/components/portal/ProgramImageField";
import { SITE_IMAGE_BUCKET, SITE_IMAGE_SLOTS } from "@/content/site-images";
import { getSiteImageOverrides } from "@/lib/site-images";
import { createClient } from "@/lib/supabase/server";
import { saveSiteImage } from "../site-image-actions";

export const metadata: Metadata = { title: "Site images" };

const PAGE_LINKS: Record<string, string> = {
  Home: "/",
  About: "/about",
  "Court hire": "/court-hire",
  Academy: "/academy",
  Socials: "/socials",
  "Events & tournaments": "/events",
  Club: "/club",
  "Pro shop": "/pro-shop",
  Contact: "/contact",
};

export default async function SiteImagesPage() {
  await requireAdmin();
  // Read with the admin's session so a just-saved photo shows straight away.
  const supabase = await createClient();
  const { data, error } = await supabase.from("site_images").select("key, url").returns<{ key: string; url: string }[]>();
  const overrides: Record<string, string> = error ? await getSiteImageOverrides() : Object.fromEntries((data ?? []).map((r) => [r.key, r.url]));
  const pages = [...new Set(SITE_IMAGE_SLOTS.map((s) => s.page))];

  return (
    <div className="space-y-8">
      <div>
        <p className="eyebrow mb-2">Admin</p>
        <h1 className="text-4xl font-bold">Site images</h1>
        <p className="mt-2 max-w-3xl text-zinc-400">
          Change any background or photo on the website. Upload a photo, then click Save; the website updates straight away. Remove the photo and save to
          go back to the original. Program card photos are changed in{" "}
          <Link href="/portal/admin/programs" className="text-brand-300 hover:text-white">
            Programs
          </Link>
          .
        </p>
        {error && (
          <p role="alert" className="mt-4 rounded-lg border border-brand/40 bg-brand/10 px-3 py-2 text-sm text-red-200">
            Run <code>supabase/migrations/0018_site_images.sql</code> in the Supabase SQL editor before changing photos here.
          </p>
        )}
      </div>

      <nav aria-label="Pages" className="flex flex-wrap gap-2">
        {pages.map((p) => (
          <a key={p} href={`#${p.toLowerCase().replace(/\s+/g, "-")}`} className="rounded-full border border-line px-4 py-1.5 text-sm text-zinc-300 hover:text-white">
            {p}
          </a>
        ))}
      </nav>

      {pages.map((page) => (
        <section key={page} id={page.toLowerCase().replace(/\s+/g, "-")} className="scroll-mt-20 space-y-3">
          <h2 className="text-2xl font-bold">
            {page}
            <Link href={PAGE_LINKS[page] ?? "/"} target="_blank" className="ml-3 align-middle text-sm font-normal text-brand-300 hover:text-white">
              View page ↗
            </Link>
          </h2>
          <ul className="grid gap-3 lg:grid-cols-2">
            {SITE_IMAGE_SLOTS.filter((s) => s.page === page).map((s) => {
              const changed = s.key in overrides;
              return (
                <li key={s.key} className="card p-5">
                  <p className="font-medium text-white">
                    {s.label}
                    {changed && <span className="ml-2 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[11px] text-emerald-300">Changed</span>}
                  </p>
                  <ActionForm action={saveSiteImage} className="mt-3 space-y-3">
                    <input type="hidden" name="key" value={s.key} />
                    <ProgramImageField
                      initial={overrides[s.key] ?? s.src}
                      bucket={SITE_IMAGE_BUCKET}
                      maxMb={10}
                      label="Photo"
                      removeText="Use the original"
                      migration="0018"
                      hint={s.key.endsWith("hero") ? "Wide landscape photo, at least 1920 × 1080 px, under 10 MB. Text sits on top, so busy photos are darkened." : "Landscape photo, at least 1200 × 900 px, under 10 MB."}
                    />
                    <SubmitButton>Save</SubmitButton>
                  </ActionForm>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}
