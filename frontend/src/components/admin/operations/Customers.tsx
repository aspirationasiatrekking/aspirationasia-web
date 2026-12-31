"use client";
import { useState, type FormEvent } from "react";
import { Plus } from "lucide-react";
import { useAdmin } from "@/components/admin/AdminContext";
import { AdminPage, primary, secondary } from "@/components/admin/admin-ui";
import type { Booking, Customer } from "@/types/operations";
import { cell, Editor, Feedback, Field, input, money, Pagination, request, SearchBox, Status, Table, useList } from "./shared";

const blank={name:"",email:"",phone:"",country:"",notes:""};
function History({customer,onClose}:{customer:Customer;onClose:()=>void}){
  const [offset,setOffset]=useState(0);const {data,error,loading}=useList<Booking>("bookings?customer_id="+customer.id+"&offset="+offset,0);
  return <Editor title={"Booking history — "+customer.name} onClose={onClose}><Feedback error={error}/><Table columns={["Trip","Dates","Travellers","Total","Status"]} empty={!data?.items.length} loading={loading}>{data?.items.map(b=><tr key={b.id}><td className={cell}>{b.package_title}</td><td className={cell}>{b.start_date} – {b.end_date}</td><td className={cell}>{b.people}</td><td className={cell}>{money(b.currency,b.unit_minor===null?null:b.unit_minor*b.people)}</td><td className={cell}><Status value={b.status}/></td></tr>)}</Table><Pagination data={data} offset={offset} setOffset={setOffset}/></Editor>;
}
export default function Customers(){
  const staff=useAdmin(),canRead=staff.permissions.includes("customers.read"),canEdit=canRead&&staff.permissions.includes("customers.manage");
  const [search,setSearch]=useState(""),[offset,setOffset]=useState(0),[revision,setRevision]=useState(0);
  const {data,error,loading}=useList<Customer>("customers?offset="+offset+"&search="+encodeURIComponent(search),revision,canRead);
  const [draft,setDraft]=useState<typeof blank|null>(null),[selected,setSelected]=useState<Customer|null>(null),[history,setHistory]=useState<Customer|null>(null);
  const [busy,setBusy]=useState(false),[problem,setProblem]=useState(""),[notice,setNotice]=useState("");
  function open(row:Customer|null){setSelected(row);setDraft(row?{name:row.name,email:row.email,phone:row.phone,country:row.country,notes:row.notes}:{...blank});setProblem("");setNotice("");setHistory(null);}
  async function save(e:FormEvent){
    e.preventDefault();if(!draft||busy)return;setBusy(true);setProblem("");
    try{await request("customers"+(selected?"/"+selected.id:""),selected?"PUT":"POST",selected?{...draft,version:selected.version}:draft);setDraft(null);setNotice("Customer saved.");setRevision(v=>v+1);}
    catch(e){setProblem(e instanceof Error?e.message:"Unable to save.");}finally{setBusy(false);}
  }
  if(!canRead)return <AdminPage title="Customers"><p>Customer read permission required.</p></AdminPage>;
  return <AdminPage title="Customers" description="Contact records and trip history." actions={canEdit&&<button className={primary} onClick={()=>open(null)}><Plus size={17}/>New customer</button>}>
    <Feedback error={problem||error} notice={notice}/>
    {draft&&<Editor title={selected?"Edit customer":"New customer"} onClose={()=>{if(!busy)setDraft(null);}}><form onSubmit={save} className="space-y-4"><fieldset disabled={busy} className="grid gap-4 sm:grid-cols-2">
      {(["name","email","phone","country"] as const).map(key=><Field key={key} label={{name:"Full name",email:"Email",phone:"Phone",country:"Country / nationality"}[key]}><input type={key==="email"?"email":"text"} required={key==="name"||key==="email"} maxLength={{name:120,email:254,phone:50,country:100}[key]} className={input} value={draft[key]} onChange={e=>setDraft({...draft,[key]:e.target.value})}/></Field>)}
      <div className="sm:col-span-2"><Field label="Internal notes"><textarea rows={3} maxLength={4000} className={input} value={draft.notes} onChange={e=>setDraft({...draft,notes:e.target.value})}/></Field></div>
    </fieldset><button disabled={busy} className={primary}>{busy?"Saving…":"Save customer"}</button></form></Editor>}
    {history&&<History customer={history} onClose={()=>setHistory(null)}/>}
    <div className="mb-4 flex gap-3"><SearchBox value={search} onChange={v=>{setSearch(v);setOffset(0);}} placeholder="Search name, email, phone or country"/><button className={secondary} onClick={()=>setRevision(v=>v+1)}>Refresh</button></div>
    <Table columns={["Customer","Contact","Country","Bookings","Actions"]} empty={!data?.items.length} loading={loading}>{data?.items.map(row=><tr key={row.id}><td className={cell}><strong>{row.name}</strong></td><td className={cell}>{row.email}<br/><span className="text-xs text-slate-500">{row.phone||"—"}</span></td><td className={cell}>{row.country||"—"}</td><td className={cell}>{row.booking_count}</td><td className={cell}><div className="flex gap-2">{canEdit&&<button className={secondary} onClick={()=>open(row)}>Edit</button>}{staff.permissions.includes("bookings.read")&&<button className={secondary} onClick={()=>{setDraft(null);setHistory(row);}}>History</button>}</div></td></tr>)}</Table><Pagination data={data} offset={offset} setOffset={setOffset}/>
  </AdminPage>;
}
