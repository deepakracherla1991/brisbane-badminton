import { inputClass, labelClass } from "./forms";
import { playerOptions } from "@/content/enrolment";
import type { Student } from "@/lib/portal/types";

export function StudentFields({ student }: { student?: Pick<Student, "full_name" | "date_of_birth" | "notes" | "level" | "medical" | "photo_consent"> }) {
  const consent = student?.photo_consent == null ? "" : student.photo_consent ? "yes" : "no";
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <label className={labelClass}>
        Full name
        <input name="full_name" required maxLength={120} defaultValue={student?.full_name} className={inputClass} />
      </label>
      <label className={labelClass}>
        Date of birth
        <input name="date_of_birth" type="date" required defaultValue={student?.date_of_birth ?? ""} max={new Date().toISOString().slice(0, 10)} className={inputClass} />
      </label>
      <label className={labelClass}>
        Current playing level <span className="text-zinc-500">(decides which classes are offered)</span>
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
        Photo / video consent
        <select name="photo_consent" defaultValue={consent} className={inputClass}>
          <option value="">Not answered</option>
          <option value="yes">Yes, photos and videos are OK</option>
          <option value="no">No photos or videos please</option>
        </select>
      </label>
      <label className={`${labelClass} sm:col-span-2`}>
        Medical notes / allergies / injuries <span className="text-zinc-500">(write &ldquo;None&rdquo; if not applicable)</span>
        <textarea name="medical" rows={2} maxLength={1000} defaultValue={student?.medical ?? ""} className={inputClass} />
      </label>
      <label className={`${labelClass} sm:col-span-2`}>
        Notes for coaches <span className="text-zinc-500">(optional)</span>
        <textarea name="notes" rows={2} maxLength={1000} defaultValue={student?.notes ?? ""} className={inputClass} />
      </label>
    </div>
  );
}
