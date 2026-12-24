"use client";

import Image from "next/image";
import { useState } from "react";

/** Main product photo with clickable thumbnails. */
export function ProductGallery({ images, alt }: { images: string[]; alt: string }) {
  const [i, setI] = useState(0);
  const main = images[i] ?? images[0];
  return (
    <div>
      <div className="relative aspect-square overflow-hidden rounded-3xl border border-line bg-[#fff]">
        {main ? <Image src={main} alt={alt} fill priority sizes="(min-width: 1024px) 45vw, 100vw" className="object-contain p-6" /> : <span className="absolute inset-0 grid place-items-center text-zinc-500">No photo yet</span>}
      </div>
      {images.length > 1 && (
        <div className="mt-3 grid grid-cols-4 gap-3">
          {images.map((src, n) => (
            <button
              key={src}
              type="button"
              onClick={() => setI(n)}
              aria-label={`Show photo ${n + 1}`}
              aria-current={n === i}
              className={`relative aspect-square overflow-hidden rounded-xl border-2 bg-[#fff] ${n === i ? "border-brand" : "border-line hover:border-zinc-400"}`}
            >
              <Image src={src} alt="" fill sizes="120px" className="object-contain p-2" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
