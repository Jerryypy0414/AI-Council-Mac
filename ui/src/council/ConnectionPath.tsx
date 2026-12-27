import {useState} from 'react'
import {ArrowRight,Bot,ChevronDown,CircleHelp,Cpu,KeyRound,MessagesSquare,Server,Wrench} from 'lucide-react'
import {useI18n} from './i18n'
import type {Mode} from './ProviderPicker'
import type {Member} from './types'
import {canEdit,memberModel} from './types'

function Path({agent,client,model,local=false}:{agent:boolean;client:string;model:string;local?:boolean}){
  const {t}=useI18n()
  const Origin=agent?Bot:local?Server:KeyRound
  const Result=agent?Wrench:MessagesSquare
  return <div className={'request-path '+(agent?'via-agent':'via-api')}>
    <div><Origin size={16}/><span><small>{t(agent?'Agent':local?'Local server':'API connection')}</small><b className="cut" title={client}>{client}</b></span></div>
    <ArrowRight size={15} aria-hidden="true"/>
    <div><Cpu size={16}/><span><small>{t('Selected model')}</small><b className="cut" title={model}>{model}</b></span></div>
    <ArrowRight size={15} aria-hidden="true"/>
    <div><Result size={15}/><span><small>{t('Capabilities')}</small><b>{t(agent?'Discuss & execute':'Discussion only')}</b></span></div>
  </div>
}
export function ConnectionPath({member}:{member:Member}){
  const {t}=useI18n()
  const model=memberModel(member)
  return <Path agent={canEdit(member)} client={member.name} model={member.apiName?member.apiName+' · '+model:model==='Client default'?t(model):model} local={!member.agent&&/^http:\/\/(?:localhost|127\.0\.0\.1|\[::1\])(?:[:/]|$)/i.test(member.base||'')}/>
}
export function ConnectionGuide({mode}:{mode:Mode|'all'}){
  const {t}=useI18n()
  const [open,setOpen]=useState(false)
  const help={
    account:'Select the agent you set up. Choose one of its models or keep its default.',
    api:'Use your own API key for discussion and summaries, without local tools.',
    local:'Connect to a model server on this Mac for discussion and summaries.',
    all:'An agent can use tools. An API or local model joins the discussion.'
  }
  return <section className={'connection-guide'+(open?' is-open':'')}>
    <button type="button" aria-expanded={open} aria-controls={open?'connection-example':undefined} onClick={()=>setOpen(!open)}>
      <CircleHelp size={17}/><span><b>{t('How do agents and models work together?')}</b>
      {!open&&<small>{t(help[mode])}</small>}</span><ChevronDown className={open?'reverse':''} size={15}/>
    </button>
    {open&&<div id="connection-example">
      <p>{t('Suppose OpenCode is configured to use Qwen. Ask it to fix a bug. Qwen suggests a change, OpenCode applies it with your approval, then sends the result back to Qwen to check.')}</p>
      <Path agent client="OpenCode" model="Qwen"/>
      <p>{t('With a direct Qwen API connection, the same model can explain the fix. It cannot change files on your Mac.')}</p>
      <Path agent={false} client={t('Your API key')} model="Qwen"/>
      <p>{t('In OpenCode, select Saved API, then choose Qwen and a model. One seat is enough. Other agents use their own client settings.')}</p>
    </div>}
  </section>
}
