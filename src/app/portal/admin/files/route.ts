import { createClient } from "@/lib/supabase/server";
import { getCurrentProfile } from "@/lib/portal/auth";

/** Receipt types shown in the browser. Anything else is downloaded, never displayed as a page. */
const INLINE = new Set(["image/jpeg", "image/png", "image/webp", "image/gif", "image/heic", "image/heif", "application/pdf"]);

/**
 * Opens a private receipt (enrolment-uploads bucket) on this site's own address, for admins only.
 * GET /portal/admin/files?path=applications/<id>/<file> or bookings/<id>/<file>
 */
export async function GET(req: Request) {
  const profile = await getCurrentProfile().catch(() => null);
  if (!profile || profile.role !== "admin") return new Response("Not found", { status: 404 });

  const path = new URL(req.url).searchParams.get("path") ?? "";
  if (!/^(applications|bookings)\/[A-Za-z0-9_-]+\/[^/\\]+$/.test(path) || path.includes("..")) return new Response("Not found", { status: 404 });

  const supabase = await createClient();
  const { data, error } = await supabase.storage.from("enrolment-uploads").download(path);
  if (error || !data) return new Response("Not found", { status: 404 });

  const type = (data.type || "").toLowerCase();
  const inline = INLINE.has(type);
  const name = (path.split("/").pop() ?? "receipt").replace(/^\d+-/, "").replace(/[^\w.\- ]+/g, "_") || "receipt";
  return new Response(data, {
    headers: {
      "Content-Type": inline ? type : "application/octet-stream",
      "Content-Disposition": `${inline ? "inline" : "attachment"}; filename="${name}"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
      // Uploaded files can't run scripts on this site. PDFs keep the browser's viewer.
      "Content-Security-Policy": type === "application/pdf" ? "default-src 'none'; object-src 'self'; plugin-types application/pdf" : "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; sandbox",
      "Referrer-Policy": "no-referrer",
    },
  });
}
