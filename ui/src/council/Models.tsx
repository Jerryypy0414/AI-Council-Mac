import {useI18n} from './i18n'
import {useEffect,useRef,useState} from 'react'
import {Activity,ChevronDown,RefreshCw,ShieldCheck} from 'lucide-react'
import {call} from './bridge'
import {ErrorBox,Logo,Modal,Spin} from './shared'
import {byId,errorText,uid} from './types'
import type {Member,ModelMenu,Provider} from './types'

const suffix=/-(minimal|low|medium|high|xhigh|max|ultra)$/
const modelKey=/^[A-Za-z0-9][A-Za-z0-9_.:/@+()\[\]-]{0,156}$/
export function ModelFields({m,provider,update,remember,autoDiscover=true,busy}:{autoDiscover?:boolean;busy?:(value:boolean)=>void;remember?:(id:string,menu:ModelMenu)=>void;m:Member;provider:Provider;update:(m:Member)=>void}){
  const {t,effort}=useI18n()
  const [menu,setMenu]=useState<ModelMenu>(provider)
  const [loading,setLoading]=useState(false)
  const enabled=useRef(autoDiscover)
  const [warning,warn]=useState('')
  const [custom,setCustom]=useState(false)
  const request=useRef(0)
  const latest=useRef(m)
  latest.current=m
  const acp=!!provider.acp
  const discover=!!m.agent&&(acp||['codex','claude','gemini','qwen'].includes(m.id))
  const active=useRef('')
  async function refresh(chosen=m.model){
    if(active.current)void call('cancel',{ids:[active.current]})
    active.current=''
    if(!discover)return
    const id=++request.current
    enabled.current=true
    setLoading(true);busy?.(true);warn('')
    try{
      active.current=uid()
      const answer=await call<ModelMenu>('modelMenu',{id:m.id,model:acp?chosen:''},active.current)
      if(id!==request.current||!answer?.models?.length)return
      setMenu(answer)
      remember?.(m.id,answer)
      const current=latest.current
      if(acp&&current.model!=='CLI default'&&!answer.models.includes(current.model)){
        update({...current,model:'CLI default',defaultModel:answer.defaultModel,effort:''})
        warn('The client no longer lists that model. Check the new selection before joining.')
        return
      }
      const options=answer.efforts?.[current.model]
      const reset=!!current.effort&&(!Array.isArray(options)||!options.includes(current.effort))
      if(reset)warn('That effort is no longer listed for this model. Choose a new one or use the client default.')
      if(reset||answer.defaultModel!==current.defaultModel){
        update({...current,defaultModel:answer.defaultModel,effort:reset?'':current.effort})
      }
    }catch(e){if(id===request.current)warn(errorText(e))}
    finally{if(id===request.current){active.current='';setLoading(false);busy?.(false)}}
  }
  useEffect(()=>{
    if(enabled.current)void refresh()
    return ()=>{request.current++;if(active.current)void call('cancel',{ids:[active.current]});active.current=''}
  },[m.id,acp?m.model:''])
  const session=[...new Set([...menu.models,...(!menu.models.includes(m.model)&&m.model&&!custom?[m.model]:[])])]
  const base=(id:string)=>!acp&&m.id==='gemini'?id.replace(suffix,''):id
  const ids=[...new Set(session.map(base))]
  const gemini=!acp&&m.id==='gemini'&&!custom
  const ranks=['minimal','low','medium','high','xhigh','max','ultra']
  const rank=(value:string)=>ranks.indexOf(value.match(suffix)?.[1]||'')
  const variants=gemini&&suffix.test(m.model)?menu.models.filter(id=>base(id)===base(m.model)&&suffix.test(id)).sort((a,b)=>rank(a)-rank(b)):[]
  const efforts=Array.isArray(menu.efforts?.[m.model])?menu.efforts![m.model]:[]
  function select(id:string){
    if(id==='__specific__'&&m.agent){setCustom(true);update({...m,model:'',effort:''});return}
    const model=gemini?(session.find(v=>v===id+'-low')||session.find(v=>base(v)===id)||id):id
    setCustom(false)
    update({...m,model,effort:'',defaultModel:menu.defaultModel})
  }
  const friendly=(id:string)=>{
    const label=menu.modelNames?.[id]||id
    if(id==='CLI default')return label==='CLI default'||label==='Client default'?t('Client default'):label.replace(/^Default · /,t('Default')+' · ')
    if(gemini){
      const first=session.find(v=>base(v)===id)
      return (menu.modelNames?.[first||'']||id).replace(/\s*\((?:low|medium|high|xhigh|max|ultra)\)$/i,'')
    }
    return label==='CLI default'?t('Client default'):acp&&label!==id?label+' · '+id:label
  }
  return <section className="model-config">
    <div className={'model-controls '+(efforts.length||variants.length?'two':'')}>
      <div className="model-choice"><div className="split"><label htmlFor="chosen-model">{t("Model")}</label>{discover&&<button className="text-btn" disabled={loading} onClick={()=>void refresh()}>{loading?<Spin/>:<RefreshCw size={13}/>}{loading?t('Checking client…'):t(enabled.current?'Refresh':'Load from client')}</button>}</div>
      <div className="select"><select disabled={loading} id="chosen-model" aria-label={t("Model")} value={custom?'__specific__':base(m.model)} onChange={e=>select(e.target.value)}>
        {ids.map(id=><option key={id} value={id}>{friendly(id)}</option>)}
        {m.agent&&!acp&&<option value="__specific__">{t("Enter model ID…")}</option>}
      </select><ChevronDown size={15}/></div></div>
      {(!!efforts.length||!!variants.length)&&<label className="field effort">{t("Reasoning effort")}
        <div className="select"><select disabled={loading} aria-label={t("Reasoning effort")} value={variants.length?m.model:m.effort||''} onChange={e=>update(variants.length?{...m,model:e.target.value,effort:''}:{...m,effort:e.target.value})}>
          {!variants.length&&<option value="">{m.model==='CLI default'&&menu.defaultEffort?t('Default')+' · '+effort(menu.defaultEffort):m.agent?t('Client default'):t('Provider default')}</option>}
          {variants.length?variants.map(id=><option key={id} value={id}>{effort(id.match(suffix)?.[1]||id)}</option>):efforts.map(e=><option key={e} value={e}>{effort(e)}</option>)}
        </select><ChevronDown size={15}/></div>
      </label>}
    </div>
    {custom&&<input className="manual-model" aria-label={t("Custom model ID")} value={m.model} placeholder={t("Exact model ID")} onChange={e=>update({...m,model:e.target.value.trim()})} spellCheck="false"/>}
    {custom&&m.model&&!modelKey.test(m.model)&&<ErrorBox text="Check the model ID. Use a single identifier without spaces."/>}
    {m.agent&&<small className="config-source">{t(menu.modelSource||'Client settings')}{menu.route?' · '+menu.route:''}{gemini&&m.model!=='CLI default'?' · '+m.model:''}</small>}
    {discover&&!enabled.current&&<small className="config-info">{t('Loading models may launch this client. It does not send a meeting prompt.')}</small>}
    {acp&&enabled.current&&!loading&&<small className="config-info">{t(menu.models.length>1?'These models come from this agent. Its own account and limits apply.':'This agent did not list other models. Council will use its current settings.')}</small>}
    {m.agent&&!acp&&(!discover||enabled.current)&&!efforts.length&&!variants.length&&!loading&&<small>{gemini&&m.model==='CLI default'?t('Select a specific Gemini model to see its available effort levels.'):t('Effort is managed by this client or model.')}</small>}
    <ErrorBox text={warning}/>
  </section>
}
export function validModel(m:Member){return m.agent?(m.model==='CLI default'||modelKey.test(m.model)):!!m.model}
type Running={pid:number;name:string;id:string;client:string;model:string;stage:string;effort:string;executable:string}
export function Processes({providers,close}:{providers:Provider[];close:()=>void}){
  const {t,language,effort}=useI18n()
  const [rows,show]=useState<Running[]>()
  const [error,setError]=useState('')
  useEffect(()=>{
    let stopped=false
    async function refresh(){
      try {
        const list=await call<Running[]>('activity')
        if(!stopped){show(list);setError('')}
      }catch(e){if(!stopped)setError(errorText(e))}
    }
    void refresh()
    const poll=window.setInterval(refresh,1100)
    return ()=>{stopped=true;clearInterval(poll)}
  },[])
  return <Modal title={t("Agent activity")} description={t("Local processes started by AI Council on this Mac.")} close={close} wide
    extra={<span className="brand-tile lilac"><Activity size={20}/></span>}>
    <ErrorBox text={error}/>
    {!rows&&!error&&<Spin/>}
    {rows?.length===0&&<div className="callout">{t("No active agents. Drag an agent to the table to start it. API connections run without a local client.")}</div>}
    {rows?.map(row=>{
      const p=byId(providers,row.id)
      return <div key={row.pid} className="process-entry">
        <div className="split"><b><Logo icon={p?.icon||row.id} size={19}/>{row.name}</b><span className="state-pill good"><i/>{t(row.stage)}</span></div>
        <dl>
          <dt>{t("Process")}</dt><dd>{row.client} · PID {row.pid}</dd>
          <dt>{t("Model setting")}</dt><dd>{row.model==='CLI default'?p?.defaultModel||t('Client default'):row.model}{row.effort?' · '+(language==='en'?row.effort:effort(row.effort)):''}</dd>
          {p?.route&&<><dt>{t("Gateway")}</dt><dd>{p.route}</dd></>}
          <dt>{t("Executable")}</dt><dd>{row.executable}</dd>
        </dl>
      </div>
    })}
    <div className="trust-line"><ShieldCheck size={16}/>{t("Check a PID in Activity Monitor while the client is running. Completed replies show the model the client reported, when available. Gateways may route aliases differently.")}</div>
  </Modal>
}
