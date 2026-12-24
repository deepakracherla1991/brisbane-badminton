"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireAdmin } from "@/lib/portal/auth";
import { PROGRAM_IMAGE_BUCKET } from "@/lib/program-images";
import type { FormState } from "@/lib/portal/types";
import { MAX_CATEGORY_DEPTH, categoryPath, descendantIds, type ShopCategory } from "@/lib/shop";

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
  const { data: all } = await supabase.from("shop_categories").select("*").returns<ShopCategory[]>();
  const list = all ?? [];
  if (parentId) {
    if (id && descendantIds(list, id).includes(parentId)) return { error: "A category can't go inside one of its own sub-categories." };
    // Levels below this category (0 if it has no sub-categories).
    const below = (cid: string): number => Math.max(0, ...list.filter((c) => c.parent_id === cid).map((c) => 1 + below(c.id)));
    if (categoryPath(list, parentId).length + 1 + (id ? below(id) : 0) > MAX_CATEGORY_DEPTH)
      return { error: `Categories go ${MAX_CATEGORY_DEPTH} levels deep at most (e.g. Racquets → Yonex → Astrox). Choose a higher category.` };
  }
  const image = str(fd, "image_url");
  if (image && !image.startsWith("/") && !image.startsWith("https://")) return { error: "The photo link isn't valid. Upload it again." };
  const fields = {
    name,
    parent_id: parentId,
    description: str(fd, "description").slice(0, 300) || null,
    image_url: image || null,
    sort_order: sortOrder,
    active: fd.get("active") === "on",
  };
  if (!id) {
    const parentSlug = list.find((c) => c.id === parentId)?.slug ?? "";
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
  const { data: all } = await supabase.from("shop_categories").select("*").returns<ShopCategory[]>();
  const ids = descendantIds(all ?? [], id);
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
