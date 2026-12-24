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
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
const cents = (v: string) => {
  const n = Number.parseFloat(v.replace(/[$,\s]/g, ""));
  return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) : NaN;
};
const missing = (m: string) => (/shop_(products|categories)/.test(m) && /relation|schema cache|does not exist/.test(m) ? "Run supabase/migrations/0025_pro_shop.sql in Supabase first, then save again." : m);

function refresh() {
  revalidatePath("/pro-shop", "layout");
  revalidatePath("/portal/admin/shop");
}

/** A slug not used yet in the table, e.g. "astrox-88d", "astrox-88d-2". */
async function uniqueSlug(supabase: Awaited<ReturnType<typeof createClient>>, table: string, base: string, ownId?: string) {
  const root = base || "item";
  const { data } = await supabase.from(table).select("id, slug").like("slug", `${root}%`);
  const used = new Set((data ?? []).filter((r: { id: string }) => r.id !== ownId).map((r: { slug: string }) => r.slug));
  let slug = root;
  for (let n = 2; used.has(slug); n++) slug = `${root}-${n}`;
  return slug;
}

/** The storage path of a photo we uploaded, or null for other photos. */
function ownImagePath(url: string) {
  const marker = `/storage/v1/object/public/${PROGRAM_IMAGE_BUCKET}/`;
  const i = url.indexOf(marker);
  return i >= 0 ? decodeURIComponent(url.slice(i + marker.length)) : null;
}

// ---------------------------------------------------------------------------
// Categories
// ---------------------------------------------------------------------------

export async function saveShopCategory(_: FormState, fd: FormData): Promise<FormState> {
  await requireAdmin();
  const id = str(fd, "id");
  const name = str(fd, "name");
  const parentId = str(fd, "parent_id") || null;
  const sortOrder = Number.parseInt(str(fd, "sort_order") || "100", 10);
  if (!name || name.length > 60) return { error: "Enter a category name (up to 60 characters)." };
  if (parentId && parentId === id) return { error: "A category can't be inside itself." };
  if (!Number.isFinite(sortOrder)) return { error: "Display order must be a number." };
  const supabase = await createClient();
  if (parentId) {
    const { data: parent } = await supabase.from("shop_categories").select("parent_id").eq("id", parentId).maybeSingle<{ parent_id: string | null }>();
    if (parent?.parent_id) return { error: "Sub-categories can only go one level deep. Choose a main category." };
    if (id) {
      const { count } = await supabase.from("shop_categories").select("id", { count: "exact", head: true }).eq("parent_id", id);
      if (count) return { error: "This category has sub-categories, so it must stay a main category." };
    }
  }
  const fields = {
    name,
    parent_id: parentId,
    description: str(fd, "description").slice(0, 300) || null,
    sort_order: sortOrder,
    active: fd.get("active") === "on",
  };
  if (!id) {
    const parentSlug = parentId ? ((await supabase.from("shop_categories").select("slug").eq("id", parentId).maybeSingle<{ slug: string }>()).data?.slug ?? "") : "";
    const slug = await uniqueSlug(supabase, "shop_categories", slugify([parentSlug, name].filter(Boolean).join(" ")));
    const { error } = await supabase.from("shop_categories").insert({ ...fields, slug });
    if (error) return { error: missing(error.message) };
    refresh();
    return { success: `${name} added.` };
  }
  const { error } = await supabase.from("shop_categories").update(fields).eq("id", id);
  if (error) return { error: missing(error.message) };
  refresh();
  return { success: "Category saved." };
}

export async function deleteShopCategory(_: FormState, fd: FormData): Promise<FormState> {
  await requireAdmin();
  const supabase = await createClient();
  const id = str(fd, "id");
  const { data: subs } = await supabase.from("shop_categories").select("id").eq("parent_id", id);
  const ids = [id, ...(subs ?? []).map((s: { id: string }) => s.id)];
  const { count } = await supabase.from("shop_products").select("id", { count: "exact", head: true }).in("category_id", ids);
  if (count) return { error: `This category has ${count} product${count === 1 ? "" : "s"}. Move them to another category first, or untick "Show on website".` };
  const { error } = await supabase.from("shop_categories").delete().eq("id", id);
  if (error) return { error: error.message };
  refresh();
  return { success: "Category deleted." };
}

// ---------------------------------------------------------------------------
// Products
// ---------------------------------------------------------------------------

export async function saveShopProduct(_: FormState, fd: FormData): Promise<FormState> {
  await requireAdmin();
  const id = str(fd, "id");
  const name = str(fd, "name");
  const price = cents(str(fd, "price"));
  const saleRaw = str(fd, "sale_price");
  const sale = saleRaw ? cents(saleRaw) : null;
  const images = ["image_1", "image_2", "image_3", "image_4"].map((k) => str(fd, k)).filter(Boolean);
  const sortOrder = Number.parseInt(str(fd, "sort_order") || "100", 10);

  if (!name || name.length > 120) return { error: "Enter the product name (up to 120 characters)." };
  if (Number.isNaN(price) || !str(fd, "price")) return { error: "Enter the price, e.g. 249.95." };
  if (sale != null && (Number.isNaN(sale) || sale >= price)) return { error: "The sale price must be less than the normal price, or leave it empty." };
  if (images.some((u) => !u.startsWith("/") && !u.startsWith("https://"))) return { error: "One of the photo links isn't valid. Upload it again." };
  if (str(fd, "description").length > 4000) return { error: "Keep the description under 4,000 characters." };
  if (!Number.isFinite(sortOrder)) return { error: "Display order must be a number." };

  const fields = {
    name,
    brand: str(fd, "brand").slice(0, 60) || null,
    category_id: str(fd, "category_id") || null,
    description: str(fd, "description") || null,
    price_cents: price,
    sale_price_cents: sale,
    images,
    in_stock: fd.get("in_stock") === "on",
    featured: fd.get("featured") === "on",
    active: fd.get("active") === "on",
    sort_order: sortOrder,
    updated_at: new Date().toISOString(),
  };
  const supabase = await createClient();

  if (!id) {
    const slug = await uniqueSlug(supabase, "shop_products", slugify([fields.brand, name].filter(Boolean).join(" ")));
    const { error } = await supabase.from("shop_products").insert({ ...fields, slug });
    if (error) return { error: missing(error.message) };
    refresh();
    return { success: `${name} added${fields.active ? " to the Pro Shop." : ". Tick \"Show on website\" to show it."}` };
  }

  const { data: before } = await supabase.from("shop_products").select("images").eq("id", id).maybeSingle<{ images: string[] }>();
  const { error } = await supabase.from("shop_products").update(fields).eq("id", id);
  if (error) return { error: missing(error.message) };
  // Tidy up photos that were replaced or removed.
  const gone = (before?.images ?? []).filter((u) => !images.includes(u)).map(ownImagePath).filter((p): p is string => !!p);
  if (gone.length) await supabase.storage.from(PROGRAM_IMAGE_BUCKET).remove(gone);
  refresh();
  return { success: "Product saved. The Pro Shop is updated." };
}

export async function deleteShopProduct(_: FormState, fd: FormData): Promise<FormState> {
  await requireAdmin();
  const supabase = await createClient();
  const { data: row } = await supabase.from("shop_products").select("name, images").eq("id", str(fd, "id")).maybeSingle<{ name: string; images: string[] }>();
  if (!row) return { error: "Product not found." };
  const { error } = await supabase.from("shop_products").delete().eq("id", str(fd, "id"));
  if (error) return { error: error.message };
  const paths = row.images.map(ownImagePath).filter((p): p is string => !!p);
  if (paths.length) await supabase.storage.from(PROGRAM_IMAGE_BUCKET).remove(paths);
  refresh();
  return { success: `${row.name} deleted.` };
}
