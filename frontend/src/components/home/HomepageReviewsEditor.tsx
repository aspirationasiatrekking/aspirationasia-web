"use client";

import { defaultReviews, type ReviewSummary } from "@/types/homepage";

const label = "block text-sm font-medium text-slate-700";
const input = "mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm";
const names = { google: "Google", facebook: "Facebook", tripadvisor: "Tripadvisor" };

export default function HomepageReviewsEditor({value,onChange}:{value:ReviewSummary;onChange:(value:ReviewSummary)=>void}) {
  const number = (raw:string) => raw === "" ? null : Number(raw);
  const platforms=defaultReviews().platforms.map(item=>value.platforms.find(saved=>saved.platform===item.platform)??item);
  return <div className="space-y-4 rounded-xl border border-blue-200 bg-blue-50/40 p-4">
    <h3 className="font-semibold text-primary">Traveller ratings</h3>
    <p className="text-sm text-slate-600">Displayed directly below the hero. Enter verified figures from your own review profiles; empty values are not shown publicly.</p>
    <label className="flex items-center gap-2 text-sm font-medium"><input type="checkbox" checked={value.enabled} onChange={e=>onChange({...value,enabled:e.target.checked})}/>Show ratings strip</label>
    <div className="grid gap-3 sm:grid-cols-2">
      <label className={label}>Happy travellers<input className={input} type="number" min={1} max={100000000} step={1} value={value.travellers??""} onChange={e=>onChange({...value,travellers:number(e.target.value)})}/></label>
      <label className={label}>Countries represented<input className={input} type="number" min={1} max={250} step={1} value={value.countries??""} onChange={e=>onChange({...value,countries:number(e.target.value)})}/></label>
    </div>
    {platforms.map((item,i)=>{
      const change=(next:typeof item)=>onChange({...value,platforms:platforms.map((old,j)=>i===j?next:old)});
      return <div key={item.platform} className="space-y-3 rounded-lg border border-slate-200 bg-white p-4">
        <h4 className="font-semibold">{names[item.platform]}</h4>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className={label}>Rating out of 5<input className={input} type="number" min={1} max={5} step="0.1" value={item.score??""} onChange={e=>change({...item,score:number(e.target.value)})}/></label>
          <label className={label}>Review count<input className={input} type="number" min={0} max={100000000} step={1} value={item.review_count??""} onChange={e=>change({...item,review_count:number(e.target.value)})}/></label>
        </div>
        <label className={label}>Review profile URL<input className={input} type="url" maxLength={500} placeholder="https://..." value={item.href} onChange={e=>change({...item,href:e.target.value})}/></label>
      </div>;
    })}
  </div>;
}
