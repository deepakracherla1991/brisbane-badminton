import type { Metadata } from "next";
import { createClient } from "@/lib/supabase/server";
import { requireAdmin } from "@/lib/portal/auth";
import { ageFromDob } from "@/lib/portal/format";
import { ActionForm, SubmitButton, inputClass } from "@/components/portal/forms";
import { addStudentNote, updateChildAdmin } from "../booking-actions";
import { deleteAccount, mergeAccounts, updateAccount } from "../account-actions";
import { sortFamily } from "@/lib/booking/server";
import type { Profile, Student } from "@/lib/portal/types";
import { playerOptions } from "@/content/enrolment";

export const metadata: Metadata = { title: "Families" };

type Parent = Pick<Profile, "id" | "full_name" | "email" | "phone" | "role" | "phone_verified_at"> & { students: Student[]; bookings: { id: string }[] };

export default async function FamiliesPage({ searchParams }: { searchParams: Promise<{ q?: string; all?: string }> }) {
  const me = await requireAdmin();
  const { q = "", all } = await searchParams;
  const supabase = await createClient();
  const [{ data: parents }, { data: invites }, { data: notes }] = await Promise.all([
    supabase.from("profiles").select("*, students(*), bookings(id)").order("full_name").limit(1000).returns<Parent[]>(),
    supabase.from("squad_invites").select("student_id").returns<{ student_id: string }[]>(),
    supabase.from("student_notes").select("id, student_id, body, created_at, profiles(full_name)").order("created_at", { ascending: false }).limit(2000).returns<{ id: string; student_id: string; body: string; created_at: string; profiles: { full_name: string } | null }[]>(),
  ]);
  const invited = new Set((invites ?? []).map((i) => i.student_id));
  const notesFor = (id: string) => (notes ?? []).filter((n) => n.student_id === id);
  const needle = q.trim().toLowerCase();
  // Mobile numbers match on digits only, with +61 treated as 0 (so "0433 300 506" finds "+61433300506").
  const phoneDigits = (v: string | null | undefined) => (v ?? "").replace(/\D/g, "").replace(/^61(?=\d{9}$)/, "0");
  const needleDigits = phoneDigits(needle);
  const families = (parents ?? [])
    // Accounts without players are hidden unless "Show all accounts" is on (e.g. to merge or delete them).
    .filter((p) => p.students.length || (all && p.role !== "admin"))
    .filter(
      (p) =>
        !needle ||
        [p.full_name, p.email, ...p.students.map((s) => s.full_name)].some((v) => v.toLowerCase().includes(needle)) ||
        (needleDigits.length >= 3 && phoneDigits(p.phone).includes(needleDigits)),
    );

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="eyebrow mb-2">Admin</p>
          <h1 className="text-4xl font-bold">Families</h1>
          <p className="mt-2 text-zinc-400">Set each player's level, invite players to the Advanced Squad and keep staff notes. Use Manage account to edit, merge duplicate accounts or delete an account.</p>
        </div>
        <form>
          {all && <input type="hidden" name="all" value="1" />}
          <input name="q" defaultValue={q} placeholder="Search name, email or mobile" className="w-64 rounded-full border border-line bg-ink px-4 py-2 text-sm text-white placeholder:text-zinc-500" />
        </form>
      </div>
      <p className="-mt-2 text-sm">
        <a href={`/portal/admin/families?${new URLSearchParams({ ...(q ? { q } : {}), ...(all ? {} : { all: "1" }) })}`} className="text-brand-300 hover:text-white">
          {all ? "Hide accounts with no players" : "Show all accounts, including ones with no players"}
        </a>
      </p>
      <ul className="space-y-4">
        {families.map((p) => (
          <li key={p.id} className="card p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="font-bold text-white">
                  {p.full_name || "(no name)"}
                  {p.role === "admin" && <span className="ml-2 rounded-full bg-brand/20 px-2 py-0.5 text-[11px] font-normal text-brand-300">Admin</span>}
                </p>
                <p className="text-sm text-zinc-400">
                  {p.email} · {p.phone ?? "no mobile"}
                  {p.phone && p.phone_verified_at && <span className="text-emerald-300" title="Mobile verified by SMS code"> ✓ verified</span>}
                  {p.phone && p.phone_verified_at === null && <span className="text-zinc-500"> (not verified)</span>} · {p.bookings.length} booking{p.bookings.length === 1 ? "" : "s"}
                </p>
              </div>
              <details className="group w-full sm:w-auto">
                <summary className="cursor-pointer list-none rounded-full border border-line px-4 py-1.5 text-center text-sm text-zinc-300 hover:text-white [&::-webkit-details-marker]:hidden">
                  <span className="group-open:hidden">Manage account</span>
                  <span className="hidden group-open:inline">Close</span>
                </summary>
                <div className="mt-3 space-y-4 rounded-xl border border-line bg-ink p-4 sm:w-[28rem]">
                  <ActionForm action={updateAccount} className="grid gap-3 sm:grid-cols-2">
                    <input type="hidden" name="id" value={p.id} />
                    <label className="text-xs text-zinc-400">
                      Name
                      <input name="full_name" required maxLength={120} defaultValue={p.full_name} className={inputClass} />
                    </label>
                    <label className="text-xs text-zinc-400">
                      Mobile
                      <input name="phone" maxLength={30} defaultValue={p.phone ?? ""} className={inputClass} />
                    </label>
                    <p className="text-xs text-zinc-500 sm:col-span-2">The email is the login, so only the account holder can change it.</p>
                    <div>
                      <SubmitButton variant="ghost">Save account</SubmitButton>
                    </div>
                  </ActionForm>
                  {p.role !== "admin" && (
                    <>
                      <ActionForm
                        action={mergeAccounts}
                        confirm={`Merge ${p.full_name || p.email} into the chosen account? Its players and bookings move across, and this account and its login (${p.email}) are deleted. This can't be undone.`}
                        className="space-y-2 border-t border-line pt-4"
                      >
                        <input type="hidden" name="from" value={p.id} />
                        <label className="block text-xs text-zinc-400">
                          Merge into another account <span className="text-zinc-500">(for duplicates: players and bookings move there, this account is deleted)</span>
                          <select name="into" required defaultValue="" className={inputClass}>
                            <option value="" disabled>
                              Choose the account to keep
                            </option>
                            {(parents ?? [])
                              .filter((o) => o.id !== p.id)
                              .map((o) => (
                                <option key={o.id} value={o.id}>
                                  {o.full_name || "(no name)"} · {o.email}
                                </option>
                              ))}
                          </select>
                        </label>
                        <SubmitButton variant="ghost" pendingText="Merging…">
                          Merge accounts
                        </SubmitButton>
                      </ActionForm>
                      {p.id !== me.id && (
                        <ActionForm
                          action={deleteAccount}
                          confirm={`Delete ${p.full_name || p.email}'s account (${p.email})? Their login and ${p.students.length} player${p.students.length === 1 ? "" : "s"} are removed. This can't be undone.`}
                          className="space-y-2 border-t border-line pt-4"
                        >
                          <input type="hidden" name="id" value={p.id} />
                          <p className="text-xs text-zinc-500">
                            {p.bookings.length
                              ? "This account has bookings, so it can't be deleted. Delete the bookings first, or merge it into another account to keep them."
                              : "Deletes the login, the account and its players."}
                          </p>
                          {!p.bookings.length && (
                            <SubmitButton variant="danger" pendingText="Deleting…">
                              Delete account
                            </SubmitButton>
                          )}
                        </ActionForm>
                      )}
                    </>
                  )}
                </div>
              </details>
            </div>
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
