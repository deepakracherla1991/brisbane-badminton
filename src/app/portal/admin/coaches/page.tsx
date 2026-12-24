import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { ExternalLink } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { requireAdmin } from "@/lib/portal/auth";
import type { AcademyCoach } from "@/lib/coaches";
import { ActionForm, SubmitButton, inputClass, labelClass } from "@/components/portal/forms";
import { ProgramImageField } from "@/components/portal/ProgramImageField";
import { deleteCoach, saveCoach } from "../coach-actions";

export const metadata: Metadata = { title: "Coaches" };

function CoachFields({ coach }: { coach?: AcademyCoach }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <label className={labelClass}>
        Name <span className="text-brand-300">*</span>
        <input name="name" required maxLength={80} defaultValue={coach?.name} placeholder="e.g. Arthur Lee" className={inputClass} />
      </label>
      <label className={labelClass}>
        Role
        <input name="role" maxLength={80} defaultValue={coach?.role ?? "Academy coach"} placeholder="e.g. Head coach" className={inputClass} />
      </label>
      <label className={`${labelClass} sm:col-span-2`}>
        Profile <span className="text-zinc-500">(optional: qualifications, playing experience, specialisations)</span>
        <textarea
          name="bio"
          maxLength={600}
          rows={3}
          defaultValue={coach?.bio ?? ""}
          placeholder="e.g. Badminton Australia accredited coach. Former state player. Specialises in junior development."
          className={inputClass}
        />
      </label>
      <label className={labelClass}>
        Display order <span className="text-zinc-500">(lowest first)</span>
        <input name="sort_order" type="number" defaultValue={coach?.sort_order ?? 100} className={inputClass} />
      </label>
      <div />
      <ProgramImageField initial={coach?.image_url} hint="Portrait photo with the face near the top, at least 600 × 600 px, under 5 MB. It's shown in a circle. Click Save to publish it." />
      <label className="flex items-center gap-2 text-sm text-zinc-300 sm:col-span-2">
        <input type="checkbox" name="active" defaultChecked={coach ? coach.active : true} className="h-4 w-4 accent-[#d92027]" /> Show on website
      </label>
    </div>
  );
}

export default async function CoachesPage() {
  await requireAdmin();
  const supabase = await createClient();
  const { data: coaches, error } = await supabase.from("academy_coaches").select("*").order("sort_order").order("created_at").returns<AcademyCoach[]>();

  return (
    <div className="space-y-8">
      <div>
        <p className="eyebrow mb-2">Admin</p>
        <h1 className="text-4xl font-bold">Coaches</h1>
        <p className="mt-2 text-zinc-400">
          These coaches show in &ldquo;Meet our coaching team&rdquo; on the{" "}
          <Link href="/academy#coaches" target="_blank" className="inline-flex items-center gap-1 text-brand-300 underline underline-offset-2">
            Academy page <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
          . Changes appear as soon as you save.
        </p>
      </div>

      {error && (
        <p role="alert" className="rounded-lg border border-brand/40 bg-brand/10 px-3 py-2 text-sm text-red-200">
          Run <code>supabase/migrations/0020_academy_coaches.sql</code> in the Supabase SQL editor to manage coaches here. Until then the Academy page shows the current two coaches.
        </p>
      )}

      <ul className="space-y-3">
        {coaches?.map((c) => (
          <li key={c.id} className={`card ${c.active ? "" : "opacity-70"}`}>
            <details>
              <summary className="flex cursor-pointer list-none items-center gap-4 p-4 [&::-webkit-details-marker]:hidden">
                <span className="relative h-14 w-14 shrink-0 overflow-hidden rounded-full bg-ink ring-2 ring-brand">
                  {c.image_url && <Image src={c.image_url} alt="" fill sizes="56px" className="object-cover object-top" />}
                </span>
                <span className="min-w-0">
                  <span className="font-display text-lg font-bold uppercase text-white">{c.name}</span>
                  {!c.active && <span className="ml-2 rounded-full bg-white/10 px-2 py-0.5 text-[11px] text-zinc-400">Hidden</span>}
                  <span className="block truncate text-sm text-zinc-400">
                    {c.role}
                    {c.bio ? ` · ${c.bio}` : ""}
                  </span>
                </span>
              </summary>
              <div className="space-y-4 border-t border-line p-5">
                <ActionForm action={saveCoach}>
                  <input type="hidden" name="id" value={c.id} />
                  <CoachFields coach={c} />
                  <div className="mt-4">
                    <SubmitButton>Save coach</SubmitButton>
                  </div>
                </ActionForm>
                <ActionForm action={deleteCoach} confirm={`Delete ${c.name}? They will be removed from the website. To keep them for later, untick "Show on website" instead.`}>
                  <input type="hidden" name="id" value={c.id} />
                  <SubmitButton variant="danger" pendingText="Deleting…">
                    Delete coach
                  </SubmitButton>
                </ActionForm>
              </div>
            </details>
          </li>
        ))}
      </ul>

      {!error && (
        <section className="card p-5">
          <h2 className="text-xl font-bold">Add a coach</h2>
          <p className="mt-1 text-sm text-zinc-400">Upload a photo, fill in the details and click Add coach.</p>
          <ActionForm action={saveCoach} resetOnSuccess className="mt-4">
            <CoachFields />
            <div className="mt-4">
              <SubmitButton>Add coach</SubmitButton>
            </div>
          </ActionForm>
        </section>
      )}
    </div>
  );
}
