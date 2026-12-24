"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireAdmin } from "@/lib/portal/auth";
import { PROGRAM_IMAGE_BUCKET } from "@/lib/program-images";
import type { FormState } from "@/lib/portal/types";

const str = (fd: FormData, key: string) => String(fd.get(key) ?? "").trim();

function refresh() {
  revalidatePath("/academy");
  revalidatePath("/portal/admin/coaches");
}

/** The storage path of a photo we uploaded, or null for other photos (e.g. the originals in /public). */
function ownImagePath(url: string | null | undefined) {
  const marker = `/storage/v1/object/public/${PROGRAM_IMAGE_BUCKET}/`;
  const i = url?.indexOf(marker) ?? -1;
  return url && i >= 0 ? decodeURIComponent(url.slice(i + marker.length)) : null;
}

const missing = (m: string) => (/academy_coaches/.test(m) ? "Run supabase/migrations/0020_academy_coaches.sql in Supabase first, then save again." : m);

export async function saveCoach(_: FormState, fd: FormData): Promise<FormState> {
  await requireAdmin();
  const id = str(fd, "id");
  const name = str(fd, "name");
  const role = str(fd, "role") || "Academy coach";
  const bio = str(fd, "bio") || null;
  const imageUrl = str(fd, "image_url") || null;
  const sortOrder = Number.parseInt(str(fd, "sort_order") || "100", 10);
  const active = fd.get("active") === "on";

  if (!name) return { error: "Enter the coach's name." };
  if (name.length > 80) return { error: "Keep the name under 80 characters." };
  if (role.length > 80) return { error: "Keep the role under 80 characters." };
  if (bio && bio.length > 600) return { error: "Keep the profile under 600 characters." };
  if (imageUrl && !imageUrl.startsWith("/") && !imageUrl.startsWith("https://")) return { error: "That photo link isn't valid. Upload the photo again." };
  if (!Number.isFinite(sortOrder)) return { error: "Display order must be a number." };

  const fields = { name, role, bio, image_url: imageUrl, sort_order: sortOrder, active, updated_at: new Date().toISOString() };
  const supabase = await createClient();

  if (!id) {
    const { error } = await supabase.from("academy_coaches").insert(fields);
    if (error) return { error: missing(error.message) };
    refresh();
    return { success: `${name} added${active ? ". They now show on the Academy page." : ". Tick \"Show on website\" to show them on the Academy page."}` };
  }

  const { data: before } = await supabase.from("academy_coaches").select("image_url").eq("id", id).maybeSingle<{ image_url: string | null }>();
  const { error } = await supabase.from("academy_coaches").update(fields).eq("id", id);
  if (error) return { error: missing(error.message) };
  const old = ownImagePath(before?.image_url);
  if (old && before?.image_url !== imageUrl) await supabase.storage.from(PROGRAM_IMAGE_BUCKET).remove([old]);
  refresh();
  return { success: "Saved. The Academy page is updated." };
}

export async function deleteCoach(_: FormState, fd: FormData): Promise<FormState> {
  await requireAdmin();
  const supabase = await createClient();
  const { data: row } = await supabase.from("academy_coaches").select("name, image_url").eq("id", str(fd, "id")).maybeSingle<{ name: string; image_url: string | null }>();
  if (!row) return { error: "Coach not found." };
  const { error } = await supabase.from("academy_coaches").delete().eq("id", str(fd, "id"));
  if (error) return { error: error.message };
  const img = ownImagePath(row.image_url);
  if (img) await supabase.storage.from(PROGRAM_IMAGE_BUCKET).remove([img]);
  refresh();
  return { success: `${row.name} deleted.` };
}
