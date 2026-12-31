"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import { ArrowDown, ArrowUp, Eye, GripVertical, ImagePlus, Plus, Save, Send, Trash2 } from "lucide-react";
import { useAdmin } from "@/components/admin/AdminContext";
import { AdminPage, panel, primary, secondary } from "@/components/admin/admin-ui";
import { MAX_IMAGE_UPLOAD_BYTES, MAX_IMAGE_UPLOAD_MIB } from "@/lib/image-upload";
import HomepageView from "@/components/home/HomepageView";
import HomepageReviewsEditor from "@/components/home/HomepageReviewsEditor";
import {
  imageSource, sectionLabels, staticImages, defaultReviews,
  type HomepageConfig, type HomepageMedia, type HomepageState, type SectionKey, type Tile,
} from "@/types/homepage";
import type { PublicNavigation } from "@/types/site-navigation";

const input = "w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 focus:border-blue-500 focus:outline-none disabled:bg-slate-50";
const iconButton = "rounded-md p-2 text-slate-500 hover:bg-slate-100 disabled:opacity-30";
const base = "/api/admin/homepage";
const emptyTile: Tile = {title:"",description:"",image:"",href:""};

function move<T>(items:T[],from:number,to:number) {
  if (from<0 || to<0 || from>=items.length || to>=items.length) return items;
  const result=[...items];
  const [item]=result.splice(from,1);
  result.splice(to,0,item);
  return result;
}
function Field({ label,value,onChange,max=150,multiline=false,placeholder }: {label:string;value:string;onChange:(value:string)=>void;max?:number;multiline?:boolean;placeholder?:string}) {
  return <label className="block text-sm font-medium text-slate-700">{label}
    {multiline?<textarea className={input+" mt-1 min-h-20"} rows={3} maxLength={max} value={value} onChange={e=>onChange(e.target.value)} placeholder={placeholder}/>:<input className={input+" mt-1"} value={value} maxLength={max} onChange={e=>onChange(e.target.value)} placeholder={placeholder}/>}
  </label>;
}
function ListEditor<T>({ items,onChange,make,limit,label,render }: {items:T[];onChange:(items:T[])=>void;make:()=>T;limit:number;label:string;render:(item:T,update:(value:T)=>void)=>ReactNode}) {
  return <div className="space-y-3">
    {items.map((item,index)=><div key={index} className="rounded-xl border border-slate-200 bg-slate-50/50 p-4">
      <div className="mb-3 flex items-center justify-between gap-2">
        <p className="text-xs font-semibold text-slate-600">{label} {index+1}</p>
        <div className="flex gap-1">
          <button type="button" className={iconButton} aria-label={`Move ${label} up`} disabled={index===0} onClick={()=>onChange(move(items,index,index-1))}><ArrowUp size={16}/></button>
          <button type="button" className={iconButton} aria-label={`Move ${label} down`} disabled={index===items.length-1} onClick={()=>onChange(move(items,index,index+1))}><ArrowDown size={16}/></button>
          <button type="button" className={iconButton+" text-red-700"} aria-label={`Remove ${label}`} onClick={()=>onChange(items.filter((_,i)=>i!==index))}><Trash2 size={16}/></button>
        </div>
      </div>
      <div className="space-y-3">{render(item,value=>onChange(items.map((old,i)=>i===index?value:old)))}</div>
    </div>)}
    <button type="button" className={secondary} disabled={items.length>=limit} onClick={()=>onChange([...items,make()])}><Plus size={16}/> Add {label.toLowerCase()}</button>
  </div>;
}
function ImagePicker({ value,onChange,media,onUpload }: {value:string;onChange:(value:string)=>void;media:HomepageMedia[];onUpload:(file:File)=>Promise<string|null>}) {
  const src=imageSource(value,true);
  return <div className="rounded-lg border border-slate-200 bg-white p-3">
    <label className="block text-sm font-medium text-slate-700">Image
      <select className={input+" mt-1"} value={value} onChange={e=>onChange(e.target.value)}>
        <option value="">No image</option>
        {staticImages.map(ref=><option key={ref} value={ref}>Existing · {ref.replace("/images/","")}</option>)}
        {media.map(item=><option key={item.id} value={item.id}>Uploaded · {item.width} × {item.height} · {item.id.slice(0,8)}</option>)}
      </select>
    </label>
    {src && <div className="relative mt-3 aspect-video max-w-72 overflow-hidden rounded-lg bg-slate-100"><Image src={src} alt="Selected image" fill unoptimized sizes="300px" className="object-contain"/></div>}
    <label className={secondary+" mt-3 cursor-pointer"}><ImagePlus size={16}/>Upload and select image
      <input type="file" className="sr-only" accept="image/jpeg,image/png,image/webp" onChange={async e=>{
        const file=e.target.files?.[0]; e.target.value="";
        if (file) { const id=await onUpload(file); if(id) onChange(id); }
      }}/>
    </label>
    <button type="button" className="ml-2 text-xs text-slate-500 underline" onClick={()=>onChange("")}>Clear</button>
  </div>;
}

async function request<T>(path="",options:RequestInit={}):Promise<T> {
  const response=await fetch(base+path,{cache:"no-store",...options});
  if (!response.ok) {
    const data=await response.json().catch(()=>null);
    throw new Error(typeof data?.detail==="string"?data.detail:"Homepage request failed.");
  }
  return response.status===204?undefined as T:await response.json() as T;
}
function json(method:string,body:unknown):RequestInit {
  return {method,headers:{"Content-Type":"application/json"},body:JSON.stringify(body)};
}
function nepalDate(value:string|null) {
  if (!value || !Number.isFinite(Date.parse(value))) return "";
  return new Date(Date.parse(value)+345*60000).toISOString().slice(0,16);
}
function safeDate(value:string) {
  if (!value) return null;
  const date = new Date(value+"+05:45");
  return Number.isFinite(date.getTime())?date.toISOString():null;
}

export default function HomepageClient({navigation}:{navigation:PublicNavigation|null}) {
  const staff=useAdmin();
  const canRead=staff.permissions.includes("homepage.read");
  const canManage=canRead&&staff.permissions.includes("homepage.manage");
  const canPublish=canRead&&staff.permissions.includes("homepage.publish");
  const [state,setState]=useState<HomepageState|null>(null);
  const [config,setConfig]=useState<HomepageConfig|null>(null);
  const [media,setMedia]=useState<HomepageMedia[]>([]);
  const [selected,setSelected]=useState<SectionKey|"media">("hero");
  const [loading,setLoading]=useState(true);
  const [reload,setReload]=useState(0);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const [notice,setNotice]=useState("");
  const [preview,setPreview]=useState(false);
  const [drag,setDrag]=useState<number|null>(null);
  const dirty=!!config&&!!state&&JSON.stringify(config)!==JSON.stringify(state.config);
  const editing=canManage&&!busy&&!loading;
  useEffect(()=>{
    if (!canRead) return;
    const controller=new AbortController();
    void Promise.all([
      request<HomepageState>("",{signal:controller.signal}),
      request<{items:HomepageMedia[]}>("/media",{signal:controller.signal}),
    ]).then(([page,library])=>{
      if(controller.signal.aborted)return;
      setState(page);setConfig(page.config);setMedia(library.items);setError("");
    }).catch(err=>{if(!controller.signal.aborted)setError(err instanceof Error?err.message:"Unable to load homepage.");})
      .finally(()=>{if(!controller.signal.aborted)setLoading(false);});
    return ()=>controller.abort();
  },[canRead,reload]);
  useEffect(()=>{
    if(!dirty)return;
    function prevent(event:BeforeUnloadEvent){event.preventDefault();}
    window.addEventListener("beforeunload",prevent);
    return ()=>window.removeEventListener("beforeunload",prevent);
  },[dirty]);

  function update<K extends keyof HomepageConfig>(key:K,value:HomepageConfig[K]) {
    setConfig(prev=>prev?{...prev,[key]:value}:prev);
    setNotice("");
  }
  async function action(type:"save"|"publish"|"discard") {
    if(!state||!config||busy)return;
    if(type==="save"&&!canManage || type==="publish"&&(!canPublish||dirty) || type==="discard"&&!canManage)return;
    if(type==="publish"&&!window.confirm("Publish this saved draft to the public homepage?"))return;
    if(type==="discard"&&!window.confirm("Discard local and saved draft changes, restoring the live homepage?"))return;
    setBusy(true);setError("");setNotice("");
    try{
      const next=await request<HomepageState>(type==="save"?"":"/"+type,json(type==="save"?"PUT":"POST",type==="save"?{version:state.version,config}:{version:state.version}));
      setState(next);setConfig(next.config);
      setNotice(type==="save"?"Draft saved. Live homepage unchanged.":type==="publish"?"Homepage published.": "Draft restored from the published homepage.");
    }catch(err){setError(err instanceof Error?err.message:"Request failed.");}
    finally{setBusy(false);}
  }
  async function upload(file:File):Promise<string|null> {
    if(!editing)return null;
    if(file.size>MAX_IMAGE_UPLOAD_BYTES || !["image/jpeg","image/png","image/webp",""].includes(file.type)){setError(`Choose a JPG, PNG or WebP up to ${MAX_IMAGE_UPLOAD_MIB} MiB.`);return null;}
    setBusy(true);setError("");
    try {
      const item=await request<HomepageMedia>("/media",{method:"POST",headers:{"Content-Type":file.type||"application/octet-stream"},body:file});
      setMedia(prev=>[item,...prev]);setNotice("Image uploaded. Save the draft to keep any new image assignment.");return item.id;
    }catch(err){setError(err instanceof Error?err.message:"Image upload failed.");return null;}
    finally{setBusy(false);}
  }
  async function removeImage(id:string) {
    if(!editing||!window.confirm("Permanently delete this unused uploaded image?"))return;
    if(config&&JSON.stringify(config).includes(id)){setError("Remove this image from your current draft first.");return;}
    setBusy(true);setError("");
    try{await request("/media/"+id,{method:"DELETE"});setMedia(prev=>prev.filter(item=>item.id!==id));setNotice("Unused image removed.");}
    catch(err){setError(err instanceof Error?err.message:"Unable to delete image.");}
    finally{setBusy(false);}
  }
  function reorder(from:number,to:number){
    if(!editing||!config||from<1||to<1)return;
    update("sections",move(config.sections,from,to));
  }
  function image(value:string,onChange:(value:string)=>void){return <ImagePicker value={value} onChange={onChange} media={media} onUpload={upload}/>;}
  if(!canRead)return <AdminPage title="Homepage CMS"><p role="alert">Homepage read permission required.</p></AdminPage>;
  const section=config?.sections.find(item=>item.key===selected);
  return <AdminPage title="Homepage CMS" description="Edit, preview and publish the public homepage. Package content remains linked to the live catalog."
    actions={<>
      <button className={secondary} disabled={busy||loading} onClick={()=>{if(dirty&&!window.confirm("Discard local unsaved changes?"))return;setLoading(true);setNotice("");setReload(n=>n+1);}}>Reload</button>
      <button className={secondary} disabled={!config} onClick={()=>setPreview(v=>!v)}><Eye size={16}/>{preview?"Back to editor":"Preview draft"}</button>
      <button className={secondary} disabled={!editing||(!dirty&&!state?.has_unpublished_changes)} onClick={()=>void action("discard")}>Discard draft</button>
      <button className={secondary} disabled={!editing||!dirty} onClick={()=>void action("save")}><Save size={16}/>Save draft</button>
      <button className={primary} disabled={!canPublish||busy||loading||dirty||!state?.has_unpublished_changes} onClick={()=>void action("publish")}><Send size={16}/>Publish</button>
    </>}>
    {error&&<p role="alert" className="mb-4 rounded-lg bg-red-50 p-3 text-sm text-red-800">{error}</p>}
    {notice&&<p role="status" className="mb-4 rounded-lg bg-blue-50 p-3 text-sm text-blue-800">{notice}</p>}
    {state&&<div className="mb-5 flex flex-wrap items-center gap-3 text-xs">
      <span className="rounded-full bg-blue-100 px-3 py-1 font-semibold text-blue-800">Live revision {state.published_version}</span>
      <span className="rounded-full bg-slate-200 px-3 py-1 font-semibold text-slate-700">Draft revision {state.version}</span>
      {dirty?<span className="font-medium text-amber-700">Unsaved changes</span>:state.has_unpublished_changes?<span className="font-medium text-amber-700">Saved draft not published</span>:<span className="text-slate-500">Homepage up to date</span>}
      {busy&&<span>Working…</span>}
    </div>}
    {loading?<p>Loading homepage…</p>:config&&(
      preview?<div className="overflow-hidden rounded-2xl border border-slate-200 bg-white"><div className="bg-amber-50 p-3 text-sm text-amber-800">Draft preview — not published. Links may navigate to the public website.</div><HomepageView config={config} navigation={navigation} admin/></div>:
      <div className="grid gap-5 xl:grid-cols-[300px_minmax(0,1fr)]">
        <aside className={panel+" h-fit p-4"}>
          <h2 className="mb-3 font-semibold">Homepage sections</h2>
          <p className="mb-3 text-xs text-slate-500">Drag to reorder. The hero always stays first.</p>
          {config.sections.map((item,i)=><div key={item.key} draggable={editing&&i>0}
            onDragStart={()=>setDrag(i)} onDragEnd={()=>setDrag(null)} onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();if(drag!==null)reorder(drag,i);setDrag(null);}}
            className={`mb-2 flex items-center gap-1 rounded-lg border p-2 ${selected===item.key?"border-blue-300 bg-blue-50":"border-slate-200"}`}>
            <GripVertical size={15} className="shrink-0 text-slate-400"/>
            <button type="button" className="min-w-0 flex-1 text-left text-sm" onClick={()=>setSelected(item.key)}><span className="block truncate font-medium">{sectionLabels[item.key]}</span><span className="text-xs text-slate-500">{item.enabled?"Visible":"Hidden"}</span></button>
            <button aria-label="Move section up" className={iconButton} disabled={!editing||i<2} onClick={()=>reorder(i,i-1)}><ArrowUp size={14}/></button>
            <button aria-label="Move section down" className={iconButton} disabled={!editing||i===0||i===config.sections.length-1} onClick={()=>reorder(i,i+1)}><ArrowDown size={14}/></button>
          </div>)}
          <button className={secondary+" mt-3 w-full"} onClick={()=>setSelected("media")}><ImagePlus size={16}/>Media library ({media.length}/200)</button>
        </aside>
        <section className={panel+" min-w-0 p-5"}>
          {selected==="media"?<>
            <div className="mb-4 flex items-center justify-between gap-3"><h2 className="font-semibold">Uploaded images</h2><label className={secondary+" cursor-pointer"}>Upload<input type="file" disabled={!editing} className="sr-only" accept="image/jpeg,image/png,image/webp" onChange={e=>{const file=e.target.files?.[0];e.target.value="";if(file)void upload(file);}}/></label></div>
            <p className="mb-4 text-xs text-slate-500">Only unused images can be deleted. Images referenced in either the saved draft or live homepage are protected.</p>
            <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-4">{media.map(item=><div key={item.id} className="overflow-hidden rounded-xl border border-slate-200"><div className="relative aspect-video bg-slate-100"><Image src={imageSource(item.id,true)} alt="Uploaded image" fill unoptimized sizes="200px" className="object-contain"/></div><div className="flex items-center justify-between p-2 text-xs"><span>{item.width}×{item.height}<br/>{Math.ceil(item.size_bytes/1024)} KB</span><button disabled={!editing} className={iconButton+" text-red-700"} aria-label="Delete image" onClick={()=>void removeImage(item.id)}><Trash2 size={16}/></button></div></div>)}</div>
            {!media.length&&<p className="text-sm text-slate-500">No uploaded images yet.</p>}
          </>:section&&<>
            <h2 className="mb-4 text-lg font-semibold">{sectionLabels[section.key]}</h2>
            <fieldset disabled={!editing} className="space-y-5">
              {section.key!=="hero"&&<label className="flex items-center gap-2 text-sm font-medium"><input type="checkbox" checked={section.enabled} onChange={e=>update("sections",config.sections.map(s=>s.key===section.key?{...s,enabled:e.target.checked}:s))}/> Show section on homepage</label>}
              {!["hero","promotion","arrangement"].includes(section.key)&&<Field label="Section heading" value={section.title} onChange={title=>update("sections",config.sections.map(s=>s.key===section.key?{...s,title}:s))}/>}
              {!["hero","promotion","arrangement"].includes(section.key)&&<label className="block text-sm font-medium">Maximum items displayed<select className={input+" mt-1"} value={section.limit} onChange={e=>update("sections",config.sections.map(s=>s.key===section.key?{...s,limit:Number(e.target.value)}:s))}>{Array.from({length:24},(_,i)=>i+1).map(value=><option key={value}>{value}</option>)}</select></label>}
              {section.key==="hero"&&<>
                <Field label="Headline" value={config.hero.headline} onChange={headline=>update("hero",{...config.hero,headline})}/>
                <p className="text-xs text-slate-500">Use {"{weekday}"} to display the current Nepal weekday.</p>
                <Field label="Description" max={500} multiline value={config.hero.description} onChange={description=>update("hero",{...config.hero,description})}/>
                {image(config.hero.image,value=>update("hero",{...config.hero,image:value}))}
              </>}
              {section.key==="promotion"&&<>
                <Field label="Promotion title" value={config.promotion.title} onChange={title=>update("promotion",{...config.promotion,title})}/>
                <Field label="Description" max={500} multiline value={config.promotion.description} onChange={description=>update("promotion",{...config.promotion,description})}/>
                {image(config.promotion.image,value=>update("promotion",{...config.promotion,image:value}))}
                <Field label="Button label" value={config.promotion.button_label} onChange={button_label=>update("promotion",{...config.promotion,button_label})}/>
                <Field label="Button link" max={500} value={config.promotion.href} onChange={href=>update("promotion",{...config.promotion,href})}/>
                <label className="block text-sm font-medium">End time (Nepal time, optional)<input type="datetime-local" className={input+" mt-1"} value={nepalDate(config.promotion.ends_at)} onChange={e=>update("promotion",{...config.promotion,ends_at:safeDate(e.target.value)})}/></label>
                <p className="text-xs text-slate-500">The countdown uses this real end time. Expired promotions are hidden automatically.</p>
              </>}
              {["featured","groups","latest"].includes(section.key)&&<div className="rounded-xl border border-blue-100 bg-blue-50 p-4 text-sm text-blue-900">
                {section.key==="featured"?"Featured trips are chosen in Navigation & groups.":section.key==="groups"?"Group and subgroup assignments control the displayed packages.":"Latest published packages are selected automatically."}
                {section.key!=="latest"&&<Link className="mt-2 block font-semibold underline" href="/admin/navigation">Manage package assignments</Link>}
              </div>}
              {section.key==="destinations"&&<ListEditor items={config.destinations} onChange={value=>update("destinations",value)} limit={5} label="Destination"
                make={()=>({group_id:["nepal-trekking","nepal-tours","mt-kailash","bhutan","tibet"].find(id=>!config.destinations.some(item=>item.group_id===id))??"nepal-trekking",title:"New destination",image:""})}
                render={(item,change)=><>
                  <label className="block text-sm font-medium">Navigation group<select className={input+" mt-1"} value={item.group_id} onChange={e=>change({...item,group_id:e.target.value})}>{["nepal-trekking","nepal-tours","mt-kailash","bhutan","tibet"].map(id=><option key={id} value={id}>{navigation?.groups.find(g=>g.id===id)?.label??id}</option>)}</select></label>
                  <Field label="Display name" value={item.title} onChange={title=>change({...item,title})}/>
                  {image(item.image,value=>change({...item,image:value}))}
                </>}/>}
              {section.key==="arrangement"&&<>
                <Field label="Title" value={config.arrangement.title} onChange={title=>update("arrangement",{...config.arrangement,title})}/>
                <Field label="Description" max={500} multiline value={config.arrangement.description} onChange={description=>update("arrangement",{...config.arrangement,description})}/>
                <ListEditor items={config.arrangement.benefits} onChange={benefits=>update("arrangement",{...config.arrangement,benefits})} limit={8} label="Benefit" make={()=>""} render={(item,change)=><Field label="Benefit" value={item} onChange={change}/>}/>
                <Field label="Trust title" max={500} value={config.arrangement.trust_title} onChange={trust_title=>update("arrangement",{...config.arrangement,trust_title})}/>
                <Field label="Trust description" max={500} value={config.arrangement.trust_description} onChange={trust_description=>update("arrangement",{...config.arrangement,trust_description})}/>
                {image(config.arrangement.image,value=>update("arrangement",{...config.arrangement,image:value}))}
              </>}
              {section.key==="faq"&&<ListEditor items={config.faqs} onChange={value=>update("faqs",value)} limit={50} label="FAQ" make={()=>({question:"",answer:""})}
                render={(item,change)=><><Field label="Question" value={item.question} onChange={question=>change({...item,question})}/><Field label="Answer" max={3000} multiline value={item.answer} onChange={answer=>change({...item,answer})}/></>}/>}
              {section.key==="trust"&&<HomepageReviewsEditor value={config.reviews??defaultReviews()} onChange={value=>update("reviews",value)}/>}
              {(section.key==="trust"||section.key==="moments"||section.key==="inspiration"||section.key==="affiliations")&&(()=>{
                const key=section.key;
                return <ListEditor items={config[key]} onChange={value=>update(key,value)} limit={key==="trust"||key==="inspiration"?12:24} label={key==="affiliations"?"Affiliation":key==="trust"?"Trust benefit":"Item"} make={()=>({...emptyTile})}
                  render={(item,change)=><>
                    <Field label="Title" value={item.title} onChange={title=>change({...item,title})}/>
                    <Field label="Description" max={500} multiline value={item.description} onChange={description=>change({...item,description})}/>
                    {image(item.image,value=>change({...item,image:value}))}
                    <Field label={key==="moments"?"Video or photo link (optional)":"Link (optional)"} max={500} value={item.href} onChange={href=>change({...item,href})}/>
                  </>}/>;
              })()}
            </fieldset>
          </>}
        </section>
      </div>
    )}
  </AdminPage>;
}
