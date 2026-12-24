import { Fragment } from "react";
import { getBookingPrograms, programName } from "@/lib/booking/programs";
import type { Metadata } from "next";
import Link from "next/link";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { requireAdmin } from "@/lib/portal/auth";
import { classTime, dayName, nameDayMismatch, termDates } from "@/lib/portal/format";
import { ActionForm, SubmitButton, inputClass, labelClass } from "@/components/portal/forms";
import { DateInput } from "@/components/portal/DateInput";
import { createTerm, deleteClass, renameClass, setClassCapacity, setClassLevels } from "./actions";
import { DayRows } from "@/components/portal/DayRows";
import { playerOptions } from "@/content/enrolment";
import { duplicateTerm, saveTermSettings, setTermStatus } from "./booking-actions";
import { TERM_STATUS_LABELS, addDays, brisbaneToday, shortDate, type BookingTerm, type TermStatus } from "@/lib/booking/types";
import type { AcademyClass, Enrolment } from "@/lib/portal/types";

export const metadata: Metadata = { title: "Terms & classes" };

type WeekCredit = { class_id: string; missed_on: string; makeup_class_id: string | null; makeup_on: string | null };

const statusStyle: Record<TermStatus, string> = {
  draft: "bg-white/10 text-zinc-300",
  open: "bg-emerald-500/20 text-emerald-300",
  closed: "bg-amber-500/15 text-amber-300",
  archived: "bg-white/5 text-zinc-500",
};

const NEXT_ACTIONS: Record<TermStatus, { status: TermStatus; label: string; confirm?: string }[]> = {
  draft: [{ status: "open", label: "Open this term", confirm: "Open this term? Any other open term will be closed." }],
  open: [{ status: "closed", label: "Close enrolments", confirm: "Close enrolments? New bookings stop immediately; existing bookings stay." }],
  closed: [
    { status: "open", label: "Reopen", confirm: "Reopen this term for bookings? Any other open term will be closed." },
    { status: "archived", label: "Archive" },
  ],
  archived: [{ status: "closed", label: "Unarchive" }],
};

export default async function AdminPage({ searchParams }: { searchParams: Promise<{ term?: string; archived?: string; created?: string }> }) {
  await requireAdmin();
  const { term: termParam, archived, created } = await searchParams;
  const supabase = await createClient();
  const { data: allTerms } = await supabase.from("terms").select("*").order("starts_on", { ascending: false }).returns<BookingTerm[]>();
  const terms = (allTerms ?? []).filter((t) => archived || t.status !== "archived" || t.id === termParam);
  const term = allTerms?.find((t) => t.id === termParam) ?? allTerms?.find((t) => t.status === "open") ?? terms[0];

  const { data: rawClasses } = term
    ? await supabase.from("classes").select("*").eq("term_id", term.id).order("day_of_week").order("start_time").returns<AcademyClass[]>()
    : { data: [] as AcademyClass[] };
  // Grouped by program (in Admin → Programs order), then Monday first, Sunday last, then by start time.
  const programs = await getBookingPrograms(supabase);
  const programRank = (key: string) => {
    const i = programs.findIndex((p) => p.key === key);
    return i < 0 ? programs.length : i;
  };
  const classes = [...(rawClasses ?? [])].sort((a, b) => programRank(a.program) - programRank(b.program) || a.program.localeCompare(b.program) || (a.day_of_week + 6) % 7 - (b.day_of_week + 6) % 7 || a.start_time.localeCompare(b.start_time));
  // Program, then day (already sorted), for the collapsible day groups.
  const groups: { key: string; days: { day: number; classes: AcademyClass[] }[] }[] = [];
  for (const c of classes) {
    let g = groups.at(-1);
    if (!g || g.key !== c.program) groups.push((g = { key: c.program, days: [] }));
    let d = g.days.at(-1);
    if (!d || d.day !== c.day_of_week) g.days.push((d = { day: c.day_of_week, classes: [] }));
    d.classes.push(c);
  }
  const classIds = (classes ?? []).map((c) => c.id);
  const { data: enrolments } = classIds.length
    ? await supabase.from("enrolments").select("class_id, status").in("class_id", classIds).neq("status", "withdrawn").returns<Pick<Enrolment, "class_id" | "status">[]>()
    : { data: [] as Pick<Enrolment, "class_id" | "status">[] };
  const { data: credits } = term
    ? await supabase.from("class_credits").select("class_id, missed_on, makeup_class_id, makeup_on").eq("term_id", term.id).returns<WeekCredit[]>()
    : { data: [] as WeekCredit[] };
  const { count: activePlans } = term ? await supabase.from("plans").select("id", { count: "exact", head: true }).eq("term_id", term.id).eq("active", true) : { count: 0 };

  // This week's session for each class (today and the next 6 days, within the term).
  const today = brisbaneToday();
  const weekDate = (dow: number) => {
    if (!term) return null;
    for (let i = 0; i < 7; i++) {
      const d = addDays(today, i);
      if (new Date(`${d}T00:00:00Z`).getUTCDay() === dow && d >= term.starts_on && d <= term.ends_on) return d;
    }
    return null;
  };
  const thisWeek = (c: AcademyClass, enrolled: number) => {
    const date = weekDate(c.day_of_week);
    if (!date) return null;
    const away = (credits ?? []).filter((x) => x.class_id === c.id && x.missed_on === date).length;
    const makeups = (credits ?? []).filter((x) => x.makeup_class_id === c.id && x.makeup_on === date).length;
    return { date, away, makeups, attending: enrolled - away + makeups };
  };

  const stats = (id: string) => {
    const rows = (enrolments ?? []).filter((e) => e.class_id === id);
    const enrolled = rows.filter((e) => e.status === "enrolled").length;
    return { enrolled, waitlisted: rows.length - enrolled };
  };
  const totals = (classes ?? []).reduce(
    (acc, c) => {
      const s = stats(c.id);
      return { enrolled: acc.enrolled + s.enrolled, waitlisted: acc.waitlisted + s.waitlisted, capacity: acc.capacity + c.capacity };
    },
    { enrolled: 0, waitlisted: 0, capacity: 0 },
  );
  const dollars = (c: number) => (c / 100).toFixed(2).replace(/\.00$/, "");

  const createdClass = created ? classes.find((c) => c.id === created) : undefined;
  return (
    <div className="space-y-8">
      {createdClass && (
        <p role="status" className="rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 py-2 text-sm text-emerald-200">
          Class created: <strong>{createdClass.name}</strong> ({programName(programs, createdClass.program)}, {classTime(createdClass)}). It's highlighted below.{" "}
          <a href={`#class-${createdClass.id}`} className="underline underline-offset-2 hover:text-white">
            Show it
          </a>
        </p>
      )}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="eyebrow mb-2">Admin</p>
          <h1 className="text-4xl font-bold">Terms &amp; classes</h1>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/portal/admin/enrolments" className="inline-flex items-center rounded-full border border-white/25 px-5 py-2.5 font-display text-sm font-semibold uppercase tracking-wider text-white hover:bg-white/5">
            Old enrolment forms
          </Link>
          {term && (
            <Link href={`/portal/admin/classes/new?term=${term.id}`} className="inline-flex items-center gap-2 rounded-full bg-brand px-5 py-2.5 font-display text-sm font-semibold uppercase tracking-wider text-white hover:bg-brand-600">
              <Plus className="h-4 w-4" aria-hidden="true" /> Add class
            </Link>
          )}
        </div>
      </div>

      {/* Term picker */}
      <div className="flex flex-wrap items-center gap-2">
        {terms.map((t) => (
          <Link
            key={t.id}
            href={`/portal/admin?term=${t.id}`}
            aria-current={t.id === term?.id ? "page" : undefined}
            className={`rounded-full border px-4 py-1.5 text-sm ${t.id === term?.id ? "border-brand bg-brand/15 text-white" : "border-line text-zinc-300 hover:text-white"}`}
          >
            {t.name}
            <span className={`ml-2 rounded-full px-2 py-0.5 text-[11px] ${statusStyle[t.status]}`}>{TERM_STATUS_LABELS[t.status]}</span>
          </Link>
        ))}
        <Link href={archived ? "/portal/admin" : "/portal/admin?archived=1"} className="text-xs text-zinc-500 hover:text-white">
          {archived ? "Hide archived" : "Show archived"}
        </Link>
      </div>

      {term && (
        <section className="grid gap-5 lg:grid-cols-[1fr_1.3fr]">
          <div className="card space-y-4 p-5">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-xl font-bold">{term.name}</h2>
              <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${statusStyle[term.status]}`}>{TERM_STATUS_LABELS[term.status]}</span>
            </div>
            <p className="text-sm text-zinc-400">
              {termDates(term)} · {totals.enrolled}/{totals.capacity} places filled · {totals.waitlisted} on waiting lists · {activePlans ?? 0} active plans ·{" "}
              <Link href={`/portal/admin/plans?term=${term.id}`} className="text-brand-300 hover:text-white">
                Edit plans
              </Link>{" "}
              ·{" "}
              <Link href={`/portal/admin/bookings?term=${term.id}`} className="text-brand-300 hover:text-white">
                Bookings
              </Link>
            </p>
            <p className="text-xs text-zinc-500">
              {term.status === "open"
                ? "Parents can book now. Closing stops new bookings and waiting-list joins immediately; existing bookings, payments and lessons stay."
                : term.status === "draft"
                  ? "Parents can't see this term yet. Set up plans and classes, then open it."
                  : term.status === "closed"
                    ? "No new bookings. Existing bookings remain available."
                    : "Hidden from default lists. History and reports are kept."}
            </p>
            <div className="flex flex-wrap gap-2">
              {NEXT_ACTIONS[term.status].map((a) => (
                <ActionForm key={a.status} action={setTermStatus} confirm={a.confirm}>
                  <input type="hidden" name="id" value={term.id} />
                  <input type="hidden" name="status" value={a.status} />
                  <SubmitButton variant={a.status === "open" ? "primary" : "ghost"} className="!py-2 !text-xs">
                    {a.label}
                  </SubmitButton>
                </ActionForm>
              ))}
            </div>
            <details className="border-t border-line pt-4">
              <summary className="cursor-pointer text-sm text-brand-300 hover:text-white">Duplicate as a new term</summary>
              <ActionForm action={duplicateTerm} className="mt-3 grid gap-3 sm:grid-cols-3">
                <input type="hidden" name="source_id" value={term.id} />
                <label className={`${labelClass} sm:col-span-3`}>
                  New term name
                  <input name="name" required placeholder="Term 2 2027" className={inputClass} />
                </label>
                <label className={labelClass}>
                  Starts
                  <DateInput name="starts_on" required className={inputClass} />
                </label>
                <label className={labelClass}>
                  Ends
                  <DateInput name="ends_on" required className={inputClass} />
                </label>
                <div className="flex items-end">
                  <SubmitButton>Duplicate</SubmitButton>
                </div>
                <p className="text-xs text-zinc-500 sm:col-span-3">Copies this term&apos;s plans, prices and classes (with capacities and levels) into a new draft term.</p>
              </ActionForm>
            </details>
            <details className="border-t border-line pt-4">
              <summary className="cursor-pointer text-sm text-brand-300 hover:text-white">+ New empty term</summary>
              <ActionForm action={createTerm} resetOnSuccess className="mt-3 grid gap-3 sm:grid-cols-3">
                <label className={`${labelClass} sm:col-span-3`}>
                  Name
                  <input name="name" required placeholder="Term 2 2027" className={inputClass} />
                </label>
                <label className={labelClass}>
                  Starts
                  <DateInput name="starts_on" required className={inputClass} />
                </label>
                <label className={labelClass}>
                  Ends
                  <DateInput name="ends_on" required className={inputClass} />
                </label>
                <div className="flex items-end">
                  <SubmitButton>Create draft</SubmitButton>
                </div>
              </ActionForm>
            </details>
          </div>

          <div className="card p-5">
            <h2 className="text-xl font-bold">Term settings</h2>
            <ActionForm key={term.id} action={saveTermSettings} className="mt-4 grid gap-3 sm:grid-cols-2">
              <input type="hidden" name="id" value={term.id} />
              <label className={`${labelClass} sm:col-span-2`}>
                Name
                <input name="name" required defaultValue={term.name} className={inputClass} />
              </label>
              <label className={labelClass}>
                Starts
                <DateInput name="starts_on" required defaultValue={term.starts_on} className={inputClass} />
              </label>
              <label className={labelClass}>
                Ends
                <DateInput name="ends_on" required defaultValue={term.ends_on} className={inputClass} />
              </label>
              <label className={labelClass}>
                Early bird discount ($)
                <input name="early_bird" type="number" min={0} step="0.01" defaultValue={dollars(term.early_bird_cents)} className={inputClass} />
              </label>
              <label className={labelClass}>
                Early bird deadline <span className="text-zinc-500">(blank = off)</span>
                <DateInput name="early_bird_deadline" defaultValue={term.early_bird_deadline ?? ""} className={inputClass} />
              </label>
              <label className={labelClass}>
                2nd child discount ($)
                <input name="sibling2" type="number" min={0} step="0.01" defaultValue={dollars(term.sibling2_cents)} className={inputClass} />
              </label>
              <label className={labelClass}>
                3rd+ child discount ($)
                <input name="sibling3" type="number" min={0} step="0.01" defaultValue={dollars(term.sibling3_cents)} className={inputClass} />
              </label>
              <label className={`${labelClass} sm:col-span-2`}>
                Cancellation notice (hours)
                <input name="cancel_notice_hours" type="number" min={0} max={336} step={1} required defaultValue={term.cancel_notice_hours ?? 24} className={inputClass} />
                <span className="mt-1 block text-xs text-zinc-500">
                  How long before a class parents can still use &ldquo;Can&apos;t make it&rdquo; for a credit, or change a make-up. 0 = up to the start time.
                </span>
              </label>
              <p className="text-xs text-zinc-500 sm:col-span-2">Discounts apply to plans with the matching box ticked on the Plans page. Early bird and sibling discounts stack. Existing bookings keep their price.</p>
              <div>
                <SubmitButton>Save settings</SubmitButton>
              </div>
            </ActionForm>
          </div>
        </section>
      )}

      {term && (
        <section className="card overflow-x-auto">
          <table className="w-full min-w-[980px] text-left text-sm">
            <thead className="border-b border-line text-xs uppercase tracking-wider text-zinc-500">
              <tr>
                <th className="px-5 py-3 font-medium">Class</th>
                <th className="px-5 py-3 font-medium">When</th>
                <th className="px-5 py-3 font-medium">Levels</th>
                <th className="px-5 py-3 font-medium">Coach</th>
                <th className="px-5 py-3 text-right font-medium">Booked</th>
                <th className="px-5 py-3 text-right font-medium">This week</th>
                <th className="px-5 py-3 text-right font-medium">Waiting</th>
                <th className="px-5 py-3 text-right font-medium">Max kids</th>
              </tr>
            </thead>
            {classes.length ? (
              groups.map((g) => (
                <Fragment key={g.key}>
                  <tbody>
                    <tr className="border-t border-line bg-white/[0.04]">
                      <td colSpan={8} className="px-5 py-2.5">
                        <span className="font-display text-sm font-bold uppercase tracking-wider text-white">{programName(programs, g.key)}</span>
                        <Link href={`/portal/admin/classes/new?term=${term.id}&program=${g.key}`} className="ml-3 text-xs text-brand-300 hover:text-white">
                          + Add class
                        </Link>
                      </td>
                    </tr>
                  </tbody>
                  {g.days.map((d) => (
                    <DayRows
                      key={d.day}
                      label={dayName(d.day)}
                      colSpan={8}
                      summary={`${d.classes.length} class${d.classes.length === 1 ? "" : "es"} · ${d.classes.reduce((n, c) => n + stats(c.id).enrolled, 0)}/${d.classes.reduce((n, c) => n + c.capacity, 0)} booked`}
                    >
                      {d.classes.map((c) => {
                        const s = stats(c.id);
                        const w = thisWeek(c, s.enrolled);
                        return (
                          <tr key={c.id} id={`class-${c.id}`} className={`scroll-mt-40 align-top hover:bg-white/[0.03] ${c.id === created ? "bg-emerald-500/10" : ""}`}>
                            <td className="px-5 py-3">
                              <details className="group">
                                <summary className="cursor-pointer list-none [&::-webkit-details-marker]:hidden">
                                  <span className="font-medium text-white group-hover:text-brand-300">{c.name}</span>
                                  <span className="ml-1.5 text-xs text-brand-300 underline underline-offset-2 group-open:hidden">Rename</span>
                                </summary>
                                <ActionForm action={renameClass} className="mt-2 w-52 space-y-1.5 text-xs">
                                  <input type="hidden" name="id" value={c.id} />
                                  <input name="name" required maxLength={120} defaultValue={c.name} aria-label="Class name" className="w-full rounded-lg border border-line bg-ink px-2 py-1.5 text-sm text-white focus:border-brand-300 focus:outline-none" />
                                  <SubmitButton variant="ghost" className="!px-3 !py-1.5 !text-xs">
                                    Save name
                                  </SubmitButton>
                                </ActionForm>
                              </details>
                              {nameDayMismatch(c.name, c.day_of_week) && (
                                <p role="alert" className="mt-1 max-w-56 rounded-md border border-amber-400/40 bg-amber-400/10 px-2 py-1 text-xs text-amber-200">
                                  Name says {nameDayMismatch(c.name, c.day_of_week)}, but it runs on {dayName(c.day_of_week)}. Parents see it under {dayName(c.day_of_week)}. Rename it, or Edit to change the day.
                                </p>
                              )}
                              <div className="mt-1 flex flex-wrap gap-1">
                                {c.program === "advanced" && <span className="rounded-full bg-sky-500/15 px-2 py-0.5 text-[11px] text-sky-300">Squad</span>}
                                {c.invite_only && <span className="rounded-full bg-white/10 px-2 py-0.5 text-[11px] text-zinc-300">Invite only</span>}
                                {!c.is_published && <span className="rounded-full bg-white/10 px-2 py-0.5 text-[11px] text-zinc-400">Hidden</span>}
                              </div>
                            </td>
                            <td className="px-5 py-3 text-zinc-300">{classTime(c)}</td>
                            <td className="px-5 py-3 text-zinc-400">
                              <details className="group">
                                <summary className="cursor-pointer list-none hover:text-white [&::-webkit-details-marker]:hidden">
                                  {c.levels?.length ? c.levels.join(", ") : "All levels"}
                                  <span className="ml-1.5 text-xs text-brand-300 underline underline-offset-2 group-open:hidden">Edit</span>
                                </summary>
                                <ActionForm action={setClassLevels} className="mt-2 w-48 space-y-1.5 rounded-lg border border-line bg-ink p-3 text-xs">
                                  <input type="hidden" name="id" value={c.id} />
                                  {playerOptions.level.map((l) => (
                                    <label key={l} className="flex items-center gap-2 text-sm text-zinc-200">
                                      <input type="checkbox" name="levels" value={l} defaultChecked={c.levels?.includes(l)} className="h-4 w-4 accent-[#d92027]" /> {l}
                                    </label>
                                  ))}
                                  <p className="text-zinc-500">None ticked = all levels.</p>
                                  <SubmitButton variant="ghost" className="!px-3 !py-1.5 !text-xs">
                                    Save levels
                                  </SubmitButton>
                                </ActionForm>
                              </details>
                            </td>
                            <td className="px-5 py-3 text-zinc-300">{c.coach ?? "—"}</td>
                            <td className={`px-5 py-3 text-right tabular-nums ${s.enrolled >= c.capacity ? "font-semibold text-amber-300" : "text-white"}`}>
                              {s.enrolled}/{c.capacity}
                            </td>
                            <td className="px-5 py-3 text-right tabular-nums">
                              {w ? (
                                <>
                                  <span className="font-semibold text-white">{w.attending}</span>
                                  <span className="block text-xs text-zinc-500">
                                    {shortDate(w.date)}
                                    {w.away > 0 && ` · ${w.away} away`}
                                    {w.makeups > 0 && ` · +${w.makeups} make-up`}
                                  </span>
                                </>
                              ) : (
                                <span className="text-zinc-500">No class</span>
                              )}
                            </td>
                            <td className="px-5 py-3 text-right tabular-nums text-zinc-300">{s.waitlisted || "—"}</td>
                            <td className="px-5 py-3 text-right">
                              <div className="mb-2 flex items-center justify-end gap-1.5">
                                <Link
                                  href={`/portal/admin/classes/${c.id}`}
                                  aria-label={`Edit ${c.name}`}
                                  className="inline-flex items-center gap-1 rounded-full border border-white/25 px-3 py-1.5 font-display text-xs font-semibold uppercase tracking-wider text-white hover:border-white hover:bg-white/5"
                                >
                                  <Pencil className="h-3 w-3" aria-hidden="true" /> Edit
                                </Link>
                                <ActionForm
                                  action={deleteClass}
                                  confirm={`Delete ${c.name}? This can't be undone.`}
                                  className="text-left text-xs [&>div]:mt-1"
                                >
                                  <input type="hidden" name="id" value={c.id} />
                                  <input type="hidden" name="stay" value="1" />
                                  <SubmitButton variant="danger" pendingText="Deleting…" className="!px-3 !py-1.5 !text-xs">
                                    <Trash2 className="mr-1 h-3 w-3" aria-hidden="true" /> Delete
                                  </SubmitButton>
                                </ActionForm>
                              </div>
                              <ActionForm action={setClassCapacity} className="ml-auto flex w-40 flex-wrap items-center justify-end gap-1.5 text-left text-xs [&>div]:mt-1 [&>div]:w-full">
                                <input type="hidden" name="id" value={c.id} />
                                <input name="capacity" type="number" min={1} max={200} required defaultValue={c.capacity} aria-label={`Max kids for ${c.name}`} className="w-16 rounded-lg border border-line bg-ink px-2 py-1.5 text-right text-white focus:border-brand-300 focus:outline-none" />
                                <SubmitButton variant="ghost" className="!px-3 !py-1.5 !text-xs">
                                  Set
                                </SubmitButton>
                              </ActionForm>
                            </td>
                          </tr>
                        );
                      })}
                    </DayRows>
                  ))}
                </Fragment>
              ))
            ) : (
              <tbody>
                <tr>
                  <td colSpan={8} className="px-5 py-8 text-center text-zinc-400">
                    No classes in {term.name} yet.
                  </td>
                </tr>
              </tbody>
            )}
          </table>
        </section>
      )}
    </div>
  );
}
