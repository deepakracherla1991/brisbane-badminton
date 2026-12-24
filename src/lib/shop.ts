import { createClient } from "@supabase/supabase-js";
import { isSupabaseConfigured, supabaseKey, supabaseUrl } from "@/lib/supabase/config";

/** Pro Shop data (Admin → Pro shop, migration 0025). */
export type ShopCategory = {
  id: string;
  parent_id: string | null;
  name: string;
  slug: string;
  description: string | null;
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

/** Top-level categories, each followed by its sub-categories, in display order. */
export function categoryTree(list: ShopCategory[]) {
  const byOrder = (a: ShopCategory, b: ShopCategory) => a.sort_order - b.sort_order || a.name.localeCompare(b.name);
  return list
    .filter((c) => !c.parent_id || !list.some((p) => p.id === c.parent_id))
    .sort(byOrder)
    .map((c) => ({ ...c, children: list.filter((s) => s.parent_id === c.id).sort(byOrder) }));
}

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
