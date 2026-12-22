"use client";

import { useState, type FormEvent } from "react";
import { Plus } from "lucide-react";
import { useAdmin } from "@/components/admin/AdminContext";
import { AdminPage, primary, secondary } from "@/components/admin/admin-ui";
import { roles, type Employee, type RoleCode } from "@/types/operations";
import { cell, Editor, Feedback, Field, input, Pagination, request, SearchBox, Status, Table, useList } from "./shared";

type Draft={name:string;email:string;auth_user_id:string;role:RoleCode;status:"active"|"disabled"};
const blank:Draft={name:"",email:"",auth_user_id:"",role:"employee",status:"active"};

export default function Employees(){
  const staff=useAdmin(), canRead=staff.permissions.includes("staff.read");
  const canEdit=canRead&&staff.permissions.includes("staff.manage")&&staff.permissions.includes("roles.manage");
  const [search,setSearch]=useState(""),[offset,setOffset]=useState(0),[revision,setRevision]=useState(0);
  const {data,error,loading}=useList<Employee>(`employees?offset=${offset}&search=${encodeURIComponent(search)}`,revision,canRead);
  const [draft,setDraft]=useState<Draft|null>(null),[selected,setSelected]=useState<Employee|null>(null);
  const [problem,setProblem]=useState(""),[notice,setNotice]=useState(""),[busy,setBusy]=useState(false);
  function open(row:Employee|null){
    setSelected(row);setProblem("");setNotice("");
    setDraft(row?{...blank,name:row.display_name,email:row.email,role:(row.roles?.find(r=>r in roles)??"employee") as RoleCode,status:row.status==="disabled"?"disabled":"active"}:{...blank});
  }
  async function save(e:FormEvent){
    e.preventDefault();if(!draft||busy)return;
    if(selected&&!window.confirm("Update this employee? Their existing staff sessions will be invalidated."))return;
    setBusy(true);setProblem("");setNotice("");
    try{
      await request("employees"+(selected?"/"+selected.id:""),selected?"PUT":"POST",selected?{name:draft.name,role:draft.role,status:draft.status,expected_updated_at:selected.updated_at}:{name:draft.name,email:draft.email,auth_user_id:draft.auth_user_id,role:draft.role});
      setDraft(null);setNotice(selected?"Employee updated. A fresh sign-in is required.":"Verified employee linked. They can now sign in and complete MFA.");setRevision(v=>v+1);
    }catch(e){setProblem(e instanceof Error?e.message:"Unable to save employee.");}finally{setBusy(false);}
  }
  if(!canRead)return <AdminPage title="Employees"><p>Staff read permission required.</p></AdminPage>;
  return <AdminPage title="Employees" description="Manage individual staff access and role assignments." actions={canEdit&&<button className={primary} onClick={()=>open(null)}><Plus size={17}/>Link employee</button>}>
    <Feedback error={problem||error} notice={notice}/>
    {draft&&<Editor title={selected?"Edit employee":"Link verified Supabase user"} onClose={()=>{if(!busy)setDraft(null);}}>
      {!selected&&<p className="mb-4 rounded-lg bg-blue-50 p-3 text-sm text-blue-900">Invite the employee in Supabase Authentication → Users, have them verify their email and set a password, then paste their Auth user ID here. Never share administrator credentials.</p>}
      <form onSubmit={save} className="space-y-4"><fieldset disabled={busy} className="grid gap-4 sm:grid-cols-2">
        <Field label="Display name"><input required maxLength={120} className={input} value={draft.name} onChange={e=>setDraft({...draft,name:e.target.value})}/></Field>
        {!selected&&<><Field label="Verified email"><input type="email" required maxLength={254} className={input} value={draft.email} onChange={e=>setDraft({...draft,email:e.target.value})}/></Field><Field label="Supabase Auth user ID"><input required pattern="[0-9a-fA-F-]{36}" className={input} value={draft.auth_user_id} onChange={e=>setDraft({...draft,auth_user_id:e.target.value})}/></Field></>}
        <Field label="Role"><select className={input} value={draft.role} onChange={e=>setDraft({...draft,role:e.target.value as RoleCode})}>{Object.entries(roles).map(([key,label])=><option key={key} value={key}>{label}</option>)}</select></Field>
        {selected&&<Field label="Account status"><select className={input} value={draft.status} onChange={e=>setDraft({...draft,status:e.target.value as Draft["status"]})}><option value="active">Active</option><option value="disabled">Disabled</option></select></Field>}
      </fieldset><button disabled={busy} className={primary}>{busy?"Saving…":"Save employee"}</button></form>
    </Editor>}
    <div className="mb-4 flex gap-3"><SearchBox value={search} onChange={v=>{setSearch(v);setOffset(0);}} placeholder="Search employees"/><button className={secondary} onClick={()=>setRevision(v=>v+1)}>Refresh</button></div>
    <Table columns={["Employee","Role","Status","Actions"]} empty={!data?.items.length} loading={loading}>
      {data?.items.map(row=><tr key={row.id}><td className={cell}><strong className="block">{row.display_name}</strong><span className="text-xs text-slate-500">{row.email}</span></td><td className={cell}>{row.roles?.join(", ").replaceAll("_"," ")||"No role"}</td><td className={cell}><Status value={row.status}/></td><td className={cell}>{canEdit&&row.id!==staff.id&&!row.roles?.includes("super_admin")?<button className={secondary} onClick={()=>open(row)}>Edit access</button>:<span className="text-xs text-slate-500">Protected</span>}</td></tr>)}
    </Table><Pagination data={data} offset={offset} setOffset={setOffset}/>
  </AdminPage>;
}
