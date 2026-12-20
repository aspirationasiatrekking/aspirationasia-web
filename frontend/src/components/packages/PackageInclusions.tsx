import { CheckCircle2, XCircle } from "lucide-react";
import type { InclusionGroup, PackageInclusions as Inclusions } from "@/types/package-inclusions";

function Section({ groups, included }: { groups: InclusionGroup[]; included: boolean }) {
  if (!groups.length) return null;
  const Icon = included ? CheckCircle2 : XCircle;
  return (
    <section id={included ? "inclusions" : "exclusions"} className="rounded-2xl border border-blue-100 bg-blue-50/60 p-4 sm:p-6">
      <h2 className="mb-4 text-xl font-semibold tracking-tight text-blue-950 sm:text-2xl">{included ? "What's included" : "What's excluded"}</h2>
      <div className="space-y-3">
        {groups.map((group, index) => (
          <div key={index} className="overflow-hidden rounded-xl border border-blue-100 bg-white shadow-sm">
            <h3 className="border-b border-blue-100 bg-blue-50/60 px-4 py-3 break-words font-semibold text-blue-950">{group.title}</h3>
            <ul className="space-y-2.5 p-4">
              {group.items.map((item, itemIndex) => (
                <li key={itemIndex} className="flex items-start gap-3 text-sm leading-6 text-slate-700">
                  <Icon aria-hidden="true" size={18} className={"mt-1 shrink-0 " + (included ? "text-emerald-700" : "text-rose-600")}/>
                  <span className="min-w-0 whitespace-pre-line break-words">{item}</span>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </section>
  );
}

export default function PackageInclusions({ content }: { content: Inclusions | null }) {
  if (!content || (!content.inclusions.length && !content.exclusions.length)) return null;
  return (
    <div className="space-y-5">
      <Section included groups={content.inclusions}/>
      <Section included={false} groups={content.exclusions}/>
    </div>
  );
}
