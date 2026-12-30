import type { Metadata } from "next";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { requireAdmin } from "@/lib/portal/auth";
import { formatPrice } from "@/lib/portal/format";
import { ActionForm, SubmitButton, inputClass, labelClass } from "@/components/portal/forms";
import { deletePlan, saveOneOffPrices, savePlan } from "../booking-actions";
import { PlanPriceFields } from "@/components/portal/PlanPriceFields";
import { getBookingPrograms, programName, type BookingProgram } from "@/lib/booking/programs";
import { TERM_STATUS_LABELS, classesRule, planPrograms, termWeeks, type BookingTerm, type Plan } from "@/lib/booking/types";

export const metadata: Metadata = { title: "Plans" };

function PlanFields({ plan, weeks, programs, defaultProgram }: { plan?: Plan; weeks: number; programs: BookingProgram[]; defaultProgram?: string }) {
  const chosen = plan ? planPrograms(plan) : [defaultProgram ?? programs[0]?.key ?? "kids"];
  const check = (name: keyof Plan, label: string, def: boolean) => (
    <label className="flex items-center gap-2 text-sm text-zinc-300">
      <input type="checkbox" name={name} defaultChecked={plan ? Boolean(plan[name]) : def} className="h-4 w-4 accent-[#d92027]" /> {label}
    </label>
  );
  return (
    <div className="grid gap-3 sm:grid-cols-4">
      <label className={`${labelClass} sm:col-span-4`}>
        Name
        <input name="name" required maxLength={80} defaultValue={plan?.name} className={inputClass} />
      </label>
      <PlanPriceFields initial={plan} weeks={weeks} />
      <label className={`${labelClass} sm:col-span-4`}>
        Description shown to parents
        <input name="description" maxLength={300} defaultValue={plan?.description ?? ""} className={inputClass} />
      </label>
      <label className={labelClass}>
        Classes a week
        <select name="classes_per_week" defaultValue={plan ? (plan.classes_per_week ?? "flex") : "1"} className={inputClass}>
          {[1, 2, 3, 4, 5, 6, 7].map((n) => (
            <option key={n} value={n}>
              Exactly {n}
            </option>
          ))}
          <option value="flex">Flexible (choose up to max)</option>
        </select>
      </label>
      <label className={labelClass}>
        Max a week <span className="text-zinc-500">(flexible)</span>
        <input name="max_classes_per_week" type="number" min={1} max={14} defaultValue={plan?.max_classes_per_week ?? ""} className={inputClass} />
      </label>
      <label className={labelClass}>
        Make-ups per term
        <input name="makeup_limit" type="number" min={0} max={10} defaultValue={plan?.makeup_limit ?? 2} className={inputClass} />
      </label>
      <fieldset className="sm:col-span-4">
        <legend className="text-sm text-zinc-300">
          Programs <span className="text-zinc-500">(tick every program this plan is for; parents can pick classes from any of them)</span>
        </legend>
        <div className="mt-2 flex flex-wrap gap-2">
          {[...programs, ...chosen.filter((k) => !programs.some((p) => p.key === k)).map((k) => ({ key: k, name: k, inviteOnly: false, assigned: true, bookable: false }))].map((p) => (
            <label
              key={p.key}
              className="flex cursor-pointer items-center gap-2 rounded-full border border-line px-3 py-1.5 text-sm text-zinc-300 has-[:checked]:border-brand has-[:checked]:bg-brand/10 has-[:checked]:text-white"
            >
              <input type="checkbox" name="programs" value={p.key} defaultChecked={chosen.includes(p.key)} className="h-4 w-4 accent-[#d92027]" />
              {p.name}
              {p.inviteOnly ? <span className="text-xs text-zinc-500">(invite only)</span> : p.assigned && !p.bookable ? <span className="text-xs text-zinc-500">(not bookable)</span> : null}
            </label>
          ))}
        </div>
      </fieldset>
      <label className={labelClass}>
        Display order
        <input name="sort_order" type="number" defaultValue={plan?.sort_order ?? 100} className={inputClass} />
      </label>
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2 sm:col-span-3">
        {check("active", "Offered to parents", true)}
        {check("sibling_discount", "Sibling discount", true)}
        {check("early_bird", "Early bird discount", true)}
        {check("is_main", "Highlight as recommended plan", false)}
      </div>
    </div>
  );
}

export default async function PlansPage({ searchParams }: { searchParams: Promise<{ term?: string }> }) {
  await requireAdmin();
  const { term: termParam } = await searchParams;
  const supabase = await createClient();
  const { data: terms } = await supabase.from("terms").select("*").neq("status", "archived").order("starts_on").returns<BookingTerm[]>();
  const term = terms?.find((t) => t.id === termParam) ?? terms?.find((t) => t.status === "open") ?? terms?.[0];
  const { data: plans } = term ? await supabase.from("plans").select("*").eq("term_id", term.id).order("sort_order").returns<Plan[]>() : { data: [] as Plan[] };
  const programs = await getBookingPrograms(supabase);
  // A plan for several programs is listed under each of them.
  const keys = [...programs.map((p) => p.key), ...(plans ?? []).flatMap(planPrograms).filter((k) => !programs.some((p) => p.key === k))];
  const groups = [...new Set(keys)]
    .map((key) => ({ key, name: programName(programs, key), bookable: programs.find((p) => p.key === key)?.bookable ?? false, plans: (plans ?? []).filter((p) => planPrograms(p).includes(key)) }))
    .filter((g) => g.plans.length || g.bookable);
  const weeks = term ? termWeeks(term) : 10;
  const { data: oneOff, error: oneOffError } = await supabase
    .from("academy_settings")
    .select("trial_price_cents, camp_week_price_cents")
    .maybeSingle<{ trial_price_cents: number | null; camp_week_price_cents: number | null }>();
  const dollars = (c?: number | null) => (c == null ? "" : (c / 100).toString());

  return (
    <div className="space-y-8">
      <div>
        <p className="eyebrow mb-2">Admin</p>
        <h1 className="text-4xl font-bold">Plans and prices</h1>
        <p className="mt-2 text-zinc-400">
          Changes apply to new bookings. Existing bookings keep the price they were booked at. To add a program (e.g. Adults, Little Smashers), tick &ldquo;Bookable in the portal&rdquo; on it in{" "}
          <Link href="/portal/admin/programs" className="text-brand-300 hover:text-white">
            Programs
          </Link>
          .
        </p>
      </div>

      <section className="card p-5">
        <h2 className="text-xl font-bold">Trial lessons &amp; holiday camps</h2>
        <p className="mt-1 text-sm text-zinc-400">
          Prices on the Trials &amp; camps booking page. Leave a price empty to show &ldquo;TBC&rdquo; and confirm the fee with the family.
        </p>
        {oneOffError ? (
          <p role="alert" className="mt-4 rounded-lg border border-brand/40 bg-brand/10 px-3 py-2 text-sm text-red-200">
            Run <code>supabase/migrations/0016_trial_camp_prices.sql</code> in the Supabase SQL editor to set these prices here.
          </p>
        ) : (
          <ActionForm action={saveOneOffPrices} className="mt-4">
            <div className="grid gap-3 sm:grid-cols-3">
              <label className={labelClass}>
                Trial lesson ($ per session)
                <input name="trial_price" type="number" min={0} step="0.01" placeholder="TBC" defaultValue={dollars(oneOff?.trial_price_cents)} className={inputClass} />
              </label>
              <label className={labelClass}>
                Holiday camp ($ per week)
                <input name="camp_week_price" type="number" min={0} step="0.01" placeholder="TBC" defaultValue={dollars(oneOff?.camp_week_price_cents)} className={inputClass} />
              </label>
              <div className="flex items-end">
                <SubmitButton>Save prices</SubmitButton>
              </div>
            </div>
          </ActionForm>
        )}
      </section>
      <div className="flex flex-wrap gap-2">
        {terms?.map((t) => (
          <Link
            key={t.id}
            href={`/portal/admin/plans?term=${t.id}`}
            aria-current={t.id === term?.id ? "page" : undefined}
            className={`rounded-full border px-4 py-1.5 text-sm ${t.id === term?.id ? "border-brand bg-brand/15 text-white" : "border-line text-zinc-300 hover:text-white"}`}
          >
            {t.name} <span className="text-xs text-zinc-500">· {TERM_STATUS_LABELS[t.status]}</span>
          </Link>
        ))}
      </div>

      {term && (
        <>
          {groups.map((g) => (
            <div key={g.key} className="space-y-3">
              <h2 className="text-xl font-bold">
                {g.name}
                {!g.bookable && <span className="ml-2 align-middle rounded-full bg-white/10 px-2 py-0.5 text-[11px] font-normal text-zinc-400">Not bookable</span>}
              </h2>
              {!g.plans.length && <p className="text-sm text-zinc-500">No plans yet. Add one below and tick {g.name}.</p>}
          <ul className="space-y-3">
            {g.plans.map((p) => (
              <li key={p.id} className={`card ${p.active ? "" : "opacity-70"}`}>
                <details>
                  <summary className="flex cursor-pointer list-none flex-wrap items-center justify-between gap-3 p-5 [&::-webkit-details-marker]:hidden">
                    <span>
                      <span className="font-display text-lg font-bold uppercase text-white">{p.name}</span>
                      {!p.active && <span className="ml-2 rounded-full bg-white/10 px-2 py-0.5 text-[11px] text-zinc-400">Not offered</span>}
                      {p.is_main && <span className="ml-2 rounded-full bg-brand/20 px-2 py-0.5 text-[11px] text-brand-300">Recommended</span>}
                      {planPrograms(p).length > 1 && (
                        <span className="ml-2 rounded-full bg-sky-500/15 px-2 py-0.5 text-[11px] text-sky-200">
                          Also in {planPrograms(p).filter((k) => k !== g.key).map((k) => programName(programs, k)).join(", ")}
                        </span>
                      )}
                      <span className="block text-sm text-zinc-400">
                        {p.lessons} classes · {classesRule(p)} · {p.makeup_limit ? `${p.makeup_limit} make-ups` : "No make-ups"} ·{" "}
                        {[p.sibling_discount && "sibling", p.early_bird && "early bird"].filter(Boolean).join(" + ") || "no"} discounts
                      </span>
                    </span>
                    <span className="text-xl font-bold text-white">{formatPrice(p.price_cents)}</span>
                  </summary>
                  <div className="border-t border-line p-5">
                    <ActionForm action={savePlan}>
                      <input type="hidden" name="id" value={p.id} />
                      <PlanFields plan={p} weeks={weeks} programs={programs} />
                      <div className="mt-4">
                        <SubmitButton>Save plan</SubmitButton>
                      </div>
                    </ActionForm>
                    <ActionForm
                      action={deletePlan}
                      confirm={`Delete the ${p.name} plan? Parents won't see it any more. To keep it for later, untick "Offered to parents" instead.`}
                      className="mt-4 border-t border-line pt-4"
                    >
                      <input type="hidden" name="id" value={p.id} />
                      <SubmitButton variant="danger" pendingText="Deleting…">Delete plan</SubmitButton>
                    </ActionForm>
                  </div>
                </details>
              </li>
            ))}
          </ul>
            </div>
          ))}

          <section className="card p-5">
            <h2 className="text-xl font-bold">Add a plan to {term.name}</h2>
            <ActionForm action={savePlan} resetOnSuccess className="mt-4">
              <input type="hidden" name="term_id" value={term.id} />
              <PlanFields weeks={weeks} programs={programs} />
              <div className="mt-4">
                <SubmitButton>Add plan</SubmitButton>
              </div>
            </ActionForm>
          </section>
        </>
      )}
    </div>
  );
}
