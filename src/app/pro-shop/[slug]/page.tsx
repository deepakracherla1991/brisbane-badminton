import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { Check, MessageCircle, Phone } from "lucide-react";
import { ButtonLink } from "@/components/ui";
import { getShop, shopPrice } from "@/lib/shop";
import { ProductCard } from "@/components/shop/ProductCard";
import { ProductGallery } from "@/components/shop/ProductGallery";
import { site } from "@/content/site";

async function load(slug: string) {
  const shop = await getShop();
  const product = shop.products.find((p) => p.slug === slug);
  return { shop, product };
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { product } = await load((await params).slug);
  if (!product) return { title: "Pro shop" };
  return {
    title: `${product.brand ? `${product.brand} ` : ""}${product.name} | Pro shop`,
    description: product.description?.slice(0, 155) ?? `${product.name} at Brisbane Badminton's pro shop.`,
    openGraph: product.images[0] ? { images: [product.images[0]] } : undefined,
  };
}

export default async function ProductPage({ params }: { params: Promise<{ slug: string }> }) {
  const { shop, product: p } = await load((await params).slug);
  if (!p) notFound();
  const category = shop.categories.find((c) => c.id === p.category_id);
  const parent = category?.parent_id ? shop.categories.find((c) => c.id === category.parent_id) : null;
  const related = shop.products.filter((x) => x.id !== p.id && x.category_id && (x.category_id === p.category_id)).slice(0, 4);
  const title = `${p.brand ? `${p.brand} ` : ""}${p.name}`;
  const wa = `https://wa.me/${site.contact.whatsapp.replace("+", "")}?text=${encodeURIComponent(`Hi, is the ${title} (${shopPrice(p.sale_price_cents ?? p.price_cents)}) available?`)}`;
  const phone = site.contact.phones[0];

  return (
    <>
      <section className="section pt-8 sm:pt-10">
        <div className="container-x">
          <nav aria-label="Breadcrumb" className="text-sm text-zinc-500">
            <Link href="/pro-shop" className="hover:text-white">
              Pro shop
            </Link>
            {parent && (
              <>
                {" / "}
                <Link href={`/pro-shop?cat=${parent.slug}#shop`} className="hover:text-white">
                  {parent.name}
                </Link>
              </>
            )}
            {category && (
              <>
                {" / "}
                <Link href={`/pro-shop?cat=${category.slug}#shop`} className="hover:text-white">
                  {category.name}
                </Link>
              </>
            )}
          </nav>

          <div className="mt-6 grid gap-10 lg:grid-cols-2 lg:gap-14">
            <ProductGallery images={p.images} alt={title} />

            <div>
              {p.brand && <p className="font-display text-sm font-semibold uppercase tracking-[0.2em] text-zinc-500">{p.brand}</p>}
              <h1 className="mt-2 text-3xl font-bold sm:text-4xl">{p.name}</h1>
              <p className="mt-5 flex flex-wrap items-baseline gap-3">
                {p.sale_price_cents != null ? (
                  <>
                    <span className="text-4xl font-bold text-brand-300">{shopPrice(p.sale_price_cents)}</span>
                    <span className="text-lg text-zinc-500 line-through">{shopPrice(p.price_cents)}</span>
                    <span className="rounded-full bg-brand px-2.5 py-1 font-display text-xs font-semibold uppercase tracking-wider text-white">
                      Save {shopPrice(p.price_cents - p.sale_price_cents)}
                    </span>
                  </>
                ) : (
                  <span className="text-4xl font-bold text-white">{shopPrice(p.price_cents)}</span>
                )}
              </p>
              <p className={`mt-3 inline-flex items-center gap-1.5 text-sm font-medium ${p.in_stock ? "text-emerald-300" : "text-amber-300"}`}>
                {p.in_stock ? <Check className="h-4 w-4" aria-hidden="true" /> : null}
                {p.in_stock ? "In stock at the front desk" : "Sold out: ask us about ordering one in"}
              </p>

              <div className="mt-7 flex flex-wrap gap-3">
                <a href={wa} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 rounded-full bg-brand px-6 py-3 font-display text-sm font-semibold uppercase tracking-wider text-white hover:bg-brand-600">
                  <MessageCircle className="h-4 w-4" aria-hidden="true" /> {p.in_stock ? "Reserve on WhatsApp" : "Ask on WhatsApp"}
                </a>
                <a href={`tel:${phone.number}`} className="inline-flex items-center gap-2 rounded-full border border-line px-6 py-3 font-display text-sm font-semibold uppercase tracking-wider text-white hover:border-white/40">
                  <Phone className="h-4 w-4" aria-hidden="true" /> {phone.display}
                </a>
              </div>
              <p className="mt-3 text-sm text-zinc-500">Pay and collect at the front desk in Crestmead. Prices in AUD.</p>

              {p.description && (
                <div className="mt-8 border-t border-line pt-6">
                  <h2 className="font-display text-lg font-bold uppercase tracking-wide">Details</h2>
                  <p className="mt-3 leading-relaxed whitespace-pre-line text-zinc-300">{p.description}</p>
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {related.length > 0 && (
        <section className="section border-t border-line pt-12">
          <div className="container-x">
            <h2 className="text-2xl font-bold">More in {category?.name}</h2>
            <ul className="mt-6 grid grid-cols-2 gap-4 sm:gap-5 lg:grid-cols-4">
              {related.map((r) => (
                <ProductCard key={r.id} p={r} />
              ))}
            </ul>
            <div className="mt-8">
              <ButtonLink href="/pro-shop" variant="ghost">
                Back to the shop
              </ButtonLink>
            </div>
          </div>
        </section>
      )}
    </>
  );
}
