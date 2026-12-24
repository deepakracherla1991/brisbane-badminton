import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { ExternalLink } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { requireAdmin } from "@/lib/portal/auth";
import type { AcademyProgram } from "@/lib/programs";
import { ActionForm, SubmitButton, inputClass, labelClass } from "@/components/portal/forms";
import { ProgramImageField } from "@/components/portal/ProgramImageField";
import { deleteProgram, saveProgram } from "../program-actions";

export const metadata: Metadata = { title: "Programs" };

/** Pages a program button can link to. Admins can also type any other page or https:// link. */
const LINK_SUGGESTIONS = [
  { href: "/academy/enrol", label: "Enrol (timetable and plans)" },
  { href: "/academy/enrol#camps", label: "Holiday camps" },
  { href: "/portal/camps", label: "Book a trial or camp in the portal" },
  { href: "/contact", label: "Contact / enquiry" },
];

function ProgramFields({ program }: { program?: AcademyProgram }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <label className={labelClass}>
        Program name <span className="text-brand-300">*</span>
        <input name="name" required maxLength={80} defaultValue={program?.name} placeholder="e.g. Women's Badminton Clinic" className={inputClass} />
      </label>
      <label className={labelClass}>
        Who it&apos;s for
        <input name="audience" maxLength={60} defaultValue={program?.audience} placeholder="e.g. Adults, Ages 6–9" className={inputClass} />
      </label>
      <label className={`${labelClass} sm:col-span-2`}>
        Short description <span className="text-brand-300">*</span>
        <textarea name="summary" required maxLength={300} rows={2} defaultValue={program?.summary} className={inputClass} />
      </label>
      <label className={labelClass}>
        &ldquo;Explore program&rdquo; button goes to <span className="text-zinc-500">(bookable programs open their own booking page instead)</span>
        <input name="href" list="program-links" required maxLength={300} defaultValue={program?.href ?? "/academy/enrol"} className={inputClass} />
      </label>
      <div className="grid grid-cols-2 gap-3">
        {(program?.min_age != null || program?.max_age != null) && <input type="hidden" name="had_ages" value="1" />}
        <label className={labelClass}>
          Minimum age
          <input name="min_age" type="number" min={0} max={120} defaultValue={program?.min_age ?? ""} placeholder="Any" className={inputClass} />
        </label>
        <label className={labelClass}>
          Maximum age
          <input name="max_age" type="number" min={0} max={120} defaultValue={program?.max_age ?? ""} placeholder="Any" className={inputClass} />
        </label>
        <p className="col-span-2 -mt-1 text-xs text-zinc-500">
          Parents only see this program for players of these ages (on the term start). Leave empty for any age. E.g. kids 5–17, adults 18+.
        </p>
      </div>
      <label className={labelClass}>
        Display order <span className="text-zinc-500">(lowest first)</span>
        <input name="sort_order" type="number" defaultValue={program?.sort_order ?? 100} className={inputClass} />
      </label>
      <ProgramImageField initial={program?.image_url} />
      <label className="flex items-center gap-2 text-sm text-zinc-300 sm:col-span-2">
        <input type="checkbox" name="active" defaultChecked={program ? program.active : true} className="h-4 w-4 accent-[#d92027]" /> Show on website
      </label>
      <label className="flex items-start gap-2 text-sm text-zinc-300 sm:col-span-2">
        <input type="checkbox" name="bookable" defaultChecked={program?.bookable ?? false} className="mt-0.5 h-4 w-4 accent-[#d92027]" />
        <span>
          Bookable in the portal
          <span className="block text-xs text-zinc-500">Gives this program its own plans (Admin → Plans) and classes (Admin → Terms &amp; classes). Parents see its plans when they book. Term dates and discounts are shared.</span>
        </span>
      </label>
    </div>
  );
}

export default async function ProgramsPage() {
  await requireAdmin();
  const supabase = await createClient();
  const { data: programs, error } = await supabase
    .from("academy_programs")
    .select("*")
    .order("sort_order")
    .order("created_at")
    .returns<AcademyProgram[]>();

  return (
    <div className="space-y-8">
      <div>
        <p className="eyebrow mb-2">Admin</p>
        <h1 className="text-4xl font-bold">Programs</h1>
        <p className="mt-2 text-zinc-400">
          These cards show on the{" "}
          <Link href="/academy#programs" target="_blank" className="inline-flex items-center gap-1 text-brand-300 underline underline-offset-2">
            Academy page <ExternalLink className="h-3.5 w-3.5" />
          </Link>
          . Changes appear as soon as you save.
        </p>
      </div>

      <datalist id="program-links">
        {LINK_SUGGESTIONS.map((l) => (
          <option key={l.href} value={l.href}>
            {l.label}
          </option>
        ))}
      </datalist>

      {error && (
        <p role="alert" className="rounded-lg border border-brand/40 bg-brand/10 px-3 py-2 text-sm text-red-200">
          Programs aren&apos;t set up yet. Run <code>supabase/migrations/0013_academy_programs.sql</code> in the Supabase SQL editor, then reload this page.
        </p>
      )}

      <ul className="space-y-3">
        {programs?.map((p) => (
          <li key={p.id} className={`card ${p.active ? "" : "opacity-70"}`}>
            <details>
              <summary className="flex cursor-pointer list-none items-center gap-4 p-4 [&::-webkit-details-marker]:hidden">
                <span className="relative aspect-[4/3] w-20 shrink-0 overflow-hidden rounded-md bg-ink">
                  {p.image_url && <Image src={p.image_url} alt="" fill sizes="80px" className="object-cover" />}
                </span>
                <span className="min-w-0">
                  <span className="font-display text-lg font-bold uppercase text-white">{p.name}</span>
                  {!p.active && <span className="ml-2 rounded-full bg-white/10 px-2 py-0.5 text-[11px] text-zinc-400">Hidden</span>}
                  {p.bookable && <span className="ml-2 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[11px] text-emerald-300">Bookable</span>}
                  {(p.min_age != null || p.max_age != null) && (
                    <span className="ml-2 rounded-full bg-white/10 px-2 py-0.5 text-[11px] text-zinc-300">
                      {p.max_age != null ? `Ages ${p.min_age ?? 0}–${p.max_age}` : `Ages ${p.min_age}+`}
                    </span>
                  )}
                  <span className="block truncate text-sm text-zinc-400">
                    {p.audience ? `${p.audience} · ` : ""}
                    {p.summary}
                  </span>
                </span>
              </summary>
              <div className="space-y-4 border-t border-line p-5">
                <ActionForm action={saveProgram}>
                  <input type="hidden" name="id" value={p.id} />
                  <ProgramFields program={p} />
                  <div className="mt-4">
                    <SubmitButton>Save program</SubmitButton>
                  </div>
                </ActionForm>
                <ActionForm action={deleteProgram} confirm={`Delete ${p.name}? It will be removed from the website. To keep it for later, untick "Show on website" instead.`}>
                  <input type="hidden" name="id" value={p.id} />
                  <SubmitButton variant="danger" pendingText="Deleting…">
                    Delete program
                  </SubmitButton>
                </ActionForm>
              </div>
            </details>
          </li>
        ))}
      </ul>

      {!error && (
        <section className="card p-5">
          <h2 className="text-xl font-bold">Add a program</h2>
          <p className="mt-1 text-sm text-zinc-400">Upload a photo, fill in the details and click Add program.</p>
          <ActionForm action={saveProgram} resetOnSuccess className="mt-4">
            <ProgramFields />
            <div className="mt-4">
              <SubmitButton>Add program</SubmitButton>
            </div>
          </ActionForm>
        </section>
      )}
    </div>
  );
}
