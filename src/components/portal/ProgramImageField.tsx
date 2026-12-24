"use client";

import { useEffect, useId, useRef, useState } from "react";
import { ImagePlus, Loader2, X } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { PROGRAM_IMAGE_BUCKET } from "@/lib/program-images";

const TYPES = ["image/jpeg", "image/png", "image/webp", "image/avif"];

/**
 * Photo picker for a program card. Uploads straight to the public program-images bucket
 * and puts the photo's URL in a hidden "image_url" field, saved with the rest of the form.
 */
export function ProgramImageField({
  initial,
  bucket = PROGRAM_IMAGE_BUCKET,
  maxMb = 5,
  label = "Photo",
  hint = "Landscape photo, at least 1200 × 900 px, under 5 MB. Click Save to publish it.",
  removeText = "Remove photo",
  migration = "0013",
  name = "image_url",
}: {
  initial?: string | null;
  /** Public storage bucket to upload to. */
  bucket?: string;
  maxMb?: number;
  label?: string;
  hint?: string;
  removeText?: string;
  /** Migration that creates the bucket, for the "not set up" message. */
  migration?: string;
  /** Form field the photo URL is saved in. */
  name?: string;
}) {
  const MAX_BYTES = maxMb * 1024 * 1024;
  const id = useId();
  const [url, setUrl] = useState(initial ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const hidden = useRef<HTMLInputElement>(null);

  // "Add program" clears the form after saving; clear the photo too.
  useEffect(() => {
    const form = hidden.current?.form;
    if (!form) return;
    const onReset = () => {
      setUrl(initial ?? "");
      setError("");
    };
    form.addEventListener("reset", onReset);
    return () => form.removeEventListener("reset", onReset);
  }, [initial]);

  async function upload(file: File) {
    setError("");
    if (!TYPES.includes(file.type)) return setError("Choose a JPG, PNG, WebP or AVIF photo.");
    if (file.size > MAX_BYTES) return setError(`That photo is over ${maxMb} MB. Choose a smaller one.`);
    setBusy(true);
    try {
      const supabase = createClient();
      const ext = (file.name.split(".").pop() || "jpg").toLowerCase().replace(/[^a-z0-9]/g, "");
      const path = `${crypto.randomUUID()}.${ext}`;
      const { error: upErr } = await supabase.storage.from(bucket).upload(path, file, { contentType: file.type, upsert: false });
      if (upErr) throw upErr;
      setUrl(supabase.storage.from(bucket).getPublicUrl(path).data.publicUrl);
    } catch (e) {
      const msg = e instanceof Error ? e.message : "";
      setError(/bucket/i.test(msg) ? `Photo storage isn't set up yet. Run migration ${migration} in Supabase.` : `Upload failed. ${msg}`.trim());
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="sm:col-span-2">
      <span className="block text-sm text-zinc-300">{label}</span>
      <input ref={hidden} type="hidden" name={name} value={url} />
      <div className="mt-1.5 flex flex-wrap items-center gap-4">
        <div className="relative aspect-[4/3] w-40 overflow-hidden rounded-lg border border-line bg-ink">
          {url ? (
            // eslint-disable-next-line @next/next/no-img-element -- preview of a just-uploaded file
            <img src={url} alt="Program photo preview" className="h-full w-full object-cover" />
          ) : (
            <span className="grid h-full place-items-center text-xs text-zinc-500">No photo</span>
          )}
          {busy && (
            <span className="absolute inset-0 grid place-items-center bg-black/60">
              <Loader2 className="h-6 w-6 animate-spin text-white" aria-label="Uploading" />
            </span>
          )}
        </div>
        <div className="space-y-2">
          <label
            htmlFor={id}
            className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-white/25 px-4 py-2 text-sm font-semibold text-white hover:border-white hover:bg-white/5"
          >
            <ImagePlus className="h-4 w-4" /> {url ? "Change photo" : "Upload photo"}
          </label>
          <input
            id={id}
            type="file"
            accept={TYPES.join(",")}
            className="sr-only"
            disabled={busy}
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = "";
              if (f) void upload(f);
            }}
          />
          {url && (
            <button type="button" onClick={() => setUrl("")} className="flex items-center gap-1 text-xs text-zinc-400 hover:text-white">
              <X className="h-3.5 w-3.5" /> {removeText}
            </button>
          )}
          <p className="text-xs text-zinc-500">{hint}</p>
        </div>
      </div>
      {error && (
        <p role="alert" className="mt-2 text-sm text-red-300">
          {error}
        </p>
      )}
    </div>
  );
}
