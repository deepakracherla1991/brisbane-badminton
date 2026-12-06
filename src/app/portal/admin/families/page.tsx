import type { Metadata } from "next";
import { createClient } from "@/lib/supabase/server";
import { requireAdmin } from "@/lib/portal/auth";
import { ageFromDob } from "@/lib/portal/format";
import { ActionForm, SubmitButton, inputClass } from "@/components/portal/forms";
import { addStudentNote, updateChildAdmin } from "../booking-actions";
import { sortFamily } from "@/lib/booking/server";
import type { Profile, Student } from "@/lib/portal/types";
import { playerOptions } from "@/content/enrolment";

export const metadata: Metadata = { title: "Families" };

type Parent = Pick<Profile, "id" | "full_name" | "email" | "phone"> & { students: Student[] };

export default async function FamiliesPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  await requireAdmin();
  const { q = "" } = await searchParams;
  const supabase = await createClient();
  const [{ data: parents }, { data: invites }, { data: notes }] = await Promise.all([
    supabase.from("profiles").select("id, full_name, email, phone, students(*)").order("full_name").limit(500).returns<Parent[]>(),
    supabase.from("squad_invites").select("student_id").returns<{ student_id: string }[]>(),
    supabase.from("student_notes").select("id, student_id, body, created_at, profiles(full_name)").order("created_at", { ascending: false }).limit(2000).returns<{ id: string; student_id: string; body: string; created_at: string; profiles: { full_name: string } | null }[]>(),
  ]);
  const invited = new Set((invites ?? []).map((i) => i.student_id));
  const notesFor = (id: string) => (notes ?? []).filter((n) => n.student_id === id);
  const needle = q.trim().toLowerCase();
  const families = (parents ?? [])
    .filter((p) => p.students.length)
    .filter((p) => !needle || [p.full_name, p.email, ...p.students.map((s) => s.full_name)].some((v) => v.toLowerCase().includes(needle)));

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="eyebrow mb-2">Admin</p>
          <h1 className="text-4xl font-bold">Families</h1>
          <p className="mt-2 text-zinc-400">Set each child's level, invite players to the Advanced Squad, and keep staff notes on each child. Sibling discounts follow the order children were added.</p>
        </div>
        <form>
          <input name="q" defaultValue={q} placeholder="Search parent or child" className="w-64 rounded-full border border-line bg-ink px-4 py-2 text-sm text-white placeholder:text-zinc-500" />
        </form>
      </div>
      <ul className="space-y-4">
        {families.map((p) => (
          <li key={p.id} className="card p-5">
            <p className="font-bold text-white">{p.full_name}</p>
            <p className="text-sm text-zinc-400">
              {p.email} · {p.phone ?? "no mobile"}
            </p>
            <ul className="mt-4 space-y-3">
              {sortFamily(p.students.filter((s) => s.active !== false)).map((s, i) => (
                <li key={s.id} className="rounded-xl border border-line p-4">
                  <ActionForm action={updateChildAdmin} className="grid gap-3 sm:grid-cols-[1fr_170px_150px_auto_auto] sm:items-end">
                    <input type="hidden" name="id" value={s.id} />
                    <div className="text-sm">
                      <p className="font-medium text-white">
                        {i + 1}. {s.full_name}
                      </p>
                      <p className="text-zinc-400">
                        {ageFromDob(s.date_of_birth) != null ? `Age ${ageFromDob(s.date_of_birth)}` : "No DOB"} · {s.level ?? "Level not set"}
                        {s.medical && s.medical.toLowerCase() !== "none" && <span className="text-amber-300"> · Medical note</span>}
                        {s.photo_consent === false && <span className="text-amber-300"> · No photos</span>}
                      </p>
                    </div>
                    <label className="text-xs text-zinc-400">
                      Level
                      <select name="level" defaultValue={s.level && playerOptions.level.includes(s.level) ? s.level : ""} className={inputClass}>
                        <option value="" disabled>
                          Choose level
                        </option>
                        {playerOptions.level.map((l) => (
                          <option key={l}>{l}</option>
                        ))}
                      </select>
                    </label>
                    <label className="text-xs text-zinc-400">
                      Photo consent
                      <select name="photo_consent" defaultValue={s.photo_consent == null ? "" : s.photo_consent ? "yes" : "no"} className={inputClass}>
                        <option value="">Not answered</option>
                        <option value="yes">Yes</option>
                        <option value="no">No</option>
                      </select>
                    </label>
                    <label className="flex items-center gap-2 pb-3 text-sm text-zinc-300">
                      <input type="checkbox" name="squad_invite" defaultChecked={invited.has(s.id)} className="h-4 w-4 accent-[#d92027]" /> Squad invite
                    </label>
                    <SubmitButton variant="ghost" className="!py-2 !text-xs">
                      Save
                    </SubmitButton>
                  </ActionForm>
                  <div className="mt-3 border-t border-line pt-3">
                    {notesFor(s.id).length > 0 && (
                      <ul className="mb-3 space-y-1.5 text-sm">
                        {notesFor(s.id).map((n) => (
                          <li key={n.id} className="text-zinc-300">
                            <span className="whitespace-pre-line">{n.body}</span>
                            <span className="block text-xs text-zinc-500">
                              {new Date(n.created_at).toLocaleDateString("en-AU", { timeZone: "Australia/Brisbane", day: "numeric", month: "short", year: "numeric" })} · {n.profiles?.full_name ?? "Staff"}
                            </span>
                          </li>
                        ))}
                      </ul>
                    )}
                    <ActionForm action={addStudentNote} resetOnSuccess className="flex flex-col gap-2 sm:flex-row sm:items-center">
                      <input type="hidden" name="student_id" value={s.id} />
                      <input name="note" maxLength={2000} placeholder="Add a staff note (only staff can see it)" className={`${inputClass} !mt-0 sm:flex-1`} />
                      <SubmitButton variant="ghost" className="!py-2 !text-xs">
                        Save note
                      </SubmitButton>
                    </ActionForm>
                  </div>
                </li>
              ))}
            </ul>
          </li>
        ))}
        {!families.length && <li className="card p-8 text-center text-zinc-400">No families found.</li>}
      </ul>
    </div>
  );
}
