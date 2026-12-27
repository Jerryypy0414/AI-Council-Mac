import {useI18n} from './i18n'
import {useEffect,useRef,useState} from 'react'
import {ArrowLeft, Check, ChevronDown, CircleCheck, Eye, EyeOff, Globe, KeyRound, LockKeyhole, Pencil, Plus, Radio, RefreshCw, ShieldCheck, Terminal, Trash2, X, Cpu, CloudDownload} from 'lucide-react'
import {AccountDialog} from './Accounts'
import type {Account} from './Accounts'
import {call,Calls} from './bridge'
import {ErrorBox,Logo,Modal,SearchBox,Spin,Toggle,providerStatus,Confirm} from './shared'
import {errorText,names,makeMember,uid} from './types'
import type {AgentItem,Wire,Provider,Draft,Answer,Member} from './types'

import {ProviderPicker} from './ProviderPicker'
import type {Mode} from './ProviderPicker'
import {atPreset,initialBase,matchesProvider,presetFor,searchable} from './providerCatalog'
import type {Preset} from './providerCatalog'

function nextName(title:string,existing:Provider[]){
  const names=new Set(existing.map(p=>p.name.toLowerCase()))
  let name=title
  for(let i=2;name&&names.has(name.toLowerCase());i++)name=title+' '+i
  return name
}
const pathHint:Record<Wire,string>={chat:'/chat/completions',responses:'/responses',anthropic:'/messages',gemini:'/models/{model}:generateContent',ollama:'/chat'}
type Props={directory?:AgentItem[];providers:Provider[];members:Member[]; editing?:Provider; close:()=>void; saved:(p:Provider,selection?:Member)=>void}
export function ProviderDialog({directory,providers,members,editing,close,saved}:Props){
  const {t,count,language}=useI18n()
  const [draft,setDraft]=useState<Draft|undefined>(editing?{
    id:editing.id,name:editing.name,wire:editing.wire as Wire,icon:editing.icon,base:editing.base!,key:'',reuseKey:!!editing.hasSecret,
    headers:(editing.headerNames??[]).map(name=>({name,value:'',reuse:true})),models:editing.models,efforts:editing.efforts,verify:true}:undefined)
  const [mode,setMode]=useState<Mode>(editing?'api':'account')
  const [account,setAccount]=useState<Account>()
  const [filter,setFilter]=useState('')
  const [typed,setTyped]=useState('')
  const [show,setShow]=useState(false)
  const [busy,setBusy]=useState('')
  const [error,setError]=useState('')
  const [found,setFound]=useState<string[]>([])
  const [modelFilter,setModelFilter]=useState('')
  const [expanded,setExpanded]=useState(false)
  const [limit,setLimit]=useState(80)
  const [failedStep,fail]=useState<'discover'|'verify'|'save'>('save')
  const running=useRef('')
  const errors=useRef<HTMLDivElement>(null)
  useEffect(()=>{if(error)errors.current?.scrollIntoView({block:'nearest'})},[error])
  const modelInput=useRef<HTMLInputElement>(null)
  useEffect(()=>()=>{const id=running.current;running.current='';if(id)void call('cancel',{ids:[id]})},[])
  function preset(p:Preset){
    setDraft({name:nextName(t(p.name),providers),base:initialBase(p,language),wire:p.wire,key:'',icon:p.icon,reuseKey:false,headers:[],models:[],verify:true})
    setFound([]);setExpanded(false);setTyped('');setShow(false);setError('');setModelFilter('')
  }
  function fromAccount(a:Account){
    const api=presetFor(a.api)
    if(!api)return
    setMode('api');setAccount(undefined);preset(api)
  }
  if(account)return <AccountDialog providers={providers} account={account} provider={providers.find(p=>p.agent&&p.id===account.id)} seated={members.find(m=>m.id===account.id)} back={()=>setAccount(undefined)} close={close} saved={saved} api={()=>fromAccount(account)}/>
  if(!draft)return <ProviderPicker directory={directory} providers={providers} mode={mode} changeMode={setMode} filter={filter} setFilter={setFilter}
    account={setAccount} select={preset} close={close}/>
  const d=draft
  const profile=presetFor(d.icon)
  const official=profile&&atPreset(profile,d.base,d.wire)?profile:undefined
  const examples=official?.examples?.filter(model=>!d.models.includes(model))
  const change=(values:Partial<Draft>)=>{
    const next={...d,...values}
    if(values.base!==undefined&&values.base.trim()!==d.base.trim()){
      next.key='';next.reuseKey=false;next.headers=[]
      setShow(false)
    }
    if(values.base!==undefined||values.wire!==undefined||values.key!==undefined||values.headers!==undefined){
      next.efforts=undefined
      setFound([]);setExpanded(false)
    }
    if((values.base!==undefined||values.wire!==undefined)&&editing&&(next.base!==editing.base||next.wire!==editing.wire)){
      next.reuseKey=false
      next.headers=next.headers.filter(h=>!h.reuse)
    }
    setDraft(next);setError('')
  }
  const append=(raw:string)=>Array.from(new Set([...d.models,...raw.split(/[,，\n]/).map(s=>s.trim()).filter(Boolean)]))
  const addTyped=()=>{if(typed.trim()){change({models:append(typed)});setTyped('');modelInput.current?.focus()}}
  const toggleModel=(id:string)=>change({models:d.models.includes(id)?d.models.filter(m=>m!==id):[...d.models,id]})
  const choices=append(typed)
  const duplicate=providers.some(p=>p.id!==d.id&&p.name.toLowerCase()===d.name.trim().toLowerCase())||
    !!directory?.some(p=>p.name.toLowerCase()===d.name.trim().toLowerCase())
  const keyNeeded=!!official&&d.base.startsWith('https:')&&!d.reuseKey&&!d.key.trim()&&!d.headers.length
  const problem=duplicate?'That display name is in use. Choose a different name.':
    choices.length>250?'Select up to 250 valid model IDs.':
    choices.some(id=>id.length>200)?'Use a model ID of up to 200 characters.':''
  const canSave=!!(d.base.trim()&&d.name.trim()&&choices.length&&!problem)
  async function act(type:'add'|'discover'){
    if(busy||running.current||(type==='add'&&!canSave))return
    const request=uid();running.current=request
    setBusy(type);setError('')
    try{
      const data={...d,models:choices,name:d.name.trim()||'New connection'}
      if(type==='discover'){
        const result=await call<{models:string[];efforts?:Provider['efforts']}>('discover',{...data,includeCapabilities:true},request)
        change({efforts:result.efforts})
        if(running.current!==request)return
        setLimit(80);setFound(result.models);setExpanded(true);setModelFilter('');requestAnimationFrame(()=>document.querySelector('.model-browser')?.scrollIntoView({block:'nearest'}))
      }else{
        const p=await call<Provider>('add',data,request)
        if(running.current===request)saved(p)
      }
    }catch(e){
      if(running.current===request){
        fail(type==='discover'?'discover':d.verify?'verify':'save')
        setError(errorText(e))
      }
    }
    finally{running.current='';setBusy('')}
  }
  const updateHeader=(i:number,v:Partial<Draft['headers'][number]>)=>change({headers:d.headers.map((a,k)=>k===i?{...a,...v,reuse:false}:a)})
  const foundModels=found.filter(id=>id.toLowerCase().includes(modelFilter.trim().toLowerCase()))
  return <Modal title={editing?t('Edit provider'):(d.icon==='custom'?t('Custom provider'):t('Connect {name}',{name:profile?t(profile.name):d.name}))}
    description={t("Discussion only · Credentials stay in macOS Keychain.")} close={busy==='add'&&!d.verify?()=>{}:close}
    extra={<>{!editing&&<button className="icon-btn" disabled={!!busy} aria-label={t("Back to providers")} onClick={()=>setDraft(undefined)}><ArrowLeft size={18}/></button>}<div className="brand-tile"><Logo icon={d.icon} name={d.name} size={23}/></div></>}
    className="connect" wide actions={<>
      <button className="button light" onClick={close}>{busy?t('Cancel request'):t('Cancel')}</button>
      <button className="button primary" disabled={!canSave||!!busy} onClick={()=>void act('add')}>
        {busy==='add'?<Spin/>:d.verify?<ShieldCheck size={16}/>:<Check size={16}/>}
        {busy==='add'?(d.verify?t('Verifying…'):t('Saving…')):editing?d.verify?t('Verify & save'):t('Save changes'):d.verify?t('Verify & add'):t('Add provider')}
      </button>
    </>}>
    <fieldset disabled={!!busy}>
      <div className="pair">
        <label className="field">{t("Display name")}<input data-focus={!editing&&!d.name?'':undefined} placeholder={t("My provider")} value={d.name} maxLength={60} onChange={e=>change({name:e.target.value})}/></label>
        <label className="field">{t("API protocol")}<div className="select"><select aria-label={t("API protocol")} value={d.wire} onChange={e=>change({wire:e.target.value as Wire})}>{Object.entries(names).map(([key,title])=><option key={key} value={key}>{title}</option>)}</select><ChevronDown size={15}/></div></label>
      </div>
      {profile?.regions&&<div className="region"><span>{t("Endpoint")}</span>{profile.regions.map(r=><button key={r.url} aria-pressed={r.url===d.base} onClick={()=>{if(d.base!==r.url){change({base:r.url,models:[]});setTyped('')}}}>{t(r.name)}</button>)}</div>}
      <label className="field">{t("Base URL")}
        <div className="input-icon"><Globe size={16}/><input name="endpoint" type="url" autoComplete="off" spellCheck="false" value={d.base} onChange={e=>change({base:e.target.value})} placeholder="https://api.example.com/v1"/></div>
        <small>{official?.note?t(official.note):<>{t("Include the version prefix if needed. The app appends")} <code>{pathHint[d.wire]}</code>{t('.')}</>}</small>
      </label>
      <label className="field"><span>{d.icon==='minimax'?t('API key or M Plan key'):t('API key')} <span className="muted">{d.icon==='custom'||d.base.startsWith('http://')?t('· optional for local servers'):''}</span></span>
        <div className="input-icon"><KeyRound size={16}/><input data-focus={!editing&&d.icon!=='custom'?'':undefined} autoComplete="off" spellCheck="false" type={show?'text':'password'} value={d.key} placeholder={d.reuseKey?t('Saved in Keychain · leave blank to keep'):t('Enter API key')} onChange={e=>change({key:e.target.value,reuseKey:!e.target.value&&!!editing?.hasSecret&&d.base===editing.base&&d.wire===editing.wire})}/>
        <button className="icon-btn sm" aria-label={show?t('Hide key'):t('Show key')} type="button" onClick={()=>setShow(!show)}>{show?<EyeOff size={16}/>:<Eye size={16}/>}</button></div>
        {keyNeeded&&<small>{t('Use a key issued for this endpoint. A public model list may work without a key.')}</small>}
        {d.reuseKey&&<button className="text-btn" onClick={()=>change({reuseKey:false})}>{t("Clear saved key on save")}</button>}
      </label>
      <div className="field models-field"><div className="split"><span>{t("Models")} <span className="muted">{t("· first is the default")}</span></span>
        {!official?.manual&&<button disabled={!d.base.trim()} className="text-btn" onClick={()=>void act('discover')}>{busy==='discover'?<Spin/>:<CloudDownload size={15}/>}{t("Fetch models")}</button>}</div>
        <div className="model-entry"><input ref={modelInput} aria-label={t("Model ID")} value={typed} onChange={e=>setTyped(e.target.value)} onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();addTyped()}}} spellCheck="false" placeholder={t("Enter model ID or comma-separated IDs")}/><button type="button" className="button light" disabled={!typed.trim()} onClick={addTyped}><Plus size={15}/>{t("Add")}</button></div>
        {!!examples?.length&&!found.length&&<div className="model-examples">
          <span>{t('Example IDs · availability varies by account')}</span>
          {examples.map(id=><button key={id} type="button" onClick={()=>toggleModel(id)}><Plus size={12}/>{id}</button>)}
        </div>}
        {!!d.models.length&&<div className="tags">{d.models.map((m,i)=><span className={'token '+(i===0?'default':'')} key={m}><button onClick={()=>change({models:[m,...d.models.filter(x=>x!==m)]})} title={i===0?t('Default model'):t('Set as default')}>{m}</button><button onClick={()=>toggleModel(m)} aria-label={t('Remove {name}',{name:m})}><X size={12}/></button></span>)}</div>}
        {!!found.length&&<div className="model-browser">
          <button className="split" onClick={()=>setExpanded(!expanded)}>{count(found.length,'{count} model found','{count} models found')}<ChevronDown className={expanded?'reverse':''} size={14}/></button>
          {expanded&&<><SearchBox value={modelFilter} onChange={value=>{setLimit(80);setModelFilter(value)}} placeholder={t("Filter model IDs")}/>
          <div className="model-list">{foundModels.slice(0,limit).map(m=><button key={m} aria-pressed={d.models.includes(m)} onClick={()=>toggleModel(m)}><span className={'check '+(d.models.includes(m)?'checked':'')}>{d.models.includes(m)&&<Check size={12}/>}</span>{m}</button>)}{!foundModels.length&&<p>{t('No matching models. Clear the filter or enter an ID.')}</p>}
            {foundModels.length>limit&&<button type="button" className="text-btn show-more" onClick={()=>setLimit(n=>n+80)}>{t('Show more models · {count} remaining',{count:foundModels.length-limit})}</button>}</div></>}
          <small className="catalog-result">{t('A listing does not guarantee model access. Verification tests the default model.')}</small>
        </div>}
      </div>
      <details open={d.headers.length>0} className="header-options">
        <summary>{t("Custom headers")} <span>{t("Optional")}</span><ChevronDown size={14}/></summary>
        {d.headers.map((h,i)=><div key={i} className="header-row">
          <input aria-label={t("Header name")} value={h.name} onChange={e=>updateHeader(i,{name:e.target.value})} placeholder="X-Organization"/>
          <input aria-label={t("Header value")} type="password" autoComplete="off" value={h.value} onChange={e=>updateHeader(i,{value:e.target.value})} placeholder={h.reuse?t('Saved in Keychain'):t('Value')}/>
          <button className="icon-btn" title={t("Remove header")} onClick={()=>change({headers:d.headers.filter((_,k)=>i!==k)})}><X size={15}/></button>
        </div>)}
        <button className="text-btn" onClick={()=>change({headers:[...d.headers,{name:'',value:'',reuse:false}]})}><Plus size={14}/>{t("Add header")}</button>
      </details>
      <div className="setting-row verify">
        <div><b>{t("Test connection before saving")}</b>
          {choices.length>0&&<small className="verify-target" title={choices[0]}>{t("Default model")} · {choices[0]}</small>}
          <small>{t(d.verify?"Sends one short prompt to the default model. Usage may be billed.":"This connection will be saved as untested.")}</small>
        </div>
        <Toggle label={t("Test connection before saving")} checked={d.verify} onChange={verify=>change({verify})}/>
      </div>
    </fieldset>
    <div ref={errors}>
      {error&&<p className="error-step">{t(failedStep==='discover'?'Could not fetch the model list':failedStep==='verify'?'Verification or saving failed':'Could not save the connection')}</p>}
      <ErrorBox text={error||problem}/>
    </div>
  </Modal>
}
export type ManageProps={rescan:()=>Promise<void>;providers:Provider[];add:()=>void;edit:(p:Provider)=>void;remove:(p:Provider)=>Promise<void>;locked:boolean;record:(p:Member,result:Answer,action:string)=>void}
export function Providers({providers,edit,remove,locked,record,rescan}:ManageProps){
  const {t,count}=useI18n()
  const [search,setSearch]=useState('')
  const [scanning,scan]=useState(false)
  const [confirm,setConfirm]=useState<Provider>()
  const [checked,setChecked]=useState<Record<string,{status:string;error?:string}>>({})
  const tasks=useRef(new Map<string,Calls>())
  const query=searchable(search)
  const filtered=providers.filter(p=>matchesProvider(p.icon,query,p.name,p.base??'',p.defaultModel??'',p.route??'',p.client??'',...p.models))
  useEffect(()=>{const running=tasks.current; return ()=>{running.forEach(t=>t.stop())}},[])
  async function check(p:Provider) {
    if(tasks.current.has(p.id)){tasks.current.get(p.id)?.stop();return}
    const api=new Calls();tasks.current.set(p.id,api)
    const set=(status:string,error?:string)=>setChecked(prev=>({...prev,[p.id]:{status,error}}))
    set('Checking')
    try{const w=makeMember(p);const result=await api.ask(w,'Connection check only. Use no tools. Reply with OK.');record(w,result,'Connection test');set('Connected')}
    catch(e){set(api.stopped?'Cancelled':'Failed',api.stopped?undefined:errorText(e))}
    finally{tasks.current.delete(p.id)}
  }
  function card(p:Provider) {
    const probe=checked[p.id]
    return <div className="p-card" key={p.id}>
      <div className="p-main">
        <div className="brand-tile"><Logo icon={p.icon} name={p.name} size={25}/></div>
        <div className="p-label"><b title={p.name}>{p.name}</b><small>{p.agent
          ?[p.client,p.defaultModel||(p.models[0]==='CLI default'?t('Client default'):p.models[0]),p.route].filter(Boolean).join(' · ')
          :<>{p.base} · {count(p.models.length,'{count} model','{count} models')}</>}</small></div>
        <span className={'state-pill '+(probe?.status==='Failed'||p.installed===false?'bad':probe?.status==='Connected'||(!probe&&p.checked)?'good':'')}><i/>{t(probe?.status??providerStatus(p))}</span>
        <button className="button light small" disabled={p.installed===false||locked} title={t("Send one short test prompt to the default model")} onClick={()=>void check(p)}>{probe?.status==='Checking'?<Spin/>:<Radio size={14}/>} {probe?.status==='Checking'?t('Stop'):t('Test')}</button>
        {!p.agent&&<><button aria-label={t('Edit {name}',{name:p.name})} className="icon-btn" disabled={locked||probe?.status==='Checking'} onClick={()=>edit(p)}><Pencil size={15}/></button><button aria-label={t('Remove {name}',{name:p.name})} className="icon-btn delete" disabled={locked||probe?.status==='Checking'} onClick={()=>setConfirm(p)}><Trash2 size={15}/></button></>}
      </div>
      <ErrorBox text={probe?.error}/>
    </div>
  }
  return <section id="connections" className="providers" aria-label={t("Manage providers")}>
    <div className="scan-bar"><SearchBox value={search} onChange={setSearch} placeholder={t("Search providers or models")}/>
      <button className="button light" disabled={locked||scanning||tasks.current.size>0} onClick={async()=>{
        scan(true)
        try{await rescan();setChecked({})}finally{scan(false)}
      }}>{scanning?<Spin/>:<RefreshCw size={14}/>}{t('Rescan agents')}</button>
    </div>
    {filtered.some(p=>p.agent)&&<><h3 className="subhead"><Terminal size={16}/>{t("Local agents")}</h3><div className="list-card">{filtered.filter(p=>p.agent).map(card)}</div></>}
    <h3 className="subhead"><Cpu size={16}/>{t("API connections · Discussion only")}</h3>
    {filtered.some(p=>!p.agent)?<div className="list-card">{filtered.filter(p=>!p.agent).map(card)}</div>:<p className="empty-connections">{search?t('No matching connections'):t('No API connections yet')}</p>}
    <div className="trust-line"><LockKeyhole size={15}/> {t("API keys stay in macOS Keychain. Local agents use their existing sign-ins and routing settings.")}</div>
    <div className="trust-line"><CircleCheck size={15}/> {t("Tests make a real request and may use provider quota.")}</div>
    {confirm&&<Confirm title={t('Remove {name}?',{name:confirm.name})} body={t("This removes the connection and its saved credentials from this Mac. Past meeting notes are preserved.")} danger action={t("Remove provider")} close={()=>setConfirm(undefined)} accept={()=>{void remove(confirm);setConfirm(undefined)}}/>}
  </section>
}
