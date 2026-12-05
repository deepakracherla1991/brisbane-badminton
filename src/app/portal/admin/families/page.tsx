import type { Metadata } from "next";
import { createClient } from "@/lib/supabase/server";
import { requireAdmin } from "@/lib/portal/auth";
import { ageFromDob } from "@/lib/portal/format";
import { ActionForm, SubmitButton, inputClass } from "@/components/portal/forms";
import { updateChildAdmin } from "../booking-actions";
import { sortFamily } from "@/lib/booking/server";
import type { Profile, Student } from "@/lib/portal/types";

export const metadata: Metadata = { title: "Families" };

type Parent = Pick<Profile, "id" | "full_name" | "email" | "phone"> & { students: Student[] };

export default async function FamiliesPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  await requireAdmin();
  const { q = "" } = await searchParams;
  const supabase = await createClient();
  const [{ data: parents }, { data: invites }] = await Promise.all([
    supabase.from("profiles").select("id, full_name, email, phone, students(*)").order("full_name").limit(500).returns<Parent[]>(),
    supabase.from("squad_invites").select("student_id").returns<{ student_id: string }[]>(),
  ]);
  const invited = new Set((invites ?? []).map((i) => i.student_id));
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
          <p className="mt-2 text-zinc-400">Set the family order used for sibling discounts, and invite players to the Advanced Squad.</p>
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
                  <ActionForm action={updateChildAdmin} className="grid gap-3 sm:grid-cols-[1.4fr_120px_auto_1.4fr_auto] sm:items-end">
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
                      Family order
                      <input name="sibling_order" type="number" min={1} max={20} defaultValue={s.sibling_order ?? ""} placeholder="auto" className={inputClass} />
                    </label>
                    <label className="flex items-center gap-2 pb-3 text-sm text-zinc-300">
                      <input type="checkbox" name="squad_invite" defaultChecked={invited.has(s.id)} className="h-4 w-4 accent-[#d92027]" /> Squad invite
                    </label>
                    <label className="text-xs text-zinc-400">
                      Reason (needed if order changes)
                      <input name="reason" maxLength={500} className={inputClass} />
                    </label>
                    <SubmitButton variant="ghost" className="!py-2 !text-xs">
                      Save
                    </SubmitButton>
                  </ActionForm>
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
