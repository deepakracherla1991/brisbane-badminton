import Image from "next/image";
import Link from "next/link";
import type { Metadata } from "next";
import { pageMetadata } from "@/lib/seo";
import { Search } from "lucide-react";
import { getSiteImages } from "@/lib/site-images";
import { ButtonLink, CheckList, CtaBand, Media, PageHero, SectionHeading, TodoNote } from "@/components/ui";
import { site } from "@/content/site";
import { categoryPath, categoryTree, descendantIds, getShop, type CategoryNode, type ShopProduct } from "@/lib/shop";
import { ProductCard } from "@/components/shop/ProductCard";

export const metadata: Metadata = pageMetadata({
  title: "Badminton Pro Shop & Racquet Restringing Brisbane",
  description: "Badminton racquets, shoes, bags, strings and shuttles, plus same-day and express racquet restringing, at Brisbane Badminton's pro shop in Crestmead.",
  path: "/pro-shop",
});

// Shown until products are added in Admin → Pro shop.
const fallbackCategories = [
  { name: "Racquets", body: "Options for beginners through to advanced players." },
  { name: "Strings", body: "A wide range of strings, ready for restringing in-house." },
  { name: "Shuttlecocks", body: "Feather and nylon shuttles for training and match play." },
  { name: "Grips & accessories", body: "Overgrips, towel grips, bags and more." },
];

const SORTS = { featured: "Featured", "price-asc": "Price: low to high", "price-desc": "Price: high to low", name: "Name A–Z" } as const;
type Sort = keyof typeof SORTS;
const price = (p: ShopProduct) => p.sale_price_cents ?? p.price_cents;

type Params = { cat?: string; sort?: string; sale?: string; brand?: string; q?: string };

export default async function ProShopPage({ searchParams }: { searchParams: Promise<Params> }) {
  const { cat = "", sort: sortParam = "", sale, brand = "", q = "" } = await searchParams;
  const [img, shop] = await Promise.all([getSiteImages(), getShop()]);
  const tree = categoryTree(shop.categories);
  const hasProducts = shop.ok && shop.products.length > 0;

  const current = shop.categories.find((c) => c.slug === cat);
  const path = categoryPath(shop.categories, current?.id);
  const onPath = (id: string) => path.some((c) => c.id === id);
  const ids = current ? descendantIds(shop.categories, current.id) : null;
  const inCategory = (p: ShopProduct, catIds: string[] | null) => !catIds || (!!p.category_id && catIds.includes(p.category_id));
  const needle = q.trim().toLowerCase();
  const sort: Sort = sortParam in SORTS ? (sortParam as Sort) : "featured";

  // Brands in the current category (before the brand filter), for the "Shop by brand" chips.
  const inScope = shop.products.filter((p) => inCategory(p, ids)).filter((p) => !sale || p.sale_price_cents != null);
  const brands = [...new Set(inScope.map((p) => p.brand?.trim()).filter((b): b is string => !!b))].sort((a, b) => a.localeCompare(b));
  const list = inScope
    .filter((p) => !brand || p.brand?.trim().toLowerCase() === brand.toLowerCase())
    .filter((p) => !needle || [p.name, p.brand ?? "", p.description ?? ""].some((v) => v.toLowerCase().includes(needle)))
    .sort((a, b) =>
      sort === "price-asc"
        ? price(a) - price(b)
        : sort === "price-desc"
          ? price(b) - price(a)
          : sort === "name"
            ? a.name.localeCompare(b.name)
            : Number(b.featured) - Number(a.featured) || Number(b.in_stock) - Number(a.in_stock) || a.sort_order - b.sort_order,
    );
  const browsing = !cat && !sale && !brand && !needle;
  const featured = browsing ? shop.products.filter((p) => p.featured).slice(0, 4) : [];
  const href = (change: Params) => {
    const merged: Params = { cat, sort: sort === "featured" ? undefined : sort, sale, brand, q, ...change };
    const s = new URLSearchParams(Object.entries(merged).filter((e): e is [string, string] => !!e[1]));
    return `/pro-shop${s.size ? `?${s}` : ""}#shop`;
  };
  const anySale = shop.products.some((p) => p.sale_price_cents != null);

  // Category tiles: the category picture, or the first product photo inside it.
  const tilePhoto = (c: CategoryNode) => {
    if (c.image_url) return c.image_url;
    const within = descendantIds(shop.categories, c.id);
    return shop.products.find((p) => p.category_id && within.includes(p.category_id) && p.images[0])?.images[0] ?? null;
  };
  const tiles = tree.filter((c) => shop.products.some((p) => inCategory(p, descendantIds(shop.categories, c.id))));

  // Chips under the heading: the current category's sub-categories, or its siblings when it has none.
  const node = (function find(nodes: CategoryNode[]): CategoryNode | undefined {
    for (const n of nodes) if (n.id === current?.id) return n;
    for (const n of nodes) {
      const f = find(n.children);
      if (f) return f;
    }
  })(tree);
  const parentNode = path.length > 1 ? (function find(nodes: CategoryNode[]): CategoryNode | undefined {
    for (const n of nodes) {
      if (n.id === path[path.length - 2].id) return n;
      const f = find(n.children);
      if (f) return f;
    }
  })(tree) : undefined;
  const chips = node?.children.length ? node.children : (parentNode?.children ?? []);

  const MenuItems = ({ nodes, depth }: { nodes: CategoryNode[]; depth: number }) => (
    <>
      {nodes.map((c) => (
        <li key={c.id}>
          <Link
            href={href({ cat: c.slug, brand: undefined })}
            className={`block whitespace-nowrap rounded-lg py-2 pr-3 text-sm ${depth === 1 ? "px-3" : depth === 2 ? "pl-6" : "pl-9"} ${
              cat === c.slug ? "bg-brand text-white" : onPath(c.id) ? "font-semibold text-white" : depth === 1 ? "text-zinc-300 hover:bg-white/5 hover:text-white" : "text-zinc-400 hover:text-white"
            }`}
          >
            {c.name}
          </Link>
          {c.children.length > 0 && onPath(c.id) && (
            <ul className="hidden lg:block">
              <MenuItems nodes={c.children} depth={depth + 1} />
            </ul>
          )}
        </li>
      ))}
    </>
  );

  return (
    <>
      <PageHero
        eyebrow="Pro shop"
        heading="Badminton pro shop & restringing in Brisbane"
        title="Gear up"
        intro="Racquets, shoes, bags, strings, shuttles and accessories at the front desk, plus best-value racquet restringing with same-day and express options."
        image={img("pro-shop.hero")}
      >
        <ButtonLink href={hasProducts ? "#shop" : "/contact"}>{hasProducts ? "Shop the range" : "Ask about stock"}</ButtonLink>
        <ButtonLink href="#restringing" variant="ghost">
          Restringing
        </ButtonLink>
      </PageHero>

      {!hasProducts ? (
        <section className="section">
          <div className="container-x">
            <SectionHeading eyebrow="In store" title="What we stock" />
            <Media image={img("pro-shop.banner")} alt="Pro shop wall with racquets, shoes and apparel" className="mb-8 aspect-[21/9] rounded-3xl" />
            <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {fallbackCategories.map((c) => (
                <li key={c.name} className="card p-6">
                  <h3 className="text-xl font-bold">{c.name}</h3>
                  <p className="mt-2 text-sm text-zinc-400">{c.body}</p>
                </li>
              ))}
            </ul>
          </div>
        </section>
      ) : (
        <>
          {/* Search and category tiles */}
          <section className="section pb-0">
            <div className="container-x">
              <form action="/pro-shop#shop" className="mx-auto flex max-w-xl items-center gap-2 rounded-full border border-line bg-ink-2 py-1.5 pr-1.5 pl-5 shadow-sm">
                <Search className="h-4 w-4 shrink-0 text-zinc-500" aria-hidden="true" />
                <label htmlFor="shop-q" className="sr-only">
                  Search the shop
                </label>
                <input id="shop-q" name="q" defaultValue={q} placeholder="What are you looking for?" className="min-w-0 flex-1 bg-transparent py-1.5 text-white outline-none placeholder:text-zinc-500" />
                <button className="rounded-full bg-brand px-5 py-2 font-display text-sm font-semibold uppercase tracking-wider text-white hover:bg-brand-600">Search</button>
              </form>
              {tiles.length > 1 && (
                <ul className="mt-8 flex gap-3 overflow-x-auto pb-2 sm:flex-wrap sm:justify-center sm:gap-4 sm:overflow-visible">
                  {tiles.map((c) => {
                    const photo = tilePhoto(c);
                    return (
                      <li key={c.id} className="w-28 shrink-0 sm:w-32">
                        <Link href={href({ cat: c.slug, brand: undefined, q: undefined, sale: undefined })} className="group block text-center">
                          <span className={`relative mx-auto block aspect-square overflow-hidden rounded-2xl border bg-[#fff] ${cat === c.slug ? "border-brand" : "border-line group-hover:border-zinc-400"}`}>
                            {photo ? (
                              <Image src={photo} alt="" fill sizes="140px" className="object-contain p-3 transition-transform group-hover:scale-105" />
                            ) : (
                              <span className="absolute inset-0 grid place-items-center font-display text-2xl font-bold text-zinc-400">{c.name.charAt(0)}</span>
                            )}
                          </span>
                          <span className={`mt-2 block text-sm ${cat === c.slug ? "font-semibold text-brand-300" : "text-zinc-300 group-hover:text-white"}`}>{c.name}</span>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </section>

          {featured.length > 0 && (
            <section className="section pb-0">
              <div className="container-x">
                <SectionHeading eyebrow="Featured" title="Our picks" />
                <ul className="grid grid-cols-2 gap-4 sm:gap-5 lg:grid-cols-4">
                  {featured.map((p) => (
                    <ProductCard key={p.id} p={p} />
                  ))}
                </ul>
              </div>
            </section>
          )}

          <section id="shop" className="section scroll-mt-20">
            <div className="container-x grid gap-8 lg:grid-cols-[15rem_1fr]">
              {/* Category menu */}
              <nav aria-label="Shop categories" className="lg:sticky lg:top-24 lg:self-start">
                <p className="font-display text-sm font-semibold uppercase tracking-widest text-zinc-500">Shop by category</p>
                <ul className="mt-3 flex gap-2 overflow-x-auto pb-2 lg:flex-col lg:gap-0.5 lg:overflow-visible">
                  <li>
                    <Link href={href({ cat: undefined, brand: undefined, sale: undefined })} className={`block whitespace-nowrap rounded-lg px-3 py-2 text-sm ${!cat && !sale ? "bg-brand text-white" : "text-zinc-300 hover:bg-white/5 hover:text-white"}`}>
                      All products
                    </Link>
                  </li>
                  <MenuItems nodes={tree} depth={1} />
                  {anySale && (
                    <li>
                      <Link href={href({ sale: sale ? undefined : "1" })} className={`block whitespace-nowrap rounded-lg px-3 py-2 text-sm font-semibold ${sale ? "bg-brand text-white" : "text-brand-300 hover:bg-white/5"}`}>
                        On sale
                      </Link>
                    </li>
                  )}
                </ul>
              </nav>

              <div>
                {path.length > 1 && (
                  <nav aria-label="Breadcrumb" className="mb-2 text-sm text-zinc-500">
                    {path.slice(0, -1).map((c) => (
                      <span key={c.id}>
                        <Link href={href({ cat: c.slug, brand: undefined })} className="hover:text-white">
                          {c.name}
                        </Link>
                        {" / "}
                      </span>
                    ))}
                  </nav>
                )}
                <div className="flex flex-wrap items-end justify-between gap-3">
                  <div>
                    <h2 className="text-3xl font-bold">{needle ? `Results for “${q.trim()}”` : sale && !current ? "On sale" : (current?.name ?? "All products")}</h2>
                    {current?.description && <p className="mt-1 text-zinc-400">{current.description}</p>}
                    <p className="mt-1 text-sm text-zinc-500">
                      {list.length} product{list.length === 1 ? "" : "s"}
                      {(needle || brand || sale) && (
                        <>
                          {" · "}
                          <Link href={href({ q: undefined, brand: undefined, sale: undefined })} className="text-brand-300 hover:text-white">
                            Clear filters
                          </Link>
                        </>
                      )}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-1.5 text-sm">
                    {(Object.keys(SORTS) as Sort[]).map((k) => (
                      <Link key={k} href={href({ sort: k === "featured" ? undefined : k })} className={`rounded-full border px-3 py-1 ${sort === k ? "border-brand bg-brand/10 text-white" : "border-line text-zinc-400 hover:text-white"}`}>
                        {SORTS[k]}
                      </Link>
                    ))}
                  </div>
                </div>

                {chips.length > 0 && (
                  <div className="mt-4 flex flex-wrap gap-2">
                    {chips.map((s) => (
                      <Link key={s.id} href={href({ cat: s.slug, brand: undefined })} className={`rounded-full border px-3 py-1 text-sm ${cat === s.slug ? "border-brand bg-brand/10 text-white" : "border-line text-zinc-400 hover:text-white"}`}>
                        {s.name}
                      </Link>
                    ))}
                  </div>
                )}

                {brands.length > 1 && (
                  <div className="mt-4 flex flex-wrap items-center gap-2 text-sm">
                    <span className="font-display text-xs font-semibold uppercase tracking-widest text-zinc-500">Brand</span>
                    {brands.map((b) => {
                      const on = brand.toLowerCase() === b.toLowerCase();
                      return (
                        <Link key={b} href={href({ brand: on ? undefined : b })} className={`rounded-full border px-3 py-1 ${on ? "border-brand bg-brand text-white" : "border-line text-zinc-300 hover:text-white"}`}>
                          {b}
                        </Link>
                      );
                    })}
                  </div>
                )}

                {list.length ? (
                  <ul className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-3 sm:gap-5">
                    {list.map((p) => (
                      <ProductCard key={p.id} p={p} />
                    ))}
                  </ul>
                ) : (
                  <p className="card mt-6 p-6 text-zinc-400">
                    Nothing here yet. Ask our team: we can usually order it in.{" "}
                    <Link href="/contact" className="text-brand-300 hover:text-white">
                      Contact us
                    </Link>
                  </p>
                )}
                <p className="mt-8 text-sm text-zinc-500">Prices in AUD. Buy at the front desk or contact us to check stock and reserve an item.</p>
              </div>
            </div>
          </section>
        </>
      )}

      <section id="restringing" className="section scroll-mt-20 border-t border-line bg-ink-2">
        <div className="container-x grid gap-12 lg:grid-cols-2 lg:items-center">
          <Media image={img("services.restringing")} alt="Freshly strung racquets ready for collection" label="Strings" className="aspect-[4/3] rounded-3xl" />
          <div>
            <SectionHeading
              eyebrow="Restringing"
              title="Back on court, fast"
              intro="Drop your racquet at the front desk. We'll restring it with the tension and string you choose."
            />
            <CheckList items={site.services.restringing} />
            <TodoNote>Add restringing prices and turnaround times.</TodoNote>
          </div>
        </div>
      </section>

      <CtaBand
        title="Need a restring?"
        body="Same-day and express restringing with a wide range of strings. Our team can help you choose the right racquet, shoes and string."
        primary={{ href: "/contact", label: "Book a restring" }}
      />
    </>
  );
}
