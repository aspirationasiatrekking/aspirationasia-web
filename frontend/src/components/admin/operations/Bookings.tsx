"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { CalendarDays, ClipboardList, Plus, UsersRound } from "lucide-react";
import { useKathmanduDate } from "@/components/packages/DepartureCalendar";
import { useAdmin } from "@/components/admin/AdminContext";
import { AdminPage, primary, secondary } from "@/components/admin/admin-ui";
import type { AdminPackageList, AdminPackage } from "@/types/admin-package";
import type { Booking, BookingStatus, Capacity, Customer, ReservationRequest } from "@/types/operations";
import { cell, Editor, Feedback, Field, input, money, Pagination, request, SearchBox, Status, Table, useList } from "./shared";

const states:BookingStatus[]=["pending","confirmed","in_progress","completed","cancelled"];
const next:Record<BookingStatus,BookingStatus[]>={pending:["confirmed","cancelled"],confirmed:["in_progress","cancelled"],in_progress:["completed"],completed:[],cancelled:[]};
const labels:Record<BookingStatus,string>={pending:"Pending",confirmed:"Confirm booking",in_progress:"Start trip",completed:"Complete trip",cancelled:"Cancel booking"};
const blank={customer_id:"",package_id:"",start_date:"",people:"1",source:"whatsapp",notes:"",custom_unit_minor:""};

function PackagePicker({value,onChange,filter=false}:{value:string;onChange:(id:string)=>void;filter?:boolean}){
  const [search,setSearch]=useState(""),[items,setItems]=useState<AdminPackage[]>([]),[error,setError]=useState(""),[selected,setSelected]=useState<AdminPackage|null>(null);
  useEffect(()=>{
    const controller=new AbortController();
    const timer=setTimeout(()=>{
      void fetch("/api/admin/packages?status=published&limit=100&search="+encodeURIComponent(search),{cache:"no-store",signal:controller.signal}).then(async res=>{
        if(!res.ok)throw new Error("Unable to load published packages.");
        const data=await res.json() as AdminPackageList;
        if(!controller.signal.aborted){setItems(data.items);setError("");}
      }).catch(e=>{if(!controller.signal.aborted)setError(e.message);});
    },150);
    return ()=>{clearTimeout(timer);controller.abort();};
  },[search]);
  const options=[...items,...(selected&&!items.some(p=>p.id===selected.id)?[selected]:[])];
  return <div><Field label="Find published package"><input className={input} value={search} placeholder="Search by title" onChange={e=>setSearch(e.target.value)}/></Field><Field label="Package"><select required={!filter} className={input} value={value} onChange={e=>{onChange(e.target.value);setSelected(items.find(p=>p.id===e.target.value)??null);}}><option value="">{filter?"All packages":"Select a package"}</option>{value&&!options.some(p=>p.id===value)&&<option value={value}>Selected package</option>}{options.map(p=><option key={p.id} value={p.id}>{p.title}</option>)}</select></Field>{error&&<p className="text-xs text-red-700">{error}</p>}</div>;
}
function CustomerPicker({value,onChange}:{value:string;onChange:(id:string)=>void}){
  const [search,setSearch]=useState(""),[selected,setSelected]=useState<Customer|null>(null);
  const {data,error}=useList<Customer>("customers?limit=100&search="+encodeURIComponent(search),0);
  const items=data?.items??[];
  const options=[...items,...(selected&&!items.some(c=>c.id===selected.id)?[selected]:[])];
  return <div><Field label="Find customer"><input className={input} value={search} placeholder="Search name or email" onChange={e=>setSearch(e.target.value)}/></Field><Field label="Customer"><select required className={input} value={value} onChange={e=>{onChange(e.target.value);setSelected(items.find(c=>c.id===e.target.value)??null);}}><option value="">Select a customer</option>{options.map(c=><option key={c.id} value={c.id}>{c.name} · {c.email}</option>)}</select></Field>{error&&<p className="text-xs text-red-700">{error}</p>}<Link href="/admin/customers" className="mt-1 block text-xs text-blue-700 underline">Create a customer first if needed</Link></div>;
}
function customMinor(value:string){
  if(!value)return null;
  if(!/^\d{1,6}(\.\d{1,2})?$/.test(value))throw new Error("Enter a price with at most two decimal places.");
  const [whole,fraction=""]=value.split(".");
  const minor=Number(whole)*100+Number(fraction.padEnd(2,"0"));
  if(minor<=0||minor>100000000)throw new Error("Invalid price.");
  return minor;
}

export default function Bookings(){
  const today=useKathmanduDate();
  const staff=useAdmin(),canRead=staff.permissions.includes("bookings.read"),canEdit=canRead&&staff.permissions.includes("bookings.manage"),canCustomer=staff.permissions.includes("customers.read"),canAccept=canEdit&&canCustomer&&staff.permissions.includes("customers.manage");
  const [tab,setTab]=useState<"bookings"|"requests"|"capacity">("bookings"),[search,setSearch]=useState(""),[status,setStatus]=useState(""),[requestStatus,setRequestStatus]=useState("pending"),[offset,setOffset]=useState(0),[revision,setRevision]=useState(0);
  const bookings=useList<Booking>(`bookings?offset=${offset}&search=${encodeURIComponent(search)}&status=${status}`,revision,canRead&&tab==="bookings");
  const requests=useList<ReservationRequest>(`requests?offset=${offset}&status=${requestStatus}`,revision,canRead&&canCustomer&&tab==="requests");
  const [departureFilter,setDepartureFilter]=useState("");
  const capacity=useList<Capacity>("capacity?offset="+offset+(departureFilter?"&package_id="+encodeURIComponent(departureFilter):""),revision,canRead&&tab==="capacity");
  const [draft,setDraft]=useState<typeof blank|null>(null),[capacityDraft,setCapacityDraft]=useState<{package_id:string;start_date:string;capacity:string;status:Capacity["status"];note:string;package_title?:string}|null>(null);
  const [quote,setQuote]=useState<{booking:Booking;amount:string;notes:string}|null>(null),[detail,setDetail]=useState<Booking|null>(null);
  const [error,setError]=useState(""),[notice,setNotice]=useState(""),[busy,setBusy]=useState(false);
  async function mutate(path:string,method:string,payload:unknown,success:string,done?:()=>void){
    if(busy)return;setBusy(true);setError("");setNotice("");
    try{await request(path,method,payload);setNotice(success);done?.();setRevision(v=>v+1);}
    catch(e){setError(e instanceof Error?e.message:"Operation failed.");}finally{setBusy(false);}
  }
  function create(e:FormEvent){
    e.preventDefault();if(!draft)return;
    try{const {custom_unit_minor,...rest}=draft;void mutate("bookings","POST",{...rest,people:Number(draft.people),custom_unit_minor:customMinor(custom_unit_minor)},"Pending booking created. Confirm availability before confirmation.",()=>setDraft(null));}
    catch(e){setError(e instanceof Error?e.message:"Invalid quote.");}
  }
  function move(row:Booking,target:BookingStatus){
    const message=target==="confirmed"?"Confirm that availability and the quoted amount have been agreed with the customer. This does not record a payment.":`Change booking status to ${target.replaceAll("_"," ")}?`;
    if(window.confirm(message))void mutate("bookings/"+row.id,"PUT",{version:row.version,target},"Booking status updated.",()=>setDetail(null));
  }
  if(!canRead)return <AdminPage title="Bookings & reservations"><p>Booking read permission required.</p></AdminPage>;
  const changeTab=(value:typeof tab)=>{setTab(value);setOffset(0);setDraft(null);setCapacityDraft(null);setQuote(null);setDetail(null);setError("");setNotice("");};
  let content:ReactNode;
  if(tab==="requests")content=<>
    <div className="mb-4 flex items-center gap-3"><select aria-label="Request status" className="rounded-lg border bg-white p-2 text-sm" value={requestStatus} onChange={e=>{setRequestStatus(e.target.value);setOffset(0);}}><option value="pending">Pending</option><option value="accepted">Accepted</option><option value="declined">Declined</option><option value="">All</option></select><span className="text-xs text-slate-500">Verify the sender before accepting a request. Existing customer contact details are never overwritten.</span></div>
    <Table columns={["Customer / contact","Trip","Departure","Message","Status","Actions"]} empty={!requests.data?.items.length} loading={requests.loading}>{requests.data?.items.map(row=><tr key={row.id}><td className={cell}><strong>{row.name}</strong><br/>{row.email}<br/><span className="text-xs text-slate-500">{row.phone} {row.country}</span></td><td className={cell}>{row.package_title}</td><td className={cell}>{row.start_date}<br/>{row.people} travellers</td><td className={cell+" max-w-xs whitespace-pre-wrap break-words"}>{row.message||"—"}</td><td className={cell}><Status value={row.status}/></td><td className={cell}>{canAccept&&row.status==="pending"&&<div className="flex flex-wrap gap-2"><button disabled={busy} className={primary} onClick={()=>{if(window.confirm("Have you verified this contact? Accept creates or matches the customer by email and creates a pending booking."))void mutate("requests/"+row.id,"PUT",{accept:true},"Request accepted. Review the new pending booking.");}}>Accept</button><button disabled={busy} className={secondary} onClick={()=>{if(window.confirm("Decline this request?"))void mutate("requests/"+row.id,"PUT",{accept:false},"Request declined.");}}>Decline</button></div>}</td></tr>)}</Table><Pagination data={requests.data} offset={offset} setOffset={setOffset}/>
  </>;
  else if(tab==="capacity")content=<>
    <p className="mb-4 text-sm text-slate-600">Manage fixed departures and seat limits without unpublishing a package. Guaranteed means the operator commits to running the departure; it is not required. Pending bookings do not consume seats.</p>
    <div className="mb-4 max-w-md"><PackagePicker filter value={departureFilter} onChange={id=>{setDepartureFilter(id);setOffset(0);}}/></div>
    {capacityDraft&&<Editor title="Create or update fixed departure" onClose={()=>{if(!busy)setCapacityDraft(null);}}>
      <form className="space-y-4" onSubmit={e=>{e.preventDefault();const {package_id,start_date,status,note,capacity:seats}=capacityDraft;void mutate("capacity","PUT",{package_id,start_date,status,note,capacity:Number(seats)},"Departure saved.",()=>setCapacityDraft(null));}}>
        <fieldset disabled={busy} className="grid gap-4 sm:grid-cols-2">
          {capacityDraft.package_title?<Field label="Package"><p className="py-2 font-medium">{capacityDraft.package_title}</p></Field>:<PackagePicker value={capacityDraft.package_id} onChange={package_id=>setCapacityDraft({...capacityDraft,package_id})}/>}
          <Field label="Departure date"><input type="date" required min={today||undefined} disabled={!!capacityDraft.package_title} className={input} value={capacityDraft.start_date} onChange={e=>setCapacityDraft({...capacityDraft,start_date:e.target.value})}/></Field>
          <Field label="Total seats"><input required type="number" min={1} max={10000} step={1} className={input} value={capacityDraft.capacity} onChange={e=>setCapacityDraft({...capacityDraft,capacity:e.target.value})}/></Field>
          <Field label="Departure status"><select className={input} value={capacityDraft.status} onChange={e=>setCapacityDraft({...capacityDraft,status:e.target.value as Capacity["status"]})}><option value="available">Open</option><option value="guaranteed">Guaranteed</option><option value="sold_out">Closed / sold out</option><option value="cancelled">Cancelled</option></select></Field>
          <Field label="Public departure note (optional)"><input className={input} maxLength={200} value={capacityDraft.note} onChange={e=>setCapacityDraft({...capacityDraft,note:e.target.value})}/></Field>
        </fieldset>
        <button disabled={busy} className={primary}>Save departure</button>
      </form>
    </Editor>}
    <Table columns={["Package","Date","Capacity","Confirmed seats","Available","Status","Actions"]} empty={!capacity.data?.items.length} loading={capacity.loading}>
      {capacity.data?.items.map(row=><tr key={row.package_id+row.start_date}>
        <td className={cell}><strong>{row.package_title}</strong>{row.note&&<p className="text-xs text-slate-500">{row.note}</p>}</td>
        <td className={cell}>{row.start_date}</td><td className={cell}>{row.capacity??"Not set"}</td><td className={cell}>{row.occupied}</td>
        <td className={cell}>{row.status==="cancelled"||row.status==="sold_out"?0:row.capacity===null?"Not set":Math.max(0,row.capacity-row.occupied)}</td>
        <td className={cell}><Status value={row.status==="cancelled"?"cancelled":row.status==="sold_out"||row.capacity!==null&&row.occupied>=row.capacity?"sold_out":row.status==="available"?"open":"guaranteed"}/></td>
        <td className={cell}>{canEdit&&<button className={secondary} disabled={busy||row.start_date<today} onClick={()=>setCapacityDraft({package_title:row.package_title,package_id:row.package_id,start_date:row.start_date,capacity:String(row.capacity??Math.max(10,row.occupied)),status:row.status,note:row.note})}>Edit</button>}</td>
      </tr>)}
    </Table><Pagination data={capacity.data} offset={offset} setOffset={setOffset}/>
  </>;
  else content=<>
    {draft&&<Editor title="New manual reservation" onClose={()=>{if(!busy)setDraft(null);}}><form className="space-y-4" onSubmit={create}><fieldset disabled={busy} className="grid gap-4 sm:grid-cols-2">
      <CustomerPicker value={draft.customer_id} onChange={customer_id=>setDraft({...draft,customer_id})}/><PackagePicker value={draft.package_id} onChange={package_id=>setDraft({...draft,package_id})}/>
      <Field label="Start date"><input required type="date" min={today||undefined} className={input} value={draft.start_date} onChange={e=>setDraft({...draft,start_date:e.target.value})}/></Field>
      <Field label="Travellers"><input required type="number" min={1} max={1000} step={1} className={input} value={draft.people} onChange={e=>setDraft({...draft,people:e.target.value})}/></Field>
      <Field label="Booking source"><select className={input} value={draft.source} onChange={e=>setDraft({...draft,source:e.target.value})}>{["whatsapp","email","phone","walk_in","agency"].map(source=><option key={source} value={source}>{source.replaceAll("_"," ")}</option>)}</select></Field>
      <Field label="Custom per-person quote (optional, package currency)"><input inputMode="decimal" placeholder="Leave blank to use package pricing" className={input} value={draft.custom_unit_minor} onChange={e=>setDraft({...draft,custom_unit_minor:e.target.value})}/></Field>
      <div className="sm:col-span-2"><Field label="Notes / custom quote reason"><textarea maxLength={4000} className={input} value={draft.notes} onChange={e=>setDraft({...draft,notes:e.target.value})}/></Field></div>
    </fieldset><button disabled={busy} className={primary}>{busy?"Saving…":"Create pending booking"}</button></form></Editor>}
    {detail&&<Editor title={"Reservation "+detail.id} onClose={()=>setDetail(null)}><dl className="grid gap-4 text-sm sm:grid-cols-2"><div><dt className="text-slate-500">Customer</dt><dd>{detail.customer_name} · {detail.customer_email}</dd></div><div><dt className="text-slate-500">Trip</dt><dd>{detail.package_title} · {detail.departure_kind}</dd></div><div><dt className="text-slate-500">Dates</dt><dd>{detail.start_date} – {detail.end_date}</dd></div><div><dt className="text-slate-500">Notes</dt><dd className="whitespace-pre-wrap">{detail.notes||"—"}</dd></div></dl></Editor>}
    {quote&&<Editor title={"Quote — "+quote.booking.package_title} onClose={()=>setQuote(null)}><form onSubmit={e=>{e.preventDefault();try{const minor=customMinor(quote.amount);if(minor===null)throw new Error("Enter a quote.");void mutate("bookings/"+quote.booking.id+"/quote","PUT",{version:quote.booking.version,unit_minor:minor,notes:quote.notes},"Quote updated.",()=>setQuote(null));}catch(e){setError(e instanceof Error?e.message:"Invalid quote.");}}} className="space-y-3"><Field label={"Price per traveller ("+quote.booking.currency+")"}><input required className={input} inputMode="decimal" value={quote.amount} onChange={e=>setQuote({...quote,amount:e.target.value})}/></Field><Field label="Quote reason / notes"><textarea required maxLength={4000} className={input} value={quote.notes} onChange={e=>setQuote({...quote,notes:e.target.value})}/></Field><button disabled={busy} className={primary}>Save quote</button></form></Editor>}
    <div className="mb-4 flex flex-wrap gap-3"><SearchBox value={search} onChange={v=>{setSearch(v);setOffset(0);}} placeholder="Search trip, customer or booking ID"/><select aria-label="Booking status" className="rounded-lg border bg-white px-3 text-sm" value={status} onChange={e=>{setStatus(e.target.value);setOffset(0);}}><option value="">All statuses</option>{states.map(s=><option key={s} value={s}>{s.replaceAll("_"," ")}</option>)}</select></div>
    <Table columns={["Reference / customer","Package / dates","Travellers","Quoted total","Source","Status","Actions"]} empty={!bookings.data?.items.length} loading={bookings.loading}>{bookings.data?.items.map(row=><tr key={row.id}><td className={cell}><button className="text-xs font-semibold text-blue-700 underline" onClick={()=>setDetail(row)}>{row.id.slice(0,8).toUpperCase()}</button><br/><strong>{row.customer_name}</strong><br/><span className="text-xs text-slate-500">{row.customer_email}</span></td><td className={cell}><strong>{row.package_title}</strong><br/><span className="text-xs text-slate-500">{row.start_date} – {row.end_date} · {row.departure_kind}</span></td><td className={cell}>{row.people}</td><td className={cell}>{money(row.currency,row.unit_minor===null?null:row.unit_minor*row.people)}</td><td className={cell}>{row.source.replaceAll("_"," ")}</td><td className={cell}><Status value={row.status}/></td><td className={cell}><div className="flex flex-wrap gap-2">{canEdit&&row.status==="pending"&&<button disabled={busy} className={secondary} onClick={()=>setQuote({booking:row,amount:row.unit_minor===null?"":String(row.unit_minor/100),notes:row.notes})}>Quote</button>}{canEdit&&next[row.status].map(target=><button key={target} disabled={busy} className={target==="confirmed"?primary:secondary} onClick={()=>move(row,target)}>{labels[target]}</button>)}</div></td></tr>)}</Table><Pagination data={bookings.data} offset={offset} setOffset={setOffset}/>
  </>;
  return <AdminPage title="Bookings & reservations" description="Review enquiries, manage bookings and control fixed departure availability." actions={<>
    <button className={secondary} onClick={()=>setRevision(v=>v+1)}>Refresh</button>
    {canEdit&&tab==="bookings"&&canCustomer&&<button className={primary} onClick={()=>setDraft({...blank})}><Plus size={17}/>New booking</button>}
    {canEdit&&tab==="capacity"&&<button className={primary} onClick={()=>setCapacityDraft({package_id:departureFilter,start_date:"",capacity:"10",status:"available",note:""})}><Plus size={17}/>New departure</button>}
  </>}>
    <div className="mb-5 flex flex-wrap gap-2 border-b border-slate-200 pb-3">{([{id:"bookings",label:"Reservations",icon:CalendarDays},{id:"requests",label:"Website requests",icon:ClipboardList},{id:"capacity",label:"Departures",icon:UsersRound}] as const).filter(item=>item.id!=="requests"||canCustomer).map(({id,label,icon:Icon})=><button key={id} type="button" aria-pressed={tab===id} className={tab===id?primary:secondary} onClick={()=>changeTab(id)}><Icon size={17}/>{label}</button>)}</div>
    <Feedback error={error||(tab==="requests"?requests.error:tab==="capacity"?capacity.error:bookings.error)} notice={notice}/>{content}
  </AdminPage>;
}
