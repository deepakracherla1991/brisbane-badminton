"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireAdmin } from "@/lib/portal/auth";
import { PROGRAM_IMAGE_BUCKET } from "@/lib/program-images";
import type { FormState } from "@/lib/portal/types";

const str = (fd: FormData, key: string) => String(fd.get(key) ?? "").trim();
const isDate = (v: string) => /^\d{4}-\d{2}-\d{2}$/.test(v);
const okLink = (v: string) => v.startsWith("/") || v.startsWith("https://");
const missing = (m: string) => (/site_events/.test(m) && /relation|schema cache|does not exist/.test(m) ? "Run supabase/migrations/0026_events.sql in Supabase first, then save again." : m);

function ownImagePath(url: string | null | undefined) {
  const marker = `/storage/v1/object/public/${PROGRAM_IMAGE_BUCKET}/`;
  const i = url?.indexOf(marker) ?? -1;
  return url && i >= 0 ? decodeURIComponent(url.slice(i + marker.length)) : null;
}

function refresh() {
  revalidatePath("/events");
  revalidatePath("/portal/admin/events");
}

export async function saveEvent(_: FormState, fd: FormData): Promise<FormState> {
  await requireAdmin();
  const id = str(fd, "id");
  const title = str(fd, "title");
  const startsOn = str(fd, "starts_on");
  const endsOn = str(fd, "ends_on");
  const poster = str(fd, "image_url");
  let link = str(fd, "link_url");
  const sortOrder = Number.parseInt(str(fd, "sort_order") || "100", 10);

  if (!title || title.length > 120) return { error: "Enter a title (up to 120 characters)." };
  if ((startsOn && !isDate(startsOn)) || (endsOn && !isDate(endsOn))) return { error: "Choose the dates from the calendar." };
  if (startsOn && endsOn && endsOn < startsOn) return { error: "The end date can't be before the start date." };
  if (poster && !okLink(poster)) return { error: "The poster link isn't valid. Upload it again." };
  if (link && !okLink(link)) {
    if (/^[\w-]+(\.[\w-]+)+(\/.*)?$/.test(link)) link = `https://${link}`;
    else return { error: "The registration link must start with https:// (or / for a page on this website)." };
  }
  if (!Number.isFinite(sortOrder)) return { error: "Display order must be a number." };

  const fields = {
    kind: str(fd, "kind") === "tournament" ? "tournament" : "event",
    title,
    description: str(fd, "description").slice(0, 3000) || null,
    poster_url: poster || null,
    starts_on: startsOn || null,
    ends_on: endsOn || null,
    location: str(fd, "location").slice(0, 120) || null,
    link_url: link || null,
    link_label: link ? str(fd, "link_label").slice(0, 40) || null : null,
    active: fd.get("active") === "on",
    sort_order: sortOrder,
    updated_at: new Date().toISOString(),
  };
  const supabase = await createClient();
  if (!id) {
    const { error } = await supabase.from("site_events").insert(fields);
    if (error) return { error: missing(error.message) };
    refresh();
    return { success: `${title} added${fields.active ? " to Events & Tournaments." : ". Tick \"Show on website\" to show it."}` };
  }
  const { data: before } = await supabase.from("site_events").select("poster_url").eq("id", id).maybeSingle<{ poster_url: string | null }>();
  const { error } = await supabase.from("site_events").update(fields).eq("id", id);
  if (error) return { error: missing(error.message) };
  const old = before?.poster_url !== fields.poster_url ? ownImagePath(before?.poster_url) : null;
  if (old) await supabase.storage.from(PROGRAM_IMAGE_BUCKET).remove([old]);
  refresh();
  return { success: "Saved. The Events page is updated." };
}

export async function deleteEvent(_: FormState, fd: FormData): Promise<FormState> {
  await requireAdmin();
  const supabase = await createClient();
  const { data: row } = await supabase.from("site_events").select("title, poster_url").eq("id", str(fd, "id")).maybeSingle<{ title: string; poster_url: string | null }>();
  if (!row) return { error: "Event not found." };
  const { error } = await supabase.from("site_events").delete().eq("id", str(fd, "id"));
  if (error) return { error: error.message };
  const path = ownImagePath(row.poster_url);
  if (path) await supabase.storage.from(PROGRAM_IMAGE_BUCKET).remove([path]);
  refresh();
  return { success: `${row.title} deleted.` };
}
