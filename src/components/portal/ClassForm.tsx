import { ActionForm, SubmitButton, inputClass, labelClass } from "./forms";
import { DAY_OPTIONS } from "@/lib/portal/format";
import { saveClass } from "@/app/portal/admin/actions";
import { playerOptions } from "@/content/enrolment";
import type { AcademyClass, Term } from "@/lib/portal/types";
import type { BookingProgram } from "@/lib/booking/programs";

export function ClassForm({
  terms,
  programs,
  cls,
  defaultTermId,
  defaultProgram,
}: {
  terms: Term[];
  programs: BookingProgram[];
  cls?: AcademyClass;
  defaultTermId?: string;
  defaultProgram?: string;
}) {
  const v = cls;
  return (
    <ActionForm action={saveClass} className="space-y-4">
      {v && <input type="hidden" name="id" value={v.id} />}
      <div className="grid gap-4 sm:grid-cols-2">
        <label className={labelClass}>
          Term
          <select name="term_id" required defaultValue={v?.term_id ?? defaultTermId ?? ""} className={inputClass}>
            {terms.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
                {t.status === "open" ? " (open)" : t.status === "draft" ? " (draft)" : ""}
              </option>
            ))}
          </select>
        </label>
        <label className={labelClass}>
          Program
          <select name="program" required defaultValue={v?.program ?? defaultProgram ?? "kids"} className={inputClass}>
            {programs.map((p) => (
              <option key={p.key} value={p.key}>
                {p.name}
                {p.inviteOnly ? " (invite only)" : p.assigned && !p.bookable ? " (not bookable)" : ""}
              </option>
            ))}
            {v && !programs.some((p) => p.key === v.program) && <option value={v.program}>{v.program}</option>}
          </select>
        </label>
        <label className={labelClass}>
          Class name
          <input name="name" required maxLength={120} defaultValue={v?.name} placeholder="e.g. Junior Group Training" className={inputClass} />
        </label>
        <label className={labelClass}>
          Level <span className="text-zinc-500">(optional)</span>
          <input name="level" maxLength={60} defaultValue={v?.level ?? ""} placeholder="e.g. Beginner" className={inputClass} />
        </label>
        <label className={`${labelClass} sm:col-span-2`}>
          Description <span className="text-zinc-500">(optional)</span>
          <textarea name="description" rows={2} maxLength={1000} defaultValue={v?.description ?? ""} className={inputClass} />
        </label>
        <div className="grid gap-3 sm:col-span-2 sm:grid-cols-3">
          <label className={labelClass}>
            Day
            <select name="day_of_week" required defaultValue={v?.day_of_week ?? 6} className={inputClass}>
              {DAY_OPTIONS.map((d) => (
                <option key={d.value} value={d.value}>
                  {d.label}
                </option>
              ))}
            </select>
          </label>
          <label className={labelClass}>
            Starts
            <input name="start_time" type="time" required defaultValue={v?.start_time.slice(0, 5) ?? "16:30"} className={inputClass} />
          </label>
          <label className={labelClass}>
            Ends
            <input name="end_time" type="time" required defaultValue={v?.end_time.slice(0, 5) ?? "18:00"} className={inputClass} />
          </label>
        </div>
        <label className={labelClass}>
          Coach <span className="text-zinc-500">(optional)</span>
          <input name="coach" maxLength={80} defaultValue={v?.coach ?? ""} className={inputClass} />
        </label>
        <div className="grid grid-cols-2 gap-3">
          <label className={labelClass}>
            Capacity
            <input name="capacity" type="number" min={1} required defaultValue={v?.capacity ?? 6} className={inputClass} />
          </label>
          <label className={labelClass}>
            Sessions
            <input name="sessions" type="number" min={1} required defaultValue={v?.sessions ?? 10} className={inputClass} />
          </label>
        </div>
        {/* Prices come from the term's plans; this legacy per-class fee is kept as-is. */}
        <input type="hidden" name="price" value={v ? (v.price_cents / 100).toFixed(2) : "0"} />
        <fieldset className="sm:col-span-2">
          <legend className={labelClass}>
            Student levels allowed <span className="text-zinc-500">(none ticked = all levels)</span>
          </legend>
          <div className="mt-2 flex flex-wrap gap-3">
            {playerOptions.level.map((l) => (
              <label key={l} className="flex items-center gap-2 text-sm text-zinc-300">
                <input type="checkbox" name="levels" value={l} defaultChecked={v?.levels?.includes(l)} className="h-4 w-4 accent-[#d92027]" /> {l}
              </label>
            ))}
          </div>
        </fieldset>
        <div className="grid grid-cols-2 gap-3">
          <label className={labelClass}>
            Min age
            <input name="min_age" type="number" min={0} defaultValue={v?.min_age ?? ""} className={inputClass} />
          </label>
          <label className={labelClass}>
            Max age
            <input name="max_age" type="number" min={0} defaultValue={v?.max_age ?? ""} className={inputClass} />
          </label>
        </div>
      </div>
      <label className="flex items-center gap-2 text-sm text-zinc-300">
        <input type="checkbox" name="is_published" defaultChecked={v?.is_published ?? true} className="h-4 w-4 accent-[#d92027]" />
        Published (visible to customers)
      </label>
      <label className="flex items-center gap-2 text-sm text-zinc-300">
        <input type="checkbox" name="invite_only" defaultChecked={v?.invite_only ?? false} className="h-4 w-4 accent-[#d92027]" />
        Invite only (only children with a squad invite can book)
      </label>
      <SubmitButton>{v ? "Save class" : "Create class"}</SubmitButton>
    </ActionForm>
  );
}
