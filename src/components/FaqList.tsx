import { ChevronDown } from "lucide-react";
import { SectionHeading } from "@/components/ui";

/** Collapsible questions and answers (pair with faqJsonLd for Google's FAQ results). */
export function FaqList({ title, faqs, id = "faq" }: { title: string; faqs: readonly { q: string; a: string }[]; id?: string }) {
  return (
    <section id={id} className="section scroll-mt-16">
      <div className="container-x max-w-3xl">
        <SectionHeading eyebrow="FAQ" title={title} align="center" />
        <div className="divide-y divide-line rounded-2xl border border-line bg-ink-2">
          {faqs.map((f) => (
            <details key={f.q} className="group">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 rounded-2xl px-5 py-4 font-semibold text-white hover:text-brand-300 [&::-webkit-details-marker]:hidden">
                <h3 className="font-sans text-base font-semibold normal-case tracking-normal text-inherit">{f.q}</h3>
                <ChevronDown className="h-5 w-5 shrink-0 text-zinc-400 transition-transform group-open:rotate-180" aria-hidden="true" />
              </summary>
              <p className="px-5 pb-5 text-zinc-400">{f.a}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}
