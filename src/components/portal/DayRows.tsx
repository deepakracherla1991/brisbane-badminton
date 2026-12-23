"use client";

import { useState } from "react";
import { ChevronDown } from "lucide-react";

/** A table body for one day's classes, with a header row that shows or hides them. */
export function DayRows({ label, summary, colSpan, children }: { label: string; summary: string; colSpan: number; children: React.ReactNode }) {
  const [open, setOpen] = useState(true);
  return (
    <tbody className="divide-y divide-line border-t border-line">
      <tr>
        <td colSpan={colSpan} className="p-0">
          <button
            type="button"
            onClick={() => setOpen(!open)}
            aria-expanded={open}
            className="flex w-full items-center gap-2 px-5 py-2 text-left text-xs uppercase tracking-wider text-zinc-400 hover:bg-white/[0.03] hover:text-white"
          >
            <ChevronDown className={`h-4 w-4 transition-transform ${open ? "" : "-rotate-90"}`} aria-hidden="true" />
            <span className="font-semibold text-zinc-200">{label}</span>
            <span className="normal-case tracking-normal text-zinc-500">· {summary}</span>
          </button>
        </td>
      </tr>
      {open && children}
    </tbody>
  );
}
