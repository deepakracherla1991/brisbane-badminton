"use client";

import type { InputHTMLAttributes } from "react";
import { CalendarDays } from "lucide-react";

/**
 * A date field with a visible calendar button. Clicking anywhere in the field
 * opens the browser's calendar picker.
 */
export function DateInput({ className = "", onClick, ...props }: Omit<InputHTMLAttributes<HTMLInputElement>, "type">) {
  return (
    <span className="relative block">
      <input
        {...props}
        type="date"
        onClick={(e) => {
          try {
            e.currentTarget.showPicker?.();
          } catch {
            // Some browsers only allow showPicker from certain gestures; the native control still works.
          }
          onClick?.(e);
        }}
        className={`date-input cursor-pointer pr-11 ${className}`}
      />
      <CalendarDays className="pointer-events-none absolute bottom-3 right-3.5 h-5 w-5 text-zinc-400" aria-hidden="true" />
    </span>
  );
}
