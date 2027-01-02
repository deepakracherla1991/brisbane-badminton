"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireUser } from "@/lib/portal/auth";
import { isSmsVerifyConfigured } from "@/lib/sms-verify";
import { getOrigin } from "@/lib/portal/origin";
import { sendPromotedEmails } from "@/lib/email";
import { playerOptions } from "@/content/enrolment";
import type { FormState, Promotion } from "@/lib/portal/types";

const str = (fd: FormData, key: string) => String(fd.get(key) ?? "").trim();

function refresh() {
  revalidatePath("/portal", "layout");
}

export async function updateProfile(_: FormState, fd: FormData): Promise<FormState> {
  const profile = await requireUser("/portal/account");
  const fullName = str(fd, "full_name").slice(0, 120);
  if (!fullName) return { error: "Please enter your name." };
  // With SMS codes set up, the mobile only changes through the code check (Change mobile number).
  const smsCodes = isSmsVerifyConfigured && profile.role !== "admin";
  const phone = str(fd, "phone").slice(0, 30);
  if (!smsCodes && (!/^\+?[\d\s()-]+$/.test(phone) || (phone.match(/\d/g)?.length ?? 0) < 8)) return { error: "Please enter a valid mobile number." };
  const supabase = await createClient();
  const { error } = await supabase
    .from("profiles")
    .update(smsCodes ? { full_name: fullName } : { full_name: fullName, phone })
    .eq("id", profile.id);
  if (error) return { error: "Couldn't save your details. Please try again." };
  refresh();
  return { success: "Your details have been saved." };
}

function studentFields(fd: FormData) {
  const dob = str(fd, "date_of_birth");
  const level = str(fd, "level");
  const consent = str(fd, "photo_consent");
  return {
    full_name: str(fd, "full_name").slice(0, 120),
    date_of_birth: /^\d{4}-\d{2}-\d{2}$/.test(dob) ? dob : null,
    level: playerOptions.level.includes(level) ? level : null,
    medical: str(fd, "medical").slice(0, 1000) || null,
    photo_consent: consent === "yes" ? true : consent === "no" ? false : null,
    notes: str(fd, "notes").slice(0, 1000) || null,
  };
}

/** Warn before adding a second child with the same name and date of birth. */
async function isDuplicateChild(ownerId: string, name: string, dob: string | null, exceptId?: string) {
  const supabase = await createClient();
  let q = supabase.from("students").select("id").eq("owner_id", ownerId).ilike("full_name", name.replace(/[%_\\]/g, "\\$&"));
  q = dob ? q.eq("date_of_birth", dob) : q.is("date_of_birth", null);
  if (exceptId) q = q.neq("id", exceptId);
  const { data } = await q.limit(1);
  return !!data?.length;
}

export async function addStudent(_: FormState, fd: FormData): Promise<FormState> {
  const profile = await requireUser("/portal/students");
  if (!profile.phone) return { error: "Please add your mobile number first." };
  const fields = studentFields(fd);
  if (!fields.full_name) return { error: "Please enter the player's name." };
  if (!fields.date_of_birth) return { error: "Please enter the date of birth." };
  if (!fields.level) return { error: "Please choose the current playing level." };
  if (fields.photo_consent == null) return { error: "Please answer the photo and video consent question." };
  if (!fields.medical) return { error: "Please fill in medical notes / allergies / injuries (write \"None\" if not applicable)." };
  if ((await isDuplicateChild(profile.id, fields.full_name, fields.date_of_birth))) {
    return { error: `${fields.full_name} with this date of birth is already in your family.` };
  }
  const supabase = await createClient();
  const { error } = await supabase.from("students").insert({ ...fields, owner_id: profile.id });
  if (error) return { error: "Couldn't add the student. Please try again." };
  refresh();
  return { success: `${fields.full_name} has been added.` };
}

export async function updateStudent(_: FormState, fd: FormData): Promise<FormState> {
  await requireUser("/portal/students");
  const fields = studentFields(fd);
  if (!fields.full_name) return { error: "Please enter the student's name." };
  if (!fields.date_of_birth) return { error: "Please enter the date of birth." };
  if (!fields.medical) return { error: "Please fill in medical notes / allergies / injuries (write \"None\" if not applicable)." };
  const supabase = await createClient();
  const id = str(fd, "id");
  const { data: current } = await supabase.from("students").select("photo_consent").eq("id", id).maybeSingle<{ photo_consent: boolean | null }>();
  if (!current) return { error: "Child not found." };
  // Consent is locked once answered (only the academy can change it).
  const { photo_consent, ...rest } = fields;
  if (current.photo_consent == null && photo_consent == null) return { error: "Please answer the photo and video consent question." };
  const { error } = await supabase
    .from("students")
    .update(current.photo_consent == null ? { ...rest, photo_consent } : rest)
    .eq("id", id);
  if (error) return { error: "Couldn't save the changes. Please try again." };
  refresh();
  return { success: "Saved." };
}

export async function deleteStudent(_: FormState, fd: FormData): Promise<FormState> {
  await requireUser("/portal/students");
  const id = str(fd, "id");
  const supabase = await createClient();
  const { count } = await supabase
    .from("enrolments")
    .select("id", { count: "exact", head: true })
    .eq("student_id", id)
    .neq("status", "withdrawn");
  if (count) return { error: "This child still has active bookings or classes. Cancel them first, or contact the academy." };
  // Children with booking history are kept (marked inactive) so past records stay intact.
  const { count: history } = await supabase.from("bookings").select("id", { count: "exact", head: true }).eq("student_id", id);
  if (history) {
    const { error } = await supabase.from("students").update({ active: false }).eq("id", id);
    if (error) return { error: "Couldn't remove the child. Please try again." };
    refresh();
    return { success: "Removed from your family. Past bookings are kept on record." };
  }
  const { error } = await supabase.from("students").delete().eq("id", id);
  if (error) return { error: "Couldn't remove the student. Please try again." };
  refresh();
  return { success: "Student removed." };
}

export async function withdraw(_: FormState, fd: FormData): Promise<FormState> {
  await requireUser("/portal");
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("withdraw_enrolment", { p_enrolment_id: str(fd, "enrolment_id") });
  if (error) return { error: error.message };
  const promoted = (data ?? []) as Promotion[];
  if (promoted.length) await sendPromotedEmails(promoted, await getOrigin());
  refresh();
  return { success: "Withdrawn." };
}

/** Saves the parent's mobile number (required before they can use the portal). */
export async function savePhone(_: FormState, fd: FormData): Promise<FormState> {
  const profile = await requireUser("/portal");
  const phone = str(fd, "phone").slice(0, 30);
  if (!/^\+?[\d\s()-]+$/.test(phone) || (phone.match(/\d/g)?.length ?? 0) < 8) return { error: "Please enter a valid mobile number." };
  const supabase = await createClient();
  const { error } = await supabase.from("profiles").update({ phone }).eq("id", profile.id);
  if (error) return { error: "Couldn't save your mobile number. Please try again." };
  refresh();
  return { success: "Thanks! Your mobile number is saved." };
}
