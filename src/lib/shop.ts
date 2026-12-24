import { createClient } from "@supabase/supabase-js";
import { isSupabaseConfigured, supabaseKey, supabaseUrl } from "@/lib/supabase/config";

/** Pro Shop data (Admin → Pro shop, migration 0025). */
export type ShopCategory = {
  id: string;
  parent_id: string | null;
  name: string;
  slug: string;
  description: string | null;
  image_url: string | null;
  sort_order: number;
  active: boolean;
};

export type ShopProduct = {
  id: string;
  category_id: string | null;
  name: string;
  slug: string;
  brand: string | null;
  description: string | null;
  price_cents: number;
  sale_price_cents: number | null;
  images: string[];
  in_stock: boolean;
  featured: boolean;
  active: boolean;
  sort_order: number;
};

/** "$249" or "$24.95". */
export const shopPrice = (cents: number) => `$${(cents / 100).toLocaleString("en-AU", { minimumFractionDigits: cents % 100 ? 2 : 0, maximumFractionDigits: 2 })}`;

/** Main category → sub-category → sub-sub-category (e.g. Racquets → Yonex → Astrox). */
export const MAX_CATEGORY_DEPTH = 3;

export type CategoryNode = ShopCategory & { depth: number; children: CategoryNode[] };

const byOrder = (a: ShopCategory, b: ShopCategory) => a.sort_order - b.sort_order || a.name.localeCompare(b.name);

/** Categories as a tree, in display order. Categories whose parent is hidden or missing become main categories. */
export function categoryTree(list: ShopCategory[]): CategoryNode[] {
  const ids = new Set(list.map((c) => c.id));
  const seen = new Set<string>();
  const build = (c: ShopCategory, depth: number): CategoryNode => {
    seen.add(c.id);
    return {
      ...c,
      depth,
      children: list
        .filter((s) => s.parent_id === c.id && !seen.has(s.id))
        .sort(byOrder)
        .map((s) => build(s, depth + 1)),
    };
  };
  return list
    .filter((c) => !c.parent_id || !ids.has(c.parent_id))
    .sort(byOrder)
    .map((c) => build(c, 1));
}

/** Every category in the tree, parents before their children. */
export function flattenTree(tree: CategoryNode[]): CategoryNode[] {
  return tree.flatMap((c) => [c, ...flattenTree(c.children)]);
}

/** The category and the categories above it, top first. */
export function categoryPath(list: ShopCategory[], id: string | null | undefined): ShopCategory[] {
  const path: ShopCategory[] = [];
  for (let c = list.find((x) => x.id === id); c && !path.includes(c); c = list.find((x) => x.id === c!.parent_id)) path.unshift(c);
  return path;
}

/** The category's id and the ids of every category inside it. */
export function descendantIds(list: ShopCategory[], id: string): string[] {
  const out = [id];
  for (let i = 0; i < out.length; i++) for (const c of list) if (c.parent_id === out[i] && !out.includes(c.id)) out.push(c.id);
  return out;
}

/** "Racquets → Yonex → Astrox". */
export const pathLabel = (list: ShopCategory[], id: string | null | undefined) =>
  categoryPath(list, id)
    .map((c) => c.name)
    .join(" → ");

const db = () => createClient(supabaseUrl, supabaseKey, { auth: { persistSession: false, autoRefreshToken: false } });

/** Shown categories and products for the public shop. Empty (ok: false) until migration 0025 is run. */
export async function getShop(): Promise<{ ok: boolean; categories: ShopCategory[]; products: ShopProduct[] }> {
  if (!isSupabaseConfigured) return { ok: false, categories: [], products: [] };
  try {
    const supabase = db();
    const [c, p] = await Promise.all([
      supabase.from("shop_categories").select("*").eq("active", true).order("sort_order").returns<ShopCategory[]>(),
      supabase.from("shop_products").select("*").eq("active", true).order("sort_order").order("name").returns<ShopProduct[]>(),
    ]);
    if (c.error || p.error) return { ok: false, categories: [], products: [] };
    return { ok: true, categories: c.data ?? [], products: p.data ?? [] };
  } catch {
    return { ok: false, categories: [], products: [] };
  }
}
