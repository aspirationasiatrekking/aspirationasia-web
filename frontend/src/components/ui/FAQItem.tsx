import { Plus, Minus } from "lucide-react";

import type { FAQ } from "@/types/faq";

type FAQItemProps = {
  faq: FAQ;
};

export default function FAQItem({
  faq,
}: FAQItemProps) {
  return (
    <details className="group rounded-md border border-border bg-white transition-colors open:border-secondary/40">

      {/* Question */}
      <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-4 px-4 py-3 text-sm font-semibold text-primary transition-colors hover:text-secondary focus-visible:outline-2 focus-visible:outline-secondary [&::-webkit-details-marker]:hidden">

        <span>{faq.question}</span>

        {/* Closed icon */}
        <Plus
          size={18}
          className="shrink-0 group-open:hidden"
          aria-hidden="true"
        />

        {/* Open icon */}
        <Minus
          size={18}
          className="hidden shrink-0 group-open:block"
          aria-hidden="true"
        />

      </summary>

      {/* Answer */}
      <div className="border-t border-border px-4 py-3">
        <p className="text-sm leading-relaxed text-muted">
          {faq.answer}
        </p>
      </div>

    </details>
  );
}