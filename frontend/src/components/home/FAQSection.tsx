    import Container from "@/components/ui/Container";
import FAQItem from "@/components/ui/FAQItem";

import { faqs } from "@/data/faqs";

export default function FAQSection() {
  const midpoint = Math.ceil(faqs.length / 2);

  const leftColumn = faqs.slice(0, midpoint);
  const rightColumn = faqs.slice(midpoint);

  return (
    <section
      aria-labelledby="faq-heading"
      className="bg-surface py-6 lg:py-8"
    >
      <Container>

        {/* Section heading */}
        <div className="mb-5 text-center">
          <h2
            id="faq-heading"
            className="text-xl font-bold text-primary sm:text-2xl"
          >
            Frequently Asked Questions
          </h2>

          <p className="mt-2 text-sm text-muted">
            Everything you need to know before your next
            adventure.
          </p>
        </div>

        {/* FAQ columns */}
        <div className="grid items-start gap-3 lg:grid-cols-2">

          {/* Left column */}
          <div className="flex flex-col gap-3">
            {leftColumn.map((faq) => (
              <FAQItem key={faq.id} faq={faq} />
            ))}
          </div>

          {/* Right column */}
          <div className="flex flex-col gap-3">
            {rightColumn.map((faq) => (
              <FAQItem key={faq.id} faq={faq} />
            ))}
          </div>

        </div>

      </Container>
    </section>
  );
}