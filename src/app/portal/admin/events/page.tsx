import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { ExternalLink } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { requireAdmin } from "@/lib/portal/auth";
import { eventDates, isUpcoming, type SiteEvent } from "@/lib/events";
import { ActionForm, SubmitButton, inputClass, labelClass } from "@/components/portal/forms";
import { ProgramImageField } from "@/components/portal/ProgramImageField";
import { deleteEvent, saveEvent } from "../event-actions";

export const metadata: Metadata = { title: "Events & tournaments" };

function EventFields({ e }: { e?: SiteEvent }) {
  return (
    <div className="grid gap-4 lg:grid-cols-[16rem_1fr]">
      <ProgramImageField
        initial={e?.poster_url}
        label="Poster"
        hint="Portrait poster (like A4 or 4:5), JPG or PNG, under 5 MB. Click Save to publish it."
        removeText="Remove poster"
      />
      <div className="grid content-start gap-4 sm:grid-cols-2">
        <label className={`${labelClass} sm:col-span-2`}>
          Title <span className="text-brand-300">*</span>
          <input name="title" required maxLength={120} defaultValue={e?.title} placeholder="e.g. Summer Doubles Open 2027" className={inputClass} />
        </label>
        <label className={labelClass}>
          Type
          <select name="kind" defaultValue={e?.kind ?? "event"} className={inputClass}>
            <option value="event">Event</option>
            <option value="tournament">Tournament</option>
          </select>
        </label>
        <label className={labelClass}>
          Location
          <input name="location" maxLength={120} defaultValue={e?.location ?? ""} placeholder="Brisbane Badminton, Crestmead" className={inputClass} />
        </label>
        <label className={labelClass}>
          Start date
          <input name="starts_on" type="date" defaultValue={e?.starts_on ?? ""} className={inputClass} />
        </label>
        <label className={labelClass}>
          End date <span className="text-zinc-500">(for multi-day events)</span>
          <input name="ends_on" type="date" defaultValue={e?.ends_on ?? ""} className={inputClass} />
        </label>
        <label className={`${labelClass} sm:col-span-2`}>
          Description <span className="text-zinc-500">(times, categories, entry fee, prizes…; new lines are kept)</span>
          <textarea name="description" rows={5} maxLength={3000} defaultValue={e?.description ?? ""} className={inputClass} />
        </label>
        <label className={labelClass}>
          Registration link <span className="text-zinc-500">(optional)</span>
          <input name="link_url" maxLength={500} defaultValue={e?.link_url ?? ""} placeholder="https://…" className={inputClass} />
        </label>
        <label className={labelClass}>
          Button text
          <input name="link_label" maxLength={40} defaultValue={e?.link_label ?? ""} placeholder="Register now" className={inputClass} />
        </label>
        <label className={labelClass}>
          Display order <span className="text-zinc-500">(for events on the same date)</span>
          <input name="sort_order" type="number" defaultValue={e?.sort_order ?? 100} className={inputClass} />
        </label>
        <label className="flex items-center gap-2 self-end pb-2 text-sm text-zinc-300">
          <input type="checkbox" name="active" defaultChecked={e ? e.active : true} className="h-4 w-4 accent-[#d92027]" /> Show on website
        </label>
      </div>
    </div>
  );
}

export default async function EventsAdminPage() {
  await requireAdmin();
  const supabase = await createClient();
  const { data, error } = await supabase.from("site_events").select("*").order("starts_on", { ascending: false, nullsFirst: true }).returns<SiteEvent[]>();
  const events = data ?? [];
  const upcoming = events.filter((e) => isUpcoming(e));
  const past = events.filter((e) => !isUpcoming(e));

  const Row = ({ e }: { e: SiteEvent }) => (
    <li className={`card ${e.active && isUpcoming(e) ? "" : "opacity-75"}`}>
      <details>
        <summary className="flex cursor-pointer list-none items-center gap-4 p-4 [&::-webkit-details-marker]:hidden">
          <span className="relative h-20 w-16 shrink-0 overflow-hidden rounded-lg border border-line bg-ink">
            {e.poster_url && <Image src={e.poster_url} alt="" fill sizes="64px" className="object-cover" />}
          </span>
          <span className="min-w-0 flex-1">
            <span className="font-semibold text-white">{e.title}</span>
            <span className="ml-2 rounded-full bg-brand/20 px-2 py-0.5 text-[11px] text-brand-300">{e.kind === "tournament" ? "Tournament" : "Event"}</span>
            {!e.active && <span className="ml-2 rounded-full bg-white/10 px-2 py-0.5 text-[11px] text-zinc-400">Hidden</span>}
            <span className="block text-sm text-zinc-400">
              {eventDates(e) ?? "No date"}
              {e.location ? ` · ${e.location}` : ""}
            </span>
          </span>
          <span className="text-sm text-zinc-500">Edit</span>
        </summary>
        <div className="space-y-4 border-t border-line p-5">
          <ActionForm action={saveEvent}>
            <input type="hidden" name="id" value={e.id} />
            <EventFields e={e} />
            <div className="mt-4">
              <SubmitButton>Save</SubmitButton>
            </div>
          </ActionForm>
          <ActionForm action={deleteEvent} confirm={`Delete ${e.title}? To keep it, untick "Show on website" instead.`}>
            <input type="hidden" name="id" value={e.id} />
            <SubmitButton variant="danger" pendingText="Deleting…">
              Delete
            </SubmitButton>
          </ActionForm>
        </div>
      </details>
    </li>
  );

  return (
    <div className="space-y-8">
      <div>
        <p className="eyebrow mb-2">Admin</p>
        <h1 className="text-4xl font-bold">Events &amp; tournaments</h1>
        <p className="mt-2 text-zinc-400">
          Posters on the{" "}
          <Link href="/events" target="_blank" className="inline-flex items-center gap-1 text-brand-300 underline underline-offset-2">
            Events &amp; Tournaments page <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
          . Upcoming ones show soonest first, and each one hides itself the day after it ends. With none, the page says to stay tuned.
        </p>
      </div>

      {error ? (
        <p role="alert" className="rounded-lg border border-brand/40 bg-brand/10 px-3 py-2 text-sm text-red-200">
          Run <code>supabase/migrations/0026_events.sql</code> in the Supabase SQL editor to add events here.
        </p>
      ) : (
        <>
          <div className="card p-5">
            <h2 className="text-xl font-bold">Add an event or tournament</h2>
            <ActionForm action={saveEvent} resetOnSuccess className="mt-4">
              <EventFields />
              <div className="mt-4">
                <SubmitButton>Add to website</SubmitButton>
              </div>
            </ActionForm>
          </div>

          <section className="space-y-3">
            <h2 className="text-2xl font-bold">Upcoming ({upcoming.length})</h2>
            {upcoming.length ? (
              <ul className="space-y-3">
                {upcoming.map((e) => (
                  <Row key={e.id} e={e} />
                ))}
              </ul>
            ) : (
              <p className="card p-5 text-sm text-zinc-400">Nothing upcoming. The website shows “No upcoming events or tournaments for now. Stay tuned…”.</p>
            )}
          </section>

          {past.length > 0 && (
            <section className="space-y-3">
              <h2 className="text-2xl font-bold">Past ({past.length})</h2>
              <p className="text-sm text-zinc-400">No longer shown on the website. Delete them, or change the dates to show one again.</p>
              <ul className="space-y-3">
                {past.map((e) => (
                  <Row key={e.id} e={e} />
                ))}
              </ul>
            </section>
          )}
        </>
      )}
    </div>
  );
}
