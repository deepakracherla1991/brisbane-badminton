import { inputClass, labelClass } from "./forms";
import { DateInput } from "./DateInput";
import { playerOptions } from "@/content/enrolment";
import type { Student } from "@/lib/portal/types";

export function StudentFields({ student }: { student?: Pick<Student, "full_name" | "date_of_birth" | "notes" | "level" | "medical" | "photo_consent"> }) {
  const consent = student?.photo_consent == null ? "" : student.photo_consent ? "yes" : "no";
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <label className={labelClass}>
        Full name <span className="text-brand-300" aria-hidden="true">*</span>
        <input name="full_name" required maxLength={120} defaultValue={student?.full_name} className={inputClass} />
      </label>
      <label className={labelClass}>
        Date of birth <span className="text-brand-300" aria-hidden="true">*</span>
        <DateInput name="date_of_birth" required defaultValue={student?.date_of_birth ?? ""} max={new Date().toISOString().slice(0, 10)} className={inputClass} />
      </label>
      <label className={labelClass}>
        Current playing level <span className="text-brand-300" aria-hidden="true">*</span> <span className="text-zinc-500">(decides which classes are offered)</span>
        <select name="level" required defaultValue={student?.level ?? ""} className={inputClass}>
          <option value="" disabled>
            Choose…
          </option>
          {playerOptions.level.map((l) => (
            <option key={l}>{l}</option>
          ))}
        </select>
      </label>
      <label className={labelClass}>
        Photo / video consent <span className="text-brand-300" aria-hidden="true">*</span>
        {consent ? (
          <>
            <span className="mt-1.5 block rounded-lg border border-line bg-ink-3 px-3.5 py-2.5 text-white">{consent === "yes" ? "Yes" : "No"}</span>
            <span className="mt-1.5 block text-xs text-zinc-500">Saved. To change it, please contact the academy.</span>
          </>
        ) : (
          <>
            <select name="photo_consent" required defaultValue="" className={inputClass}>
              <option value="" disabled>
                Choose yes or no
              </option>
              <option value="yes">Yes</option>
              <option value="no">No</option>
            </select>
            <span className="mt-1.5 block text-xs text-zinc-500">Photos and videos help coaches and parents see how the player is progressing, and may be used to promote the academy. You can't change this later yourself.</span>
          </>
        )}
      </label>
      <label className={`${labelClass} sm:col-span-2`}>
        Medical notes / allergies / injuries <span className="text-brand-300" aria-hidden="true">*</span> <span className="text-zinc-500">(write &ldquo;None&rdquo; if not applicable)</span>
        <textarea name="medical" required rows={2} maxLength={1000} defaultValue={student?.medical ?? ""} className={inputClass} />
      </label>
      <label className={`${labelClass} sm:col-span-2`}>
        Notes for coaches <span className="text-zinc-500">(optional)</span>
        <textarea name="notes" rows={2} maxLength={1000} defaultValue={student?.notes ?? ""} className={inputClass} />
      </label>
    </div>
  );
}
