import Link from "next/link";
import type { Metadata } from "next";
import { getSiteImages } from "@/lib/site-images";
import { ButtonLink, CtaBand, Media, PageHero, SectionHeading } from "@/components/ui";
import { categoryTree, getShop, type ShopProduct } from "@/lib/shop";
import { ProductCard } from "@/components/shop/ProductCard";

export const metadata: Metadata = {
  title: "Pro shop",
  description: "Badminton racquets, shoes, bags, strings, shuttles and accessories at Brisbane Badminton's pro shop in Crestmead.",
};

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

export default async function ProShopPage({ searchParams }: { searchParams: Promise<{ cat?: string; sort?: string; sale?: string }> }) {
  const { cat = "", sort: sortParam = "", sale } = await searchParams;
  const [img, shop] = await Promise.all([getSiteImages(), getShop()]);
  const tree = categoryTree(shop.categories);
  const hasProducts = shop.ok && shop.products.length > 0;

  const current = shop.categories.find((c) => c.slug === cat);
  const parent = current?.parent_id ? shop.categories.find((c) => c.id === current.parent_id) : current;
  const ids = current ? [current.id, ...shop.categories.filter((c) => c.parent_id === current.id).map((c) => c.id)] : null;
  const sort: Sort = sortParam in SORTS ? (sortParam as Sort) : "featured";
  const list = shop.products
    .filter((p) => !ids || (p.category_id && ids.includes(p.category_id)))
    .filter((p) => !sale || p.sale_price_cents != null)
    .sort((a, b) =>
      sort === "price-asc"
        ? price(a) - price(b)
        : sort === "price-desc"
          ? price(b) - price(a)
          : sort === "name"
            ? a.name.localeCompare(b.name)
            : Number(b.featured) - Number(a.featured) || Number(b.in_stock) - Number(a.in_stock) || a.sort_order - b.sort_order,
    );
  const featured = !cat && !sale ? shop.products.filter((p) => p.featured).slice(0, 4) : [];
  const href = (q: Record<string, string | undefined>) => {
    const s = new URLSearchParams(Object.entries({ cat, sort: sort === "featured" ? undefined : sort, sale, ...q }).filter((e): e is [string, string] => !!e[1]));
    return `/pro-shop${s.size ? `?${s}` : ""}#shop`;
  };
  const anySale = shop.products.some((p) => p.sale_price_cents != null);

  return (
    <>
      <PageHero
        eyebrow="Pro shop"
        title="Gear up"
        intro="Racquets, shoes, bags, strings, shuttles and accessories, available at the front desk. Ask our team for advice on the right gear for your game."
        image={img("pro-shop.hero")}
      >
        <ButtonLink href={hasProducts ? "#shop" : "/contact"}>{hasProducts ? "Shop the range" : "Ask about stock"}</ButtonLink>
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
                    <Link href={href({ cat: undefined })} className={`block whitespace-nowrap rounded-lg px-3 py-2 text-sm ${!cat ? "bg-brand text-white" : "text-zinc-300 hover:bg-white/5 hover:text-white"}`}>
                      All products
                    </Link>
                  </li>
                  {tree.map((c) => (
                    <li key={c.id}>
                      <Link
                        href={href({ cat: c.slug })}
                        className={`block whitespace-nowrap rounded-lg px-3 py-2 text-sm ${cat === c.slug ? "bg-brand text-white" : parent?.id === c.id ? "font-semibold text-white" : "text-zinc-300 hover:bg-white/5 hover:text-white"}`}
                      >
                        {c.name}
                      </Link>
                      {c.children.length > 0 && parent?.id === c.id && (
                        <ul className="hidden lg:block">
                          {c.children.map((s) => (
                            <li key={s.id}>
                              <Link
                                href={href({ cat: s.slug })}
                                className={`block rounded-lg py-1.5 pr-3 pl-6 text-sm ${cat === s.slug ? "font-semibold text-brand-300" : "text-zinc-400 hover:text-white"}`}
                              >
                                {s.name}
                              </Link>
                            </li>
                          ))}
                        </ul>
                      )}
                    </li>
                  ))}
                  {anySale && (
                    <li>
                      <Link href={href({ sale: sale ? undefined : "1", cat: undefined })} className={`block whitespace-nowrap rounded-lg px-3 py-2 text-sm font-semibold ${sale ? "bg-brand text-white" : "text-brand-300 hover:bg-white/5"}`}>
                        On sale
                      </Link>
                    </li>
                  )}
                </ul>
              </nav>

              <div>
                <div className="flex flex-wrap items-end justify-between gap-3">
                  <div>
                    <h2 className="text-3xl font-bold">{sale ? "On sale" : (current?.name ?? "All products")}</h2>
                    {current?.description && <p className="mt-1 text-zinc-400">{current.description}</p>}
                    <p className="mt-1 text-sm text-zinc-500">
                      {list.length} product{list.length === 1 ? "" : "s"}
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
                {/* Sub-categories as chips (phones, and main categories on desktop) */}
                {parent && tree.find((t) => t.id === parent.id)!.children.length > 0 && (
                  <div className="mt-4 flex flex-wrap gap-2 lg:hidden">
                    {tree
                      .find((t) => t.id === parent.id)!
                      .children.map((s) => (
                        <Link key={s.id} href={href({ cat: s.slug })} className={`rounded-full border px-3 py-1 text-sm ${cat === s.slug ? "border-brand bg-brand/10 text-white" : "border-line text-zinc-400"}`}>
                          {s.name}
                        </Link>
                      ))}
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

      <CtaBand title="Need a restring?" body="Same-day and express restringing with a wide range of strings." primary={{ href: "/services", label: "Restringing" }} />
    </>
  );
}
