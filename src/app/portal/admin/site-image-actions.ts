"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireAdmin } from "@/lib/portal/auth";
import { SITE_IMAGE_BUCKET, SITE_IMAGE_SLOTS } from "@/content/site-images";
import type { FormState } from "@/lib/portal/types";

const str = (fd: FormData, key: string) => String(fd.get(key) ?? "").trim();

/** The storage path of a photo uploaded to the site-images bucket, or null for other photos. */
function ownPath(url: string | null | undefined) {
  const marker = `/storage/v1/object/public/${SITE_IMAGE_BUCKET}/`;
  const i = url?.indexOf(marker) ?? -1;
  return url && i >= 0 ? decodeURIComponent(url.slice(i + marker.length)) : null;
}

/** Saves a slot's photo. An empty photo, or the original, means "use the original". */
export async function saveSiteImage(_: FormState, fd: FormData): Promise<FormState> {
  await requireAdmin();
  const slot = SITE_IMAGE_SLOTS.find((s) => s.key === str(fd, "key"));
  if (!slot) return { error: "Unknown photo." };
  const url = str(fd, "image_url");
  if (url && !url.startsWith("/") && !url.startsWith("https://")) return { error: "That photo link isn't valid. Upload it again." };

  const supabase = await createClient();
  const { data: before, error: readError } = await supabase.from("site_images").select("url").eq("key", slot.key).maybeSingle<{ url: string }>();
  if (readError) return { error: /site_images/.test(readError.message) ? "Run supabase/migrations/0018_site_images.sql in Supabase first, then save again." : readError.message };

  const original = !url || url === slot.src;
  const { error } = original
    ? await supabase.from("site_images").delete().eq("key", slot.key)
    : await supabase.from("site_images").upsert({ key: slot.key, url, updated_at: new Date().toISOString() });
  if (error) return { error: error.message };

  // Tidy up the photo this one replaced, if we uploaded it and no other slot uses it.
  const old = ownPath(before?.url);
  if (old && before?.url !== url) {
    const { count } = await supabase.from("site_images").select("key", { count: "exact", head: true }).eq("url", before!.url);
    if (!count) await supabase.storage.from(SITE_IMAGE_BUCKET).remove([old]);
  }

  revalidatePath("/", "layout");
  return { success: original ? "Saved. The original photo is back on the website." : "Saved. The new photo is on the website." };
}
