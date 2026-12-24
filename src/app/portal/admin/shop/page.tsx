import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { ExternalLink } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { requireAdmin } from "@/lib/portal/auth";
import { MAX_CATEGORY_DEPTH, categoryTree, descendantIds, flattenTree, pathLabel, shopPrice, type CategoryNode, type ShopCategory, type ShopProduct } from "@/lib/shop";
import { ActionForm, SubmitButton, inputClass, labelClass } from "@/components/portal/forms";
import { ProgramImageField } from "@/components/portal/ProgramImageField";
import { deleteShopCategory, deleteShopProduct, saveShopCategory, saveShopProduct } from "../shop-actions";

export const metadata: Metadata = { title: "Pro shop" };

/** Every category, labelled with its full path (Racquets → Yonex → Astrox). */
function CategoryOptions({ flat, all }: { flat: CategoryNode[]; all: ShopCategory[] }) {
  return (
    <>
      {flat.map((c) => (
        <option key={c.id} value={c.id}>
          {pathLabel(all, c.id)}
        </option>
      ))}
    </>
  );
}

function CategoryFields({ category, flat, all }: { category?: CategoryNode; flat: CategoryNode[]; all: ShopCategory[] }) {
  // A category can go inside any category that leaves room for its own sub-categories, and not inside itself.
  const height = (c?: CategoryNode): number => (c ? Math.max(0, ...c.children.map((x) => 1 + height(x))) : 0);
  const own = category ? descendantIds(all, category.id) : [];
  const parents = flat.filter((c) => !own.includes(c.id) && c.depth + 1 + height(category) <= MAX_CATEGORY_DEPTH);
  return (
    <div className="grid gap-3 sm:grid-cols-[1fr_1fr_8rem]">
      <label className={labelClass}>
        Name <span className="text-brand-300">*</span>
        <input name="name" required maxLength={60} defaultValue={category?.name} placeholder="e.g. Racquets, Yonex or Astrox" className={inputClass} />
      </label>
      <label className={labelClass}>
        Inside
        <select name="parent_id" defaultValue={category?.parent_id ?? ""} className={inputClass}>
          <option value="">— Main category —</option>
          {parents.map((c) => (
            <option key={c.id} value={c.id}>
              Inside {pathLabel(all, c.id)}
            </option>
          ))}
        </select>
      </label>
      <label className={labelClass}>
        Order
        <input name="sort_order" type="number" defaultValue={category?.sort_order ?? 100} className={inputClass} />
      </label>
      <label className={`${labelClass} sm:col-span-2`}>
        Short description <span className="text-zinc-500">(optional, shown at the top of the category)</span>
        <input name="description" maxLength={300} defaultValue={category?.description ?? ""} className={inputClass} />
      </label>
      <label className="flex items-center gap-2 self-end pb-2 text-sm text-zinc-300">
        <input type="checkbox" name="active" defaultChecked={category ? category.active : true} className="h-4 w-4 accent-[#d92027]" /> Show on website
      </label>
      <div className="sm:col-span-3 sm:max-w-xs">
        <ProgramImageField
          initial={category?.image_url}
          label="Category picture (optional)"
          hint="Shown on the shop's category tiles. A product on a plain background works best. If empty, a product photo is used."
        />
      </div>
    </div>
  );
}

function ProductFields({ product, flat, all, defaultCategory }: { product?: ShopProduct; flat: CategoryNode[]; all: ShopCategory[]; defaultCategory?: string }) {
  const img = (i: number) => product?.images[i] ?? null;
  return (
    <div className="grid gap-4 sm:grid-cols-4">
      <label className={`${labelClass} sm:col-span-2`}>
        Product name <span className="text-brand-300">*</span>
        <input name="name" required maxLength={120} defaultValue={product?.name} placeholder="e.g. Astrox 88D Pro" className={inputClass} />
      </label>
      <label className={labelClass}>
        Brand
        <input name="brand" maxLength={60} defaultValue={product?.brand ?? ""} placeholder="e.g. Yonex" className={inputClass} />
      </label>
      <label className={labelClass}>
        Category
        <select name="category_id" defaultValue={product?.category_id ?? defaultCategory ?? ""} className={inputClass}>
          <option value="">— No category —</option>
          <CategoryOptions flat={flat} all={all} />
        </select>
      </label>
      <label className={labelClass}>
        Price ($) <span className="text-brand-300">*</span>
        <input name="price" required type="number" min={0} step="0.01" defaultValue={product ? product.price_cents / 100 : ""} placeholder="249.95" className={inputClass} />
      </label>
      <label className={labelClass}>
        Sale price ($) <span className="text-zinc-500">(optional)</span>
        <input name="sale_price" type="number" min={0} step="0.01" defaultValue={product?.sale_price_cents != null ? product.sale_price_cents / 100 : ""} placeholder="Leave empty" className={inputClass} />
      </label>
      <label className={labelClass}>
        Display order
        <input name="sort_order" type="number" defaultValue={product?.sort_order ?? 100} className={inputClass} />
      </label>
      <div className="flex flex-col justify-end gap-2 pb-1 text-sm text-zinc-300">
        <label className="flex items-center gap-2">
          <input type="checkbox" name="in_stock" defaultChecked={product ? product.in_stock : true} className="h-4 w-4 accent-[#d92027]" /> In stock
        </label>
        <label className="flex items-center gap-2">
          <input type="checkbox" name="featured" defaultChecked={product?.featured ?? false} className="h-4 w-4 accent-[#d92027]" /> Featured on the shop page
        </label>
        <label className="flex items-center gap-2">
          <input type="checkbox" name="active" defaultChecked={product ? product.active : true} className="h-4 w-4 accent-[#d92027]" /> Show on website
        </label>
      </div>
      <label className={`${labelClass} sm:col-span-4`}>
        Description <span className="text-zinc-500">(specs, weight, balance, flex, sizes…; new lines are kept)</span>
        <textarea name="description" rows={5} maxLength={4000} defaultValue={product?.description ?? ""} className={inputClass} />
      </label>
      <div className="grid gap-4 sm:col-span-4 sm:grid-cols-2 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <ProgramImageField
            key={i}
            name={`image_${i + 1}`}
            initial={img(i)}
            label={i === 0 ? "Main photo" : `Photo ${i + 1}`}
            hint={i === 0 ? "Square photo on a plain background works best, under 5 MB." : "Optional."}
          />
        ))}
      </div>
    </div>
  );
}

export default async function ShopAdminPage({ searchParams }: { searchParams: Promise<{ cat?: string; q?: string }> }) {
  await requireAdmin();
  const { cat = "", q = "" } = await searchParams;
  const supabase = await createClient();
  const [{ data: categories, error }, { data: products }] = await Promise.all([
    supabase.from("shop_categories").select("*").order("sort_order").returns<ShopCategory[]>(),
    supabase.from("shop_products").select("*").order("sort_order").order("name").returns<ShopProduct[]>(),
  ]);
  const all = categories ?? [];
  const flat = flattenTree(categoryTree(all));
  const catName = (id: string | null) => pathLabel(all, id) || "No category";
  const catIds = cat && cat !== "none" ? descendantIds(all, cat) : null;
  const inCat = (p: ShopProduct) => (!cat ? true : cat === "none" ? !p.category_id : !!p.category_id && catIds!.includes(p.category_id));
  const needle = q.trim().toLowerCase();
  const shown = (products ?? []).filter(inCat).filter((p) => !needle || [p.name, p.brand ?? ""].some((v) => v.toLowerCase().includes(needle)));
  const count = (id: string) => {
    const ids = descendantIds(all, id);
    return (products ?? []).filter((p) => p.category_id && ids.includes(p.category_id)).length;
  };

  return (
    <div className="space-y-8">
      <div>
        <p className="eyebrow mb-2">Admin</p>
        <h1 className="text-4xl font-bold">Pro shop</h1>
        <p className="mt-2 text-zinc-400">
          Products and categories on the{" "}
          <Link href="/pro-shop" target="_blank" className="inline-flex items-center gap-1 text-brand-300 underline underline-offset-2">
            Pro Shop page <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
          . Changes appear as soon as you save. Customers enquire or buy at the front desk; there is no online checkout.
        </p>
      </div>

      {error && (
        <p role="alert" className="rounded-lg border border-brand/40 bg-brand/10 px-3 py-2 text-sm text-red-200">
          Run <code>supabase/migrations/0025_pro_shop.sql</code> in the Supabase SQL editor to manage the Pro Shop here.
        </p>
      )}

      {!error && (
        <>
          {/* Products */}
          <section className="space-y-4">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <h2 className="text-2xl font-bold">Products ({products?.length ?? 0})</h2>
              <form className="flex flex-wrap gap-2">
                <select name="cat" defaultValue={cat} className="rounded-full border border-line bg-ink px-4 py-2 text-sm text-white">
                  <option value="">All categories</option>
                  <CategoryOptions flat={flat} all={all} />
                  <option value="none">No category</option>
                </select>
                <input name="q" defaultValue={q} placeholder="Search name or brand" className="w-52 rounded-full border border-line bg-ink px-4 py-2 text-sm text-white placeholder:text-zinc-500" />
                <button className="rounded-full border border-line px-4 py-2 text-sm text-zinc-300 hover:text-white">Filter</button>
              </form>
            </div>

            {!shown.length && <p className="card p-5 text-sm text-zinc-400">No products {cat || q ? "match this filter" : "yet. Add your first one below"}.</p>}
            <ul className="space-y-3">
              {shown.map((p) => (
                <li key={p.id} className={`card ${p.active ? "" : "opacity-70"}`}>
                  <details>
                    <summary className="flex cursor-pointer list-none items-center gap-4 p-4 [&::-webkit-details-marker]:hidden">
                      <span className="relative h-16 w-16 shrink-0 overflow-hidden rounded-lg bg-[#fff]">
                        {p.images[0] && <Image src={p.images[0]} alt="" fill sizes="64px" className="object-contain" />}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="font-semibold text-white">
                          {p.brand && <span className="text-zinc-400">{p.brand} </span>}
                          {p.name}
                        </span>
                        {!p.active && <span className="ml-2 rounded-full bg-white/10 px-2 py-0.5 text-[11px] text-zinc-400">Hidden</span>}
                        {!p.in_stock && <span className="ml-2 rounded-full bg-amber-400/15 px-2 py-0.5 text-[11px] text-amber-300">Sold out</span>}
                        {p.featured && <span className="ml-2 rounded-full bg-brand/20 px-2 py-0.5 text-[11px] text-brand-300">Featured</span>}
                        <span className="block truncate text-sm text-zinc-400">{catName(p.category_id)}</span>
                      </span>
                      <span className="text-right">
                        {p.sale_price_cents != null ? (
                          <>
                            <span className="block font-bold text-brand-300">{shopPrice(p.sale_price_cents)}</span>
                            <span className="block text-xs text-zinc-500 line-through">{shopPrice(p.price_cents)}</span>
                          </>
                        ) : (
                          <span className="font-bold text-white">{shopPrice(p.price_cents)}</span>
                        )}
                      </span>
                    </summary>
                    <div className="space-y-4 border-t border-line p-5">
                      <ActionForm action={saveShopProduct}>
                        <input type="hidden" name="id" value={p.id} />
                        <ProductFields product={p} flat={flat} all={all} />
                        <div className="mt-4 flex flex-wrap items-center gap-4">
                          <SubmitButton>Save product</SubmitButton>
                          <Link href={`/pro-shop/${p.slug}`} target="_blank" className="text-sm text-brand-300 hover:text-white">
                            View on website ↗
                          </Link>
                        </div>
                      </ActionForm>
                      <ActionForm action={deleteShopProduct} confirm={`Delete ${p.name}? To keep it for later, untick "Show on website" instead.`}>
                        <input type="hidden" name="id" value={p.id} />
                        <SubmitButton variant="danger" pendingText="Deleting…">
                          Delete product
                        </SubmitButton>
                      </ActionForm>
                    </div>
                  </details>
                </li>
              ))}
            </ul>

            <div className="card p-5">
              <h3 className="text-xl font-bold">Add a product</h3>
              <p className="mt-1 text-sm text-zinc-400">Upload photos, fill in the details and click Add product.</p>
              <ActionForm action={saveShopProduct} resetOnSuccess className="mt-4">
                <ProductFields flat={flat} all={all} defaultCategory={cat && cat !== "none" ? cat : undefined} />
                <div className="mt-4">
                  <SubmitButton>Add product</SubmitButton>
                </div>
              </ActionForm>
            </div>
          </section>

          {/* Categories */}
          <section className="space-y-4">
            <div>
              <h2 className="text-2xl font-bold">Categories</h2>
              <p className="mt-1 text-sm text-zinc-400">
                Main categories show as the shop menu and picture tiles. Each can have sub-categories, and those can have their own, up to {MAX_CATEGORY_DEPTH} levels (e.g. Racquets → Yonex → Astrox).
              </p>
            </div>
            <ul className="space-y-2">
              {flat.map((c) => (
                <li key={c.id} className={`card ${c.depth === 2 ? "ml-6 sm:ml-10" : c.depth >= 3 ? "ml-12 sm:ml-20" : ""} ${c.active ? "" : "opacity-70"}`}>
                  <details>
                    <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 [&::-webkit-details-marker]:hidden">
                      <span className="text-white">
                        {c.depth > 1 ? "↳ " : ""}
                        <span className={c.depth > 1 ? "" : "font-semibold"}>{c.name}</span>
                        {!c.active && <span className="ml-2 rounded-full bg-white/10 px-2 py-0.5 text-[11px] text-zinc-400">Hidden</span>}
                      </span>
                      <span className="text-sm text-zinc-500">
                        {count(c.id)} product{count(c.id) === 1 ? "" : "s"} · Edit
                      </span>
                    </summary>
                    <div className="space-y-3 border-t border-line p-4">
                      <ActionForm action={saveShopCategory}>
                        <input type="hidden" name="id" value={c.id} />
                        <CategoryFields category={c} flat={flat} all={all} />
                        <div className="mt-3">
                          <SubmitButton variant="ghost">Save category</SubmitButton>
                        </div>
                      </ActionForm>
                      <ActionForm action={deleteShopCategory} confirm={`Delete ${c.name}${c.children.length ? " and its sub-categories" : ""}?`}>
                        <input type="hidden" name="id" value={c.id} />
                        <SubmitButton variant="danger" pendingText="Deleting…">
                          Delete category
                        </SubmitButton>
                      </ActionForm>
                    </div>
                  </details>
                </li>
              ))}
            </ul>
            <div className="card p-5">
              <h3 className="text-lg font-bold">Add a category or sub-category</h3>
              <ActionForm action={saveShopCategory} resetOnSuccess className="mt-3">
                <CategoryFields flat={flat} all={all} />
                <div className="mt-3">
                  <SubmitButton>Add category</SubmitButton>
                </div>
              </ActionForm>
            </div>
          </section>
        </>
      )}
    </div>
  );
}
