import {useRef,useState} from 'react'
import type {ComponentProps} from 'react'
import {Cable,ChevronDown,Database,KeyRound,SquareTerminal} from 'lucide-react'
import {ModelFields} from './Models'
import {ConnectionPath} from './ConnectionPath'
import {Logo,Toggle} from './shared'
import {compatibleAPI,makeMember,validLinkModel,withoutRoute} from './types'
import type {Member,Provider} from './types'
import {useI18n} from './i18n'

type Props=ComponentProps<typeof ModelFields>&{providers:Provider[]}
export function ModelSource({providers,...props}:Props){
  const {m,provider,update}=props
  const {t}=useI18n()
  const native=useRef<Member|undefined>(undefined)
  const [loading,setLoading]=useState(false)
  const open=m.agent&&m.id==='opencode'
  const choices=open?providers.filter(compatibleAPI):[]
  const active=choices.find(p=>p.id===m.apiId)
  const busy=(value:boolean)=>{setLoading(value);props.busy?.(value)}
  const link=(api:Provider)=>{
    if(!m.apiId)native.current=m
    const model=api.models.find(validLinkModel)!
    update({...m,apiId:api.id,apiName:api.name,apiBase:api.base,model,defaultModel:undefined,
      effort:'',cost:'metered',rememberAPI:m.rememberAPI??false})
  }
  const useClient=()=>{
    const original=native.current??makeMember({...provider,preferredRoute:undefined})
    update({...withoutRoute(m),model:original.model,defaultModel:original.defaultModel,
      effort:original.effort,cost:original.cost})
  }
  return <>
    {open&&<div className="route-switch">
      <b>{t('Model source')}</b>
      <div role="group" aria-label={t('Model source')} className="segments">
        <button type="button" aria-pressed={!m.apiId} disabled={loading} onClick={()=>{if(m.apiId)useClient()}}><SquareTerminal size={14}/>{t('OpenCode settings')}</button>
        <button type="button" aria-pressed={!!m.apiId} disabled={loading||!choices.length}
          onClick={()=>{if(!active)link(choices.find(p=>p.id===provider.preferredRoute?.apiId)??choices[0])}}><KeyRound size={14}/>{t('Saved API')}</button>
      </div>
    </div>}
    <ConnectionPath member={m}/>
    {open&&active?<section className="route-binding">
      <div className="route-fields">
        <label className="field">{t('Saved connection')}
          <span className="select route-client"><Logo icon={active.icon} name={active.name} size={17}/>
            <select aria-label={t('Saved connection')} value={active.id} onChange={e=>link(choices.find(p=>p.id===e.target.value)!)}>
              {choices.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}
            </select><ChevronDown size={14}/>
          </span>
        </label>
        <label className="field">{t('Model')}
          <span className="select"><select aria-label={t('Model')} title={m.model} value={m.model}
            onChange={e=>update({...m,model:e.target.value})}>
            {active.models.filter(validLinkModel).map(id=><option key={id} value={id}>{id}</option>)}
          </select><ChevronDown size={14}/></span>
        </label>
      </div>
      <div className="route-notice"><Cable size={16}/><div>
        <b className="cut" title={active.base}>{active.name} · {active.base?.split('/')[2]}</b>
        <small>{t('OpenCode uses this API for replies and approved tools. Usage is billed to the selected API. The standalone client stays unchanged.')}</small>
      </div></div>
      <div className="route-default"><span>{t('Remember this API for new meetings')}</span>
        <Toggle label={t('Remember this API for new meetings')} checked={!!m.rememberAPI} onChange={rememberAPI=>update({...m,rememberAPI})}/>
      </div>
    </section>:<>
      <ModelFields {...props} busy={busy}/>
      {open&&!choices.length&&<div className="route-empty"><Database size={15}/>{t('Add a Chat Completions API in Settings to use a saved connection with OpenCode.')}</div>}
      {open&&!!provider.preferredRoute&&<small>{t('Applying client settings clears your saved OpenCode preference in Council.')}</small>}
    </>}
  </>
}
