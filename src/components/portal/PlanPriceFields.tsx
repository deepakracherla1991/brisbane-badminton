"use client";

import { useState } from "react";
import { inputClass, labelClass } from "@/components/portal/forms";

const money = (cents: number) => `$${(cents / 100).toLocaleString("en-AU", { minimumFractionDigits: cents % 100 ? 2 : 0, maximumFractionDigits: 2 })}`;
const toCents = (v: string) => {
  const n = Number.parseFloat(v);
  return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) : NaN;
};

/**
 * Plan pricing: per class (price per class × classes in the term, worked out live) or a fixed term price.
 * Posts pricing ("per_class" | "fixed"), price_per_class, lessons and price.
 */
export function PlanPriceFields({
  initial,
  weeks,
}: {
  initial?: { price_cents: number; price_per_class_cents?: number | null; lessons: number; classes_per_week: number | null };
  /** Weeks in the term, for the "classes in the term" hint. */
  weeks: number;
}) {
  const [mode, setMode] = useState<"per_class" | "fixed">(initial && initial.price_per_class_cents == null ? "fixed" : "per_class");
  const [perClass, setPerClass] = useState(initial?.price_per_class_cents != null ? (initial.price_per_class_cents / 100).toString() : "");
  const [lessons, setLessons] = useState(String(initial?.lessons ?? weeks));
  const [fixed, setFixed] = useState(initial ? (initial.price_cents / 100).toString() : "");

  const n = Number.parseInt(lessons, 10);
  const pc = toCents(perClass);
  const total = mode === "per_class" && n > 0 && !Number.isNaN(pc) ? pc * n : null;
  const perWeek = initial?.classes_per_week ?? 1;

  return (
    <div className="grid gap-3 rounded-xl border border-line p-4 sm:col-span-4 sm:grid-cols-4">
      <fieldset className="sm:col-span-4">
        <legend className="text-sm text-zinc-300">Term pricing</legend>
        <div className="mt-1.5 flex flex-wrap gap-x-5 gap-y-2 text-sm text-zinc-200">
          <label className="flex items-center gap-2">
            <input type="radio" name="pricing" value="per_class" checked={mode === "per_class"} onChange={() => setMode("per_class")} className="h-4 w-4 accent-[#d92027]" />
            Price per class × number of classes
          </label>
          <label className="flex items-center gap-2">
            <input type="radio" name="pricing" value="fixed" checked={mode === "fixed"} onChange={() => setMode("fixed")} className="h-4 w-4 accent-[#d92027]" />
            Fixed term price
          </label>
        </div>
      </fieldset>

      <label className={labelClass}>
        Classes in the term
        <input name="lessons" type="number" min={1} max={200} required value={lessons} onChange={(e) => setLessons(e.target.value)} className={inputClass} />
        <span className="mt-1 block text-xs text-zinc-500">
          Term is {weeks} weeks{perWeek > 1 ? ` (${perWeek} a week = ${weeks * perWeek})` : ""}.
        </span>
      </label>

      {mode === "per_class" ? (
        <>
          <label className={labelClass}>
            Price per class ($)
            <input name="price_per_class" type="number" min={0} step="0.01" required value={perClass} onChange={(e) => setPerClass(e.target.value)} className={inputClass} />
          </label>
          <div className="text-sm text-zinc-300 sm:col-span-2">
            Term price
            <p className="mt-1.5 rounded-lg border border-line bg-ink px-3.5 py-2.5 text-white">
              {total != null ? (
                <>
                  <span className="font-bold">{money(total)}</span>
                  <span className="text-zinc-400">
                    {" "}
                    = {n} × {money(pc)}
                  </span>
                </>
              ) : (
                <span className="text-zinc-500">Enter the classes and price per class</span>
              )}
            </p>
          </div>
          <input type="hidden" name="price" value={total != null ? (total / 100).toFixed(2) : ""} />
        </>
      ) : (
        <label className={labelClass}>
          Price per term ($)
          <input name="price" type="number" min={0} step="0.01" required value={fixed} onChange={(e) => setFixed(e.target.value)} className={inputClass} />
        </label>
      )}
    </div>
  );
}
