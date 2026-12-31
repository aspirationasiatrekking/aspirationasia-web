import Image from "next/image";
import Link from "next/link";
import { ArrowUpRight, Star, UsersRound, MessageCircle } from "lucide-react";
import Container from "@/components/ui/Container";
import { safeHref, type ReviewSummary } from "@/types/homepage";

const names = { google: "Google", facebook: "Facebook", tripadvisor: "Tripadvisor" };
const images = { google: "/images/trust/google.png", facebook: "/images/trust/facebook.png", tripadvisor: "" };
const format = (value:number) => new Intl.NumberFormat("en-US").format(value);
export default function HomepageRatings({reviews,admin}:{reviews:ReviewSummary;admin:boolean}) {
  if (!reviews.enabled) return null;
  const platforms=reviews.platforms.filter(item=>item.score!==null||item.review_count!==null||safeHref(item.href));
  if (!platforms.length && reviews.travellers===null && reviews.countries===null) {
    return admin ? <Container className="bg-slate-50 py-4 text-center text-sm text-slate-500">Traveller ratings will appear here once verified figures or review links are entered.</Container> : null;
  }
  return <section aria-label="Traveller ratings" className="border-b border-slate-200 bg-white py-6 lg:py-8">
    <Container>
      <div className="flex flex-wrap items-center justify-center gap-x-10 gap-y-6 lg:justify-between">
        {(reviews.travellers!==null||reviews.countries!==null)&&<div className="flex items-center gap-4">
          <UsersRound className="text-secondary" size={38} strokeWidth={1.5}/>
          <div>{reviews.travellers!==null&&<p className="text-2xl font-bold tracking-tight text-primary">{format(reviews.travellers)}<span className="ml-2 text-sm font-medium">travellers</span></p>}
            {reviews.countries!==null&&<p className="text-sm text-slate-600">From {format(reviews.countries)} countries</p>}</div>
        </div>}
        {platforms.map(item=>{
          const href=safeHref(item.href);
          const body=<>
            {images[item.platform]?<Image src={images[item.platform]} width={38} height={38} alt="" className="size-9 object-contain"/>:<MessageCircle size={34} className="text-primary" strokeWidth={1.5}/>}
            <div>
              <span className="flex items-center gap-1.5 text-sm font-semibold text-primary">{names[item.platform]}{href&&<ArrowUpRight size={13}/>}</span>
              {item.score!==null&&<p className="mt-1 flex items-center gap-2"><Star size={17} className="fill-amber-400 text-amber-400"/><strong className="text-xl text-primary">{item.score.toFixed(1)}<span className="text-sm font-normal text-slate-500"> / 5</span></strong></p>}
              {item.review_count!==null&&<p className="text-sm text-slate-600">{format(item.review_count)} reviews</p>}
              {item.score===null&&item.review_count===null&&href&&<p className="text-sm text-secondary">Read reviews</p>}
            </div>
          </>;
          return href?<Link key={item.platform} href={href} className="flex items-center gap-3 hover:underline">{body}</Link>:<div key={item.platform} className="flex items-center gap-3">{body}</div>;
        })}
      </div>
    </Container>
  </section>;
}
