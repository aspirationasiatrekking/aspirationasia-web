import type { PackageDetails } from "@/types/package-details";

import DepartureCalendar from "./DepartureCalendar";

export default function PackageCommercialDetails({ details, showPricing = true, showDepartures = true }: {
  details: PackageDetails | null;
  showPricing?: boolean;
  showDepartures?: boolean;
}) {
  if (!details) return null;
  const money = (minor: number) => new Intl.NumberFormat("en", {
    style: "currency", currency: details.currency, currencyDisplay: "code",
    minimumFractionDigits: 0, maximumFractionDigits: 2,
  }).format(minor / 100);
  return (
    <div className="space-y-5">
      {showPricing && details.prices.length > 0 && <section aria-label="Group pricing" className="mt-10">
        <h2 className="mb-2 text-xl font-semibold text-slate-900">Group pricing</h2>
        <p className="mb-4 text-sm text-slate-600">Price per person, based on group size.</p>
        <div className="overflow-x-auto rounded-xl border border-slate-200">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-slate-600"><tr><th className="p-4">Group size</th><th className="p-4">Per person</th></tr></thead>
            <tbody>{details.prices.map(tier => <tr key={tier.min_people} className="border-t border-slate-200">
              <td className="p-4">{tier.min_people === tier.max_people ? tier.min_people : `${tier.min_people}–${tier.max_people}`} {tier.max_people === 1 ? "traveller" : "travellers"}</td>
              <td className="p-4 font-semibold text-slate-900">{tier.sale_minor !== null ? <><span className="mr-2 text-xs font-normal text-slate-500 line-through">{money(tier.price_minor)}</span>{money(tier.sale_minor)}</> : money(tier.price_minor)}</td>
            </tr>)}</tbody>
          </table>
        </div>
      </section>}
      {showDepartures && <div className="mt-10"><DepartureCalendar departures={details.departures}/></div>}
      {details.booking_notes && <section id="booking-information" className="rounded-2xl border border-blue-100 bg-blue-50/60 p-4 sm:p-6"><h2 className="mb-3 text-xl font-semibold text-blue-950">Booking information</h2><p className="rounded-xl border border-blue-100 bg-white p-4 whitespace-pre-wrap text-sm leading-7 text-slate-700">{details.booking_notes}</p></section>}
      {details.faqs.length > 0 && <section id="faqs" className="rounded-2xl border border-blue-100 bg-blue-50/60 p-4 sm:p-6"><h2 className="mb-4 text-xl font-semibold text-blue-950">Frequently asked questions</h2>
        <div className="divide-y divide-blue-100 rounded-xl border border-blue-100 bg-white">
          {details.faqs.map((faq, index) => <details key={index} className="p-4"><summary className="cursor-pointer font-medium text-slate-900">{faq.question}</summary><p className="mt-3 whitespace-pre-wrap text-sm leading-7 text-slate-600">{faq.answer}</p></details>)}
        </div>
      </section>}
    </div>
  );
}
