import {useI18n} from './i18n'
import {useEffect,useState} from 'react'
import mark from './mark.svg?raw'
import './arrival.css'

// Animate the four vector folds independently. This is the local icon source,
// with no dynamic markup from providers or meeting content.
const emblem=mark.replaceAll('<g transform=', '<g class="facet" transform=')
const rays=Array.from({length:56},(_,i)=>({
  transform:'rotate('+(i*137.5078)+'deg) translateX('+(124+(((i*193)%137)/137)*226)+'px)',
  animationDelay:(i%11)*.032+'s',opacity:.18+(i%5)*.11
}))
const reduce=()=>!!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
export function Arrival({enabled}:{enabled:boolean}){
  const {t}=useI18n()
  const [epoch,replay]=useState(0)
  const [active,show]=useState(()=>enabled&&!reduce())
  useEffect(()=>{
    function open(){
      if(!enabled||reduce())return
      replay(v=>v+1)
      show(true)
    }
    window.addEventListener('council-reopen',open)
    return ()=>window.removeEventListener('council-reopen',open)
  },[enabled])
  useEffect(()=>{
    if(!active)return
    const stop=()=>show(false)
    const timer=window.setTimeout(stop,2210)
    window.addEventListener('keydown',stop,true)
    return ()=>{window.clearTimeout(timer);window.removeEventListener('keydown',stop,true)}
  },[active,epoch])
  if(!active||!enabled)return null
  return <button key={epoch} className="arrival" aria-label={t("Enter AI Council")} onClick={()=>show(false)}
      onAnimationEnd={e=>{if(e.animationName==='arrive-fade')show(false)}}>
    <span aria-hidden className="light-pool"/>
    <span aria-hidden className="signal-lines">{rays.map((style,i)=><i key={i} style={style}/>)}</span>
    <span aria-hidden className="emblem-orbit"><i/><i/><i/></span>
    <span aria-hidden className="emblem" dangerouslySetInnerHTML={{__html:emblem}}/>
    <span aria-hidden className="opening-name">AI Council</span>
  </button>
}
