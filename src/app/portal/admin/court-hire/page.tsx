import type { Metadata } from "next";
import Link from "next/link";
import { ExternalLink } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { requireAdmin } from "@/lib/portal/auth";
import { MAX_COURT_RATES, defaultCourtRates, parseCourtRates } from "@/lib/court-rates";
import { ActionForm, SubmitButton, inputClass } from "@/components/portal/forms";
import { saveCourtRates } from "../booking-actions";

export const metadata: Metadata = { title: "Court hire rates" };

export default async function CourtHireRatesPage() {
  await requireAdmin();
  const supabase = await createClient();
  const { data, error } = await supabase.from("academy_settings").select("court_rates").maybeSingle<{ court_rates: unknown }>();
  const rates = parseCourtRates(data?.court_rates) ?? defaultCourtRates;
  // Spare empty rows to add more rates (e.g. weekends, public holidays).
  const rows = [...rates, ...Array.from({ length: Math.max(2, MAX_COURT_RATES - rates.length) }, () => null)].slice(0, Math.max(MAX_COURT_RATES, rates.length));

  return (
    <div className="space-y-8">
      <div>
        <p className="eyebrow mb-2">Admin</p>
        <h1 className="text-4xl font-bold">Court hire rates</h1>
        <p className="mt-2 text-zinc-400">
          The prices on the{" "}
          <Link href="/court-hire#book" target="_blank" className="inline-flex items-center gap-1 text-brand-300 underline underline-offset-2">
            Court hire page <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
          , per court per hour. The cheapest one is used for &ldquo;from $X an hour&rdquo; on the home and About pages, and the chat assistant quotes these
          rates. Changes appear as soon as you save.
        </p>
        <p className="mt-2 text-sm text-amber-200/90">
          This only changes what the website shows. Change the actual prices charged in the court booking system too.
        </p>
      </div>

      {error && (
        <p role="alert" className="rounded-lg border border-brand/40 bg-brand/10 px-3 py-2 text-sm text-red-200">
          Run <code>supabase/migrations/0021_court_rates.sql</code> in the Supabase SQL editor to change the rates here. Until then the website shows the
          rates below.
        </p>
      )}

      <section className="card p-5">
        <ActionForm action={saveCourtRates}>
          <div className="hidden gap-3 px-1 pb-2 text-xs font-semibold uppercase tracking-wider text-zinc-500 sm:grid sm:grid-cols-[1fr_8rem_1.5fr]">
            <span>Name</span>
            <span>$ per hour</span>
            <span>When it applies</span>
          </div>
          <ol className="space-y-3">
            {rows.map((r, i) => (
              <li key={i} className="grid gap-2 rounded-xl border border-line p-3 sm:grid-cols-[1fr_8rem_1.5fr] sm:gap-3 sm:border-0 sm:p-0">
                <input name="label" aria-label={`Rate ${i + 1} name`} maxLength={40} defaultValue={r?.label ?? ""} placeholder={r || i < rates.length ? "" : "e.g. Weekend"} className={inputClass} />
                <input
                  name="price"
                  aria-label={`Rate ${i + 1} price per court per hour`}
                  type="number"
                  min={0}
                  step="0.01"
                  defaultValue={r ? (r.price_cents / 100).toString() : ""}
                  placeholder={r ? "" : "e.g. 25"}
                  className={inputClass}
                />
                <input name="note" aria-label={`Rate ${i + 1} when it applies`} maxLength={80} defaultValue={r?.note ?? ""} placeholder={r ? "" : "e.g. Saturday, Sunday and public holidays"} className={inputClass} />
              </li>
            ))}
          </ol>
          <p className="mt-3 text-xs text-zinc-500">
            Shown in this order; the first one is highlighted. To remove a rate, clear its name and price. Up to {MAX_COURT_RATES} rates.
          </p>
          <div className="mt-4">
            <SubmitButton>Save rates</SubmitButton>
          </div>
        </ActionForm>
      </section>
    </div>
  );
}
