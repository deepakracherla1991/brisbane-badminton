import Image from "next/image";
import Link from "next/link";
import { shopPrice, type ShopProduct } from "@/lib/shop";

export function ProductCard({ p }: { p: ShopProduct }) {
  const onSale = p.sale_price_cents != null;
  return (
    <li>
      <Link href={`/pro-shop/${p.slug}`} className="group flex h-full flex-col overflow-hidden rounded-2xl border border-line bg-ink-2 transition-shadow hover:shadow-lg hover:shadow-black/10">
        <div className="relative aspect-square bg-[#fff]">
          {p.images[0] ? (
            <Image src={p.images[0]} alt={p.name} fill sizes="(min-width: 1024px) 22vw, (min-width: 640px) 33vw, 50vw" className="object-contain p-4 transition-transform group-hover:scale-105" />
          ) : (
            <span className="absolute inset-0 grid place-items-center text-sm text-zinc-500">No photo yet</span>
          )}
          <div className="absolute top-3 left-3 flex flex-col gap-1">
            {onSale && <span className="rounded-full bg-brand px-2.5 py-1 font-display text-[11px] font-semibold uppercase tracking-wider text-white">Sale</span>}
            {!p.in_stock && <span className="rounded-full bg-[#323233] px-2.5 py-1 font-display text-[11px] font-semibold uppercase tracking-wider text-[#fff]">Sold out</span>}
          </div>
        </div>
        <div className="flex flex-1 flex-col p-4">
          {p.brand && <p className="font-display text-xs font-semibold uppercase tracking-[0.15em] text-zinc-500">{p.brand}</p>}
          <h3 className="mt-1 font-sans text-base font-semibold normal-case tracking-normal text-white group-hover:text-brand-300">{p.name}</h3>
          <p className="mt-auto pt-3">
            {onSale ? (
              <>
                <span className="text-lg font-bold text-brand-300">{shopPrice(p.sale_price_cents!)}</span>
                <span className="ml-2 text-sm text-zinc-500 line-through">{shopPrice(p.price_cents)}</span>
              </>
            ) : (
              <span className="text-lg font-bold text-white">{shopPrice(p.price_cents)}</span>
            )}
          </p>
        </div>
      </Link>
    </li>
  );
}
