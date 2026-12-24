import { brisbaneToday, familyPlaces, placeLabel } from "@/lib/booking/types";
import type { Metadata } from "next";
import { createClient } from "@/lib/supabase/server";
import { requireParent } from "@/lib/portal/auth";
import { ageFromDob } from "@/lib/portal/format";
import { ActionForm, SubmitButton } from "@/components/portal/forms";
import { StudentFields } from "@/components/portal/StudentFields";
import { addStudent, deleteStudent, updateStudent } from "../actions";
import type { Student } from "@/lib/portal/types";

export const metadata: Metadata = { title: "Family" };

export default async function StudentsPage() {
  const profile = await requireParent("/portal/students");
  const supabase = await createClient();
  const { data: students } = await supabase
    .from("students")
    .select("*, enrolments(status)")
    .eq("owner_id", profile.id)
    .eq("active", true)
    .order("sibling_order", { ascending: true, nullsFirst: false })
    .order("created_at")
    .returns<(Student & { enrolments: { status: string }[] })[]>();

  const famPlaces = familyPlaces(students ?? [], brisbaneToday());

  return (
    <div className="grid gap-10 lg:grid-cols-[1.3fr_1fr]">
      <section>
        <p className="eyebrow mb-2">Family</p>
        <h1 className="text-4xl font-bold">Your players</h1>
        <p className="mt-2 text-zinc-400">
          Save each player once. Their details are reused every term. Players aged 18 or over are adults. Sibling discounts apply to children in the
          order they&apos;re added (1st, 2nd, 3rd child).
        </p>

        <ul className="mt-8 space-y-3">
          {students?.length ? (
            students.map((s) => {
              const age = ageFromDob(s.date_of_birth);
              const place = famPlaces.get(s.id);
              const active = s.enrolments.filter((e) => e.status !== "withdrawn").length;
              return (
                <li key={s.id} className="card">
                  <details className="group">
                    <summary className="flex cursor-pointer list-none items-center justify-between gap-4 p-5 [&::-webkit-details-marker]:hidden">
                      <div>
                        <h2 className="text-xl font-bold">{s.full_name}</h2>
                        <p className="text-sm text-zinc-400">
                          {placeLabel(place)} · {age != null ? `Age ${age}` : "No date of birth"} · {s.level ?? "Level not set"} · {active} active class{active === 1 ? "" : "es"}
                        </p>
                      </div>
                      <span className="text-sm text-brand-300 group-open:hidden">Edit</span>
                      <span className="hidden text-sm text-zinc-400 group-open:inline">Close</span>
                    </summary>
                    <div className="border-t border-line p-5">
                      <ActionForm action={updateStudent}>
                        <input type="hidden" name="id" value={s.id} />
                        <StudentFields student={s} />
                        <div className="mt-4">
                          <SubmitButton>Save changes</SubmitButton>
                        </div>
                      </ActionForm>
                      <ActionForm action={deleteStudent} confirm={`Remove ${s.full_name}?`} className="mt-4 border-t border-line pt-4">
                        <input type="hidden" name="id" value={s.id} />
                        <SubmitButton variant="danger" pendingText="Removing…" className="!px-3.5 !py-1.5 !text-xs">
                          Remove player
                        </SubmitButton>
                      </ActionForm>
                    </div>
                  </details>
                </li>
              );
            })
          ) : (
            <li className="card p-6 text-zinc-400">No players yet. Add yourself, your partner or your children using the form.</li>
          )}
        </ul>
      </section>

      <section className="lg:pt-24">
        <div className="card p-6">
          <h2 className="text-2xl font-bold">Add a player</h2>
          <p className="mt-1 text-sm text-zinc-400">
            Add everyone you&apos;ll book for: yourself, your partner or your children. Use their own name and date of birth; players aged 18 or over
            see the adult programs.
          </p>
          <ActionForm action={addStudent} resetOnSuccess className="mt-5">
            <StudentFields />
            <div className="mt-4">
              <SubmitButton pendingText="Adding…">Add player</SubmitButton>
            </div>
          </ActionForm>
        </div>
      </section>
    </div>
  );
}
