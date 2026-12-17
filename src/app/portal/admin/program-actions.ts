"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireAdmin } from "@/lib/portal/auth";
import { PROGRAM_IMAGE_BUCKET } from "@/lib/program-images";
import type { FormState } from "@/lib/portal/types";

const str = (fd: FormData, key: string) => String(fd.get(key) ?? "").trim();

const slugify = (v: string) =>
  v
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);

/** Internal paths ("/academy/enrol#camps") or full https links only. */
const isSafeHref = (v: string) => /^\/(?!\/)[^\s]*$/.test(v) || /^https:\/\/[^\s]+$/.test(v);

function refresh() {
  revalidatePath("/academy");
  revalidatePath("/portal/admin/programs");
}

/** The storage path of an image uploaded to our program-images bucket, or null for other images. */
function ownImagePath(url: string | null | undefined) {
  const marker = `/storage/v1/object/public/${PROGRAM_IMAGE_BUCKET}/`;
  const i = url?.indexOf(marker) ?? -1;
  return url && i >= 0 ? decodeURIComponent(url.slice(i + marker.length)) : null;
}

export async function saveProgram(_: FormState, fd: FormData): Promise<FormState> {
  await requireAdmin();
  const id = str(fd, "id");
  const name = str(fd, "name");
  const audience = str(fd, "audience");
  const summary = str(fd, "summary");
  const href = str(fd, "href") || "/contact";
  const imageUrl = str(fd, "image_url") || null;
  const sortOrder = Number.parseInt(str(fd, "sort_order") || "100", 10);
  const active = fd.get("active") === "on";

  if (!name) return { error: "Enter the program name." };
  if (name.length > 80) return { error: "Keep the name under 80 characters." };
  if (audience.length > 60) return { error: "Keep \"Who it's for\" under 60 characters." };
  if (!summary) return { error: "Enter a short description." };
  if (summary.length > 300) return { error: "Keep the description under 300 characters." };
  if (!isSafeHref(href)) return { error: "The button link must be a page on this site (starting with /) or an https:// link." };
  if (imageUrl && !imageUrl.startsWith("/") && !imageUrl.startsWith("https://")) return { error: "That image link isn't valid. Upload the photo again." };
  if (!Number.isFinite(sortOrder)) return { error: "Display order must be a number." };

  const fields = { name, audience, summary, href, image_url: imageUrl, sort_order: sortOrder, active, updated_at: new Date().toISOString() };
  const supabase = await createClient();

  if (!id) {
    const base = slugify(str(fd, "slug") || name) || "program";
    const { data: taken } = await supabase.from("academy_programs").select("slug").like("slug", `${base}%`);
    const used = new Set((taken ?? []).map((r: { slug: string }) => r.slug));
    let slug = base;
    for (let n = 2; used.has(slug); n++) slug = `${base}-${n}`;
    const { error } = await supabase.from("academy_programs").insert({ ...fields, slug });
    if (error) return { error: error.message.includes("academy_programs") ? "Run migration 0013 in Supabase first (see README)." : error.message };
    refresh();
    return { success: `${name} added. It now shows on the Academy page${active ? "" : " once you tick \"Show on website\""}.` };
  }

  const { data: before } = await supabase.from("academy_programs").select("image_url").eq("id", id).single<{ image_url: string | null }>();
  const { error } = await supabase.from("academy_programs").update(fields).eq("id", id);
  if (error) return { error: error.message };
  // Tidy up a replaced photo we uploaded earlier.
  const old = ownImagePath(before?.image_url);
  if (old && before?.image_url !== imageUrl) await supabase.storage.from(PROGRAM_IMAGE_BUCKET).remove([old]);
  refresh();
  return { success: "Saved. The Academy page is updated." };
}

export async function deleteProgram(_: FormState, fd: FormData): Promise<FormState> {
  await requireAdmin();
  const id = str(fd, "id");
  const supabase = await createClient();
  const { data: row } = await supabase.from("academy_programs").select("name, image_url").eq("id", id).single<{ name: string; image_url: string | null }>();
  if (!row) return { error: "Program not found." };
  const { error } = await supabase.from("academy_programs").delete().eq("id", id);
  if (error) return { error: error.message };
  const img = ownImagePath(row.image_url);
  if (img) await supabase.storage.from(PROGRAM_IMAGE_BUCKET).remove([img]);
  refresh();
  return { success: `${row.name} deleted.` };
}
