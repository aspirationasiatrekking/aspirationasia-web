import Image from "next/image";
import Link from "next/link";
import { ArrowRight, ArrowUpRight, CircleCheck, Clock, Compass, HeartHandshake, MapPin, Mountain, Play, ShieldCheck, UsersRound } from "lucide-react";
import Container from "@/components/ui/Container";
import TripSearchForm from "@/components/home/TripSearchForm";
import { HomepageHeadline } from "./HomepageClock";
import HomepagePromotion from "./HomepagePromotion";
import HomepageRatings from "./HomepageRatings";
import { defaultReviews, imageSource, safeHref, type HomepageConfig, type Tile, type Section } from "@/types/homepage";
import type { PackageCardData, PublicNavigation } from "@/types/site-navigation";

function Photo({image,title,admin,className="",priority=false}:{image:string;title:string;admin:boolean;className?:string;priority?:boolean}) {
  const src=imageSource(image,admin);
  return src?<Image src={src} alt={title} fill unoptimized={src.startsWith("/api/")} preload={priority} sizes={priority?"100vw":"(min-width: 1200px) 45vw, 100vw"} className={"object-cover "+className}/>:
    <div className="flex h-full items-center justify-center bg-slate-100 text-slate-400"><Mountain size={32}/></div>;
}

function Heading({title,href}:{title:string;href?:string}) {
  return <div className="mb-5 flex flex-wrap items-end justify-between gap-3 sm:mb-7">
    <h2 className="text-2xl font-bold leading-tight tracking-tight text-primary sm:text-[32px]">{title}</h2>
    {href&&<Link href={href} className="flex items-center gap-2 border-b border-secondary pb-1 text-sm font-semibold text-secondary hover:text-primary">View all trips<ArrowRight size={16}/></Link>}
  </div>;
}

function TripCard({trip}:{trip:PackageCardData}) {
  const money=(value:number)=>new Intl.NumberFormat("en",{style:"currency",currency:trip.currency,maximumFractionDigits:2}).format(value/100);
  const discount=trip.price_minor!==null&&trip.regular_minor!==null&&trip.regular_minor>trip.price_minor?trip.regular_minor-trip.price_minor:0;
  return <Link href={"/trips/"+encodeURIComponent(trip.slug)} className="group flex h-full flex-col overflow-hidden rounded-md border border-slate-200 bg-white transition hover:border-secondary hover:shadow-lg">
    <div className="relative aspect-[4/3] overflow-hidden bg-slate-100">
      {trip.cover_id?<Image src={`/api/packages/${encodeURIComponent(trip.slug)}/gallery/${trip.cover_id}/file`} alt={trip.title} fill unoptimized sizes="(min-width: 1280px) 17vw, (min-width: 768px) 33vw, 50vw" className="object-cover transition duration-500 group-hover:scale-105"/>:<div className="flex h-full items-center justify-center text-slate-400"><Mountain size={36} strokeWidth={1.4}/></div>}
      {discount>0&&<span className="absolute left-0 top-3 bg-accent px-2.5 py-1 text-xs font-bold text-primary">Save {money(discount)}</span>}
      <span className="absolute bottom-0 left-0 flex items-center gap-1.5 bg-primary/90 px-2.5 py-1.5 text-xs font-medium text-white"><Clock size={13}/>{trip.duration_value} days</span>
    </div>
    <div className="flex flex-1 flex-col px-3.5 pb-4 pt-3.5">
      <h3 className="mb-4 flex-1 text-[15px] font-bold leading-snug text-primary group-hover:text-secondary">{trip.title}</h3>
      <div className="border-t border-slate-100 pt-3">
        {trip.price_minor===null?<span className="text-sm font-semibold text-primary">Enquire for price</span>:<>
          {discount>0&&trip.regular_minor!==null&&<span className="block text-xs text-slate-500 line-through">{money(trip.regular_minor)}</span>}
          <span className="text-xs text-slate-500">From </span><span className="text-base font-bold text-primary">{money(trip.price_minor)}</span><span className="text-xs text-slate-500"> / person</span>
        </>}
      </div>
      <span className="mt-3 flex items-center gap-1.5 text-xs font-semibold text-secondary">View itinerary<ArrowRight size={13}/></span>
    </div>
  </Link>;
}

function Grid({trips}:{trips:PackageCardData[]}) {
  return <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6 xl:gap-4">{trips.map(trip=><TripCard key={trip.id} trip={trip}/>)}</div>;
}

const trustIcons=[Compass,UsersRound,HeartHandshake,ShieldCheck,MapPin,Mountain];
function TrustBenefits({items,title,admin}:{items:Tile[];title:string;admin:boolean}) {
  return <section className="border-y border-slate-200 bg-[#f1f6f7] py-10 lg:py-14">
    <Container>
      <div className="grid gap-7 lg:grid-cols-[1fr_2.6fr] lg:items-start">
        <h2 className="max-w-sm text-3xl font-bold leading-tight tracking-tight text-primary sm:text-4xl">{title}</h2>
        <div className="grid grid-cols-1 gap-x-7 gap-y-8 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((item,i)=>{
            const Icon=trustIcons[i%trustIcons.length];
            const src=imageSource(item.image,admin), href=safeHref(item.href);
            return <div key={i} className="border-t-2 border-secondary/40 pt-4">
              {src?<Image src={src} width={48} height={48} alt="" unoptimized className="mb-3 size-11 object-contain"/>:<Icon size={31} strokeWidth={1.5} className="mb-3 text-secondary"/>}
              <h3 className="text-base font-bold text-primary">{href?<Link href={href} className="hover:underline">{item.title}</Link>:item.title}</h3>
              {item.description&&<p className="mt-1.5 whitespace-pre-line text-sm leading-6 text-slate-600">{item.description}</p>}
            </div>;
          })}
        </div>
      </div>
    </Container>
  </section>;
}

function Stories({items,admin,moments}:{items:Tile[];admin:boolean;moments:boolean}) {
  return <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
    {items.map((item,i)=>{
      const href=safeHref(item.href);
      const body=<>
        {item.image&&<div className="relative aspect-[16/10] overflow-hidden rounded-sm"><Photo image={item.image} title={item.title} admin={admin} className="transition duration-500 group-hover:scale-105"/>
          {moments&&href&&<span className="absolute inset-0 flex items-center justify-center"><span className="rounded-full bg-primary/80 p-4 text-white"><Play size={24} fill="currentColor"/></span></span>}</div>}
        <h3 className="mt-3 text-lg font-bold leading-snug text-primary group-hover:text-secondary">{item.title}</h3>
        {item.description&&<p className="mt-2 whitespace-pre-line text-sm leading-6 text-slate-600">{item.description}</p>}
      </>;
      return href?<Link key={i} href={href} className="group block border-b border-slate-200 pb-4">{body}<span className="mt-3 inline-flex items-center gap-1 text-sm font-semibold text-secondary">{moments?"View experience":"Read more"}<ArrowUpRight size={14}/></span></Link>:<article key={i} className="border-b border-slate-200 pb-4">{body}</article>;
    })}
  </div>;
}

export default function HomepageView({config,navigation,admin=false}:{config:HomepageConfig;navigation:PublicNavigation|null;admin?:boolean}) {
  const cards=(ids:string[])=>[...new Set(ids)].map(id=>navigation?.packages[id]).filter((card):card is PackageCardData=>Boolean(card));
  function render(section:Section) {
    const count=section.limit;
    if(section.key==="hero")return <>
      <section className="relative isolate overflow-hidden bg-primary text-white">
        {config.hero.image&&<Photo image={config.hero.image} title="" admin={admin} priority={!admin} className="object-center"/>}
        <div className="pointer-events-none absolute inset-0 bg-linear-to-t from-slate-950/70 via-slate-950/25 to-slate-950/15"/>
        <Container className="relative flex min-h-[420px] flex-col items-center justify-center py-14 text-center lg:min-h-[520px] lg:py-20">
          <h1 className="max-w-4xl text-4xl font-bold leading-[1.12] tracking-tight drop-shadow-md sm:text-5xl lg:text-6xl"><HomepageHeadline headline={config.hero.headline}/></h1>
          {config.hero.description&&<p className="mt-4 max-w-2xl text-base leading-relaxed text-white sm:text-lg">{config.hero.description}</p>}
          <div className="mt-8 w-full"><TripSearchForm/></div>
        </Container>
      </section>
      <HomepageRatings reviews={config.reviews??defaultReviews()} admin={admin}/>
    </>;
    if(section.key==="promotion")return <HomepagePromotion config={config.promotion} admin={admin}/>;
    if(section.key==="featured"||section.key==="latest"){
      const trips=cards(section.key==="featured"?navigation?.featured_ids??[]:navigation?.latest_ids??[]).slice(0,count);
      if(!trips.length&&!admin)return null;
      return <Container className="py-10 lg:py-14"><Heading title={section.title} href="/trips"/>{trips.length?<Grid trips={trips}/>:<p className="text-sm text-slate-500">No published trips selected.</p>}</Container>;
    }
    if(section.key==="groups"){
      const rendered=(navigation?.groups??[]).map(group=>({group,trips:cards([...group.package_ids,...group.subgroups.flatMap(sub=>sub.package_ids)]).slice(0,count)})).filter(item=>item.trips.length);
      if(!rendered.length&&!admin)return null;
      return <section className="bg-surface py-10 lg:py-14"><Container>
        <h2 className="mb-8 text-3xl font-bold tracking-tight text-primary">{section.title}</h2>
        <div className="space-y-10">{rendered.map(({group,trips})=><section key={group.id}><div className="mb-4 flex items-center justify-between gap-2"><h3 className="text-xl font-bold text-primary">{group.label}</h3><Link href={`/trips/groups/${group.id}`} className="flex items-center gap-1 text-sm font-semibold text-secondary">View all<ArrowRight size={15}/></Link></div><Grid trips={trips}/></section>)}</div>
        {!rendered.length&&<p className="text-sm text-slate-500">Assign published trips through Navigation &amp; groups.</p>}
      </Container></section>;
    }
    if(section.key==="destinations"){
      const items=config.destinations.filter(item=>navigation?.groups.some(group=>group.id===item.group_id)).slice(0,count);
      if(!items.length&&!admin)return null;
      return <Container className="py-10 lg:py-14"><Heading title={section.title}/>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5 lg:gap-4">
          {items.map(item=><Link key={item.group_id} href={`/trips/groups/${item.group_id}`} className="group relative aspect-[3/4] overflow-hidden rounded-sm bg-primary"><Photo image={item.image} title="" admin={admin} className="transition duration-500 group-hover:scale-105"/><div className="absolute inset-0 bg-linear-to-t from-slate-950/85 via-transparent to-transparent"/><span className="absolute inset-x-4 bottom-5 flex items-center justify-between gap-2 text-lg font-bold text-white">{item.title}<ArrowUpRight size={20}/></span></Link>)}
        </div>
      </Container>;
    }
    if(section.key==="arrangement"){
      const a=config.arrangement;
      return <section className="bg-primary text-white"><Container className="grid gap-8 py-10 lg:grid-cols-2 lg:items-center lg:gap-14 lg:py-16">
        <div><h2 className="text-3xl font-bold leading-tight tracking-tight sm:text-4xl">{a.title}</h2><p className="mt-4 text-base leading-7 text-white/85">{a.description}</p>
          <ul className="mt-7 grid grid-cols-1 gap-4 sm:grid-cols-2">{a.benefits.map((value,i)=><li key={i} className="flex items-start gap-2.5 text-sm font-medium"><CircleCheck className="mt-0.5 shrink-0 text-sky-300" size={20}/>{value}</li>)}</ul>
          {(a.trust_title||a.trust_description)&&<div className="mt-8 flex items-center gap-4 border-t border-white/20 pt-6"><ShieldCheck size={42} strokeWidth={1.4} className="shrink-0 text-sky-300"/><div><h3 className="text-xl font-bold">{a.trust_title}</h3><p className="mt-1 text-sm leading-6 text-white/80">{a.trust_description}</p></div></div>}
        </div>
        <div className="relative aspect-[5/3] overflow-hidden rounded-sm ring-1 ring-white/20"><Photo image={a.image} title="Travel arrangements" admin={admin}/></div>
      </Container></section>;
    }
    if(section.key==="faq"){
      const entries=config.faqs.slice(0,count);
      if(!entries.length&&!admin)return null;
      return <section className="border-y border-slate-200 bg-surface py-10 lg:py-14"><Container><div className="grid gap-6 lg:grid-cols-[1fr_2fr] lg:gap-14"><h2 className="text-3xl font-bold leading-tight tracking-tight text-primary">{section.title}</h2><div className="border-t border-slate-300">
        {entries.map((faq,i)=><details key={i} className="group border-b border-slate-300 py-4"><summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-semibold text-primary">{faq.question}<span aria-hidden="true" className="text-xl font-normal text-secondary group-open:rotate-45">+</span></summary><p className="mt-3 whitespace-pre-line text-sm leading-7 text-slate-600">{faq.answer}</p></details>)}
      </div></div></Container></section>;
    }
    if(section.key==="trust"){
      const items=config.trust.slice(0,count);
      return items.length||admin?<TrustBenefits items={items} title={section.title} admin={admin}/>:null;
    }
    if(section.key==="affiliations"){
      const items=config.affiliations.slice(0,count);
      return items.length?<Container className="py-10"><Heading title={section.title}/><div className="flex flex-wrap items-center justify-center gap-8">{items.map((item,i)=>{
        const href=safeHref(item.href),src=imageSource(item.image,admin);
        const body=<>{src&&<Image src={src} alt="" width={100} height={70} unoptimized className="mx-auto h-16 w-24 object-contain"/>}<p className="mt-2 text-center text-sm font-medium text-primary">{item.title}</p>{item.description&&<p className="max-w-56 text-center text-xs text-slate-600">{item.description}</p>}</>;
        return href?<Link key={i} href={href}>{body}</Link>:<div key={i}>{body}</div>;
      })}</div></Container>:null;
    }
    const type=section.key;
    const items=config[type].slice(0,count);
    if(!items.length&&!admin)return null;
    return <section className={type==="moments"?"bg-surface":"bg-white"}><Container className="py-10 lg:py-14"><Heading title={section.title}/><Stories items={items} admin={admin} moments={type==="moments"}/></Container></section>;
  }
  return <div>{config.sections.filter(section=>section.enabled).map(section=><div key={section.key}>{render(section)}</div>)}</div>;
}
