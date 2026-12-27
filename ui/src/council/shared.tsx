import {useI18n} from './i18n'
import {useEffect,useId,useRef,useState} from 'react'
import type {CSSProperties,ReactNode} from 'react'
import {X, ChevronDown, Check, Search, LoaderCircle, TriangleAlert, Copy, Plus, Settings2} from 'lucide-react'
import {call} from './bridge'
import type {Member,Provider} from './types'
import {shortName,memberModel} from './types'
import mark from './mark.svg'
import codex from '@lobehub/icons-static-svg/icons/codex-color.svg'
import gemini from '@lobehub/icons-static-svg/icons/gemini-color.svg'
import deepseek from '@lobehub/icons-static-svg/icons/deepseek-color.svg'
import claude from '@lobehub/icons-static-svg/icons/claude-color.svg'
import anthropic from '@lobehub/icons-static-svg/icons/anthropic.svg'
import openai from '@lobehub/icons-static-svg/icons/openai.svg'
import router from '@lobehub/icons-static-svg/icons/openrouter.svg'
import mistral from '@lobehub/icons-static-svg/icons/mistral-color.svg'
import ollama from '@lobehub/icons-static-svg/icons/ollama.svg'
import groq from '@lobehub/icons-static-svg/icons/groq.svg'
import moonshot from '@lobehub/icons-static-svg/icons/kimi-color.svg'
import mimo from '@lobehub/icons-static-svg/icons/xiaomimimo.svg'
import zhipu from '@lobehub/icons-static-svg/icons/zhipu-color.svg'
import stepfun from '@lobehub/icons-static-svg/icons/stepfun-color.svg'
import doubao from '@lobehub/icons-static-svg/icons/doubao-color.svg'
import hunyuan from '@lobehub/icons-static-svg/icons/hunyuan-color.svg'
import qianfan from '@lobehub/icons-static-svg/icons/baiducloud-color.svg'
import siliconflow from '@lobehub/icons-static-svg/icons/siliconcloud-color.svg'
import perplexity from '@lobehub/icons-static-svg/icons/perplexity-color.svg'
import nvidia from '@lobehub/icons-static-svg/icons/nvidia-color.svg'
import together from '@lobehub/icons-static-svg/icons/together-color.svg'
import fireworks from '@lobehub/icons-static-svg/icons/fireworks-color.svg'
import huggingface from '@lobehub/icons-static-svg/icons/huggingface-color.svg'
import cerebras from '@lobehub/icons-static-svg/icons/cerebras-color.svg'
import sambanova from '@lobehub/icons-static-svg/icons/sambanova-color.svg'
import local from '@lobehub/icons-static-svg/icons/lmstudio.svg'
import zai from '@lobehub/icons-static-svg/icons/zai.svg'

import qwen from '@lobehub/icons-static-svg/icons/qwen-color.svg'
import grok from '@lobehub/icons-static-svg/icons/grok.svg'
import minimax from '@lobehub/icons-static-svg/icons/minimax-color.svg'
import google from '@lobehub/icons-static-svg/icons/google-color.svg'

import antigravity from '@lobehub/icons-static-svg/icons/antigravity-color.svg'
import geminiCli from '@lobehub/icons-static-svg/icons/geminicli-color.svg'
import opencode from '@lobehub/icons-static-svg/icons/opencode.svg'
import copilot from '@lobehub/icons-static-svg/icons/githubcopilot.svg'
import cursor from '@lobehub/icons-static-svg/icons/cursor.svg'
import cline from '@lobehub/icons-static-svg/icons/cline.svg'
import kilo from '@lobehub/icons-static-svg/icons/kilocode.svg'
import kiro from '@lobehub/icons-static-svg/icons/kiro-color.svg'
import goose from '@lobehub/icons-static-svg/icons/goose.svg'
import devin from '@lobehub/icons-static-svg/icons/devin-color.svg'
import codebuddy from '@lobehub/icons-static-svg/icons/codebuddy-color.svg'
import qoder from '@lobehub/icons-static-svg/icons/qoder-color.svg'
import junie from '@lobehub/icons-static-svg/icons/junie-color.svg'
import bob from '@lobehub/icons-static-svg/icons/ibm.svg'
import pi from '@lobehub/icons-static-svg/icons/pi.svg'

const logos:Record<string,string>={
  antigravity,'gemini-cli':geminiCli,kimi:moonshot,opencode,copilot,cursor,cline,kilo,kiro,goose,vibe:mistral,
  devin,codebuddy,qoder,'minimax-code':minimax,junie,bob,pi,
  qwen,grok,minimax,google,codex,gemini,deepseek,claude,anthropic,openai,router,mistral,ollama,groq,moonshot,zai,
  mimo,zhipu,stepfun,doubao,hunyuan,qianfan,siliconflow,perplexity,nvidia,together,fireworks,huggingface,cerebras,sambanova,local
}
const accents:Record<string,string>={
  opencode:'#d9d9f3',kimi:'#69adff',copilot:'#92b6ff','gemini-cli':'#659afb',antigravity:'#8b9eef',vibe:'#ffb452',
  codebuddy:'#7ea0ff',cursor:'#d1d8e6',cline:'#74d9de',kiro:'#ad92ff',droid:'#ff9a65',auggie:'#5cd7c8',goose:'#ece4cb',
  devin:'#6ea3ff',kilo:'#fbe57e',qoder:'#78e3c3','minimax-code':'#ff7193',junie:'#87df8e',bob:'#a4c0ff',pi:'#a659fb',
  mimo:'#ff9859',zhipu:'#7294ff',moonshot:'#65adff',stepfun:'#7ba6ff',doubao:'#69dece',hunyuan:'#63caff',qianfan:'#76a5ff',
  siliconflow:'#aa85ff',perplexity:'#5bd0ca',nvidia:'#abe060',together:'#f79ec4',fireworks:'#ad87ff',huggingface:'#ffd568',
  cerebras:'#ff845a',sambanova:'#ff984a',local:'#c3c1ff',anthropic:'#f4b890',
  qwen:'#9981ff',grok:'#d6e2ff',minimax:'#ff7193',codex:'#5aafff',claude:'#ff9868',deepseek:'#517dff',gemini:'#ad8cff',router:'#a4c3db',ollama:'#d7deeb',mistral:'#ffb452',groq:'#ff8765',openai:'#aed9cd'}
export const accent=(icon:string)=>accents[icon]??'#a599ff'
export const vars=(icon:string)=>({'--tint':accent(icon)} as CSSProperties)
export function Brand({size=29}:{size?:number}){
  return <img src={mark} alt="" width={size} height={size} className="logo-mark" draggable={false}/>
}
export function Logo({icon,size=26,name=''}:{icon:string;size?:number;name?:string}){
  return <span className={'logo logo-'+icon} style={{...vars(icon),width:size,height:size,fontSize:size*.56}} aria-hidden>
    {logos[icon]?<img draggable={false} src={logos[icon]} alt=""/>:name?<b>{name.trim().slice(0,1).toUpperCase()}</b>:<Settings2 size={size*.77}/>}
  </span>
}
export function Spin(){return <LoaderCircle className="spin" size={16}/>}
export function ErrorBox({text}:{text?:string}){
  const {message}=useI18n()
  if(!text)return null
  return <div className="error-box" role="alert"><TriangleAlert size={16}/><span>{message(text)}</span></div>
}
export function Modal({title,description,close,children,actions,wide=false,extra,className=''}:{title:string;description?:string;close:()=>void;children:ReactNode;actions?:ReactNode;wide?:boolean;extra?:ReactNode;className?:string}){
  const {t}=useI18n()
  const heading=useId()
  const dialog=useRef<HTMLDialogElement>(null)
  useEffect(()=>{
    const el=dialog.current!
    el.showModal()
    const input=el.querySelector<HTMLElement>('[data-focus]')
    input?.focus()
    return ()=>{el.close()}
  },[])
  return <dialog className={'modal '+(wide?'wide ':'')+className} ref={dialog} aria-labelledby={heading} onCancel={e=>{e.preventDefault();close()}} onMouseDown={e=>{if(e.target===dialog.current){
    const rect=dialog.current.getBoundingClientRect()
    if(e.clientX<rect.left||e.clientX>rect.right||e.clientY<rect.top||e.clientY>rect.bottom) close()
  }}}>
    <header className="modal-head"><div className="modal-title">{extra}<div><h2 id={heading}>{title}</h2>{description&&<p>{description}</p>}</div></div><button className="icon-btn" aria-label={t("Close")} onClick={close}><X size={18}/></button></header>
    <div className="modal-body">{children}</div>
    {actions&&<footer className="modal-actions">{actions}</footer>}
  </dialog>
}
export function SearchBox({value,onChange,placeholder,focus=false}:{value:string;onChange:(s:string)=>void;placeholder:string;focus?:boolean}){
  const {t}=useI18n()
  return <label className="search"><Search size={16}/><input data-focus={focus?'':undefined} type="search" aria-label={placeholder} value={value} placeholder={placeholder} onChange={e=>onChange(e.target.value)}/>{value&&<button className="icon-btn sm" aria-label={t("Clear search")} onClick={()=>onChange('')}><X size={14}/></button>}</label>
}
export function CopyButton({text,label=false}:{text:string;label?:boolean}){
  const {t}=useI18n()
  const [ok,setOK]=useState(false)
  return <button className={label?'button light':'icon-btn sm'} title={ok?t('Copied'):t('Copy')} aria-label={ok?t('Copied'):t('Copy')} onClick={async()=>{if(await call('copy',{text})){setOK(true);setTimeout(()=>setOK(false),1500)}}}>{ok?<Check size={15}/>:<Copy size={15}/>}{label&&(ok?t('Copied'):t('Copy'))}</button>
}
export function MemberSelect({value,options,onChange,label,disabled=false}:{value:string;options:Member[];onChange:(id:string)=>void;label:string;disabled?:boolean}){
  const {t}=useI18n()
  const selected=options.find(o=>o.id===value)
  return <div className="select labelled" title={selected?.name}>
    {selected&&<Logo icon={selected.icon} name={selected.name} size={17}/>}
    <span className="cut">{selected?.name||t('Choose a participant')}</span>
    <ChevronDown size={14}/>
    <select value={selected?.id??''} disabled={disabled} aria-label={label} onChange={e=>onChange(e.target.value)}>
      <option value="" disabled>{t("Choose a participant")}</option>
      {options.map(o=><option key={o.id} value={o.id}>{o.name}</option>)}
    </select>
  </div>
}
export function Toggle({checked,onChange,label,disabled=false}:{checked:boolean;onChange:(b:boolean)=>void;label:string;disabled?:boolean}){
  return <button type="button" aria-label={label} aria-checked={checked} role="switch" className={'switch '+(checked?'on':'')} disabled={disabled} onClick={()=>onChange(!checked)}><i/></button>
}
export function AddButton({onClick,disabled=false}:{onClick:()=>void;disabled?:boolean}){
  const {t}=useI18n()
  return <button className="button add-provider" onClick={onClick} disabled={disabled} title={t("Add a provider (⇧⌘P)")}><Plus size={16}/>{t("Add provider")}</button>
}
export function FacePile({members,limit=5}:{members:Member[];limit?:number}){
  const {t}=useI18n()
  return <div className="face-pile">{members.slice(0,limit).map(w=><span className="face" key={w.id} title={w.name+' · '+(w.model==='CLI default'&&!w.defaultModel?t('Client default'):memberModel(w))}><Logo icon={w.icon} name={w.name} size={16}/></span>)}{members.length>limit&&<span className="face">+{members.length-limit}</span>}</div>
}
export function providerStatus(p:Provider) {
  if(p.agent)return p.installed?'Installed':'Not found'
  return p.checked?'Verified':'Not tested'
}
export function Confirm({title,body,action,danger,close,accept}:{title:string;body:string;action:string;danger?:boolean;close:()=>void;accept:()=>void}){
  const {t}=useI18n()
  return <Modal title={title} close={close} className="confirm" actions={<><button className="button light" onClick={close}>{t("Cancel")}</button><button className={'button '+(danger?'danger':'primary')} onClick={accept}>{action}</button></>}><p className="copy-text">{body}</p></Modal>
}
export function MemberTag({m}:{m:Member}) {return <span className="member-tag"><Logo icon={m.icon} name={m.name} size={16}/>{shortName(m.name)}</span>}
