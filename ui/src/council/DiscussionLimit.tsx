import {useEffect,useState} from 'react'
import {MessagesSquare,Timer,Minus,Plus} from 'lucide-react'
import {useI18n} from './i18n'
import {byTime,clockText,maxMinutes,maxRounds,roundChoices,roundLimit,timeChoices,timeLimit} from './discussion'
import type {Agenda} from './types'

export function DiscussionLimit({agenda,change}:{agenda:Agenda;change:(next:Partial<Agenda>)=>void}){
  const {t}=useI18n()
  const timed=byTime(agenda)
  const limit=timed?timeLimit(agenda):roundLimit(agenda)
  const max=timed?maxMinutes:maxRounds
  const choices=timed?timeChoices:roundChoices
  const [draft,edit]=useState(String(limit))
  const label=t(timed?'Minutes':'Round limit')
  useEffect(()=>edit(String(limit)),[limit,timed])
  function set(value:number){
    const n=Math.min(max,Math.max(1,Math.trunc(value)||limit))
    edit(String(n))
    change(timed?{durationMinutes:n}:{roundLimit:n})
  }
  return <div className="budget-controls">
    <div className="segments budget-mode" role="group" aria-label={t('Limit by')}>
      <button aria-pressed={!timed} onClick={()=>change({limitMode:'rounds'})}><MessagesSquare size={14}/>{t('Rounds')}</button>
      <button aria-pressed={timed} onClick={()=>change({limitMode:'time'})}><Timer size={14}/>{t('Time')}</button>
    </div>
    <div className="budget-picker">
      <div className="budget-stepper">
        <button aria-label={t('Decrease limit')} disabled={limit<=1} onClick={()=>set(limit-1)}><Minus size={14}/></button>
        <label>
          <input aria-label={label} title={t('Choose a value from 1 to {max}',{max})} value={draft} type="text"
            inputMode="numeric" maxLength={String(max).length} onFocus={e=>e.target.select()}
            onChange={e=>{const v=e.target.value;if(!/^\d*$/.test(v))return;edit(v);if(Number(v)>0&&Number(v)<=max)set(Number(v))}}
            onBlur={()=>set(Number(draft))} onKeyDown={e=>{
              if(e.key==='Enter')e.currentTarget.blur()
              if(e.key==='ArrowUp'||e.key==='ArrowDown'){e.preventDefault();set(limit+(e.key==='ArrowUp'?1:-1))}
            }}/>
          <span>{t(timed?'min':limit===1?'round':'rounds')}</span>
        </label>
        <button aria-label={t('Increase limit')} disabled={limit>=max} onClick={()=>set(limit+1)}><Plus size={14}/></button>
      </div>
      <div className="budget-presets" role="group" aria-label={t('Quick choices')}>
        {choices.map(n=><button key={n} aria-pressed={n===limit} aria-label={t(timed?'{count} minutes':'{count} rounds',{count:n})}
          onClick={()=>set(n)}>{n}</button>)}
      </div>
    </div>
  </div>
}

// Only the timer re-renders every second. It never starts or ends a turn.
export function FloorClock({end,total}:{end:number;total:number}){
  const {t}=useI18n()
  const [now,setNow]=useState(Date.now)
  useEffect(()=>{
    const tick=()=>setNow(Date.now())
    tick()
    const timer=setInterval(tick,500)
    document.addEventListener('visibilitychange',tick)
    return ()=>{clearInterval(timer);document.removeEventListener('visibilitychange',tick)}
  },[end])
  const remaining=Math.max(0,end-now)
  return <span role="timer" aria-label={t('Time remaining')} className={'floor-clock'+(remaining<=30000?' closing':'')}>
    <svg viewBox="0 0 32 32" aria-hidden="true">
      <circle cx="16" cy="16" r="13"/>
      <circle cx="16" cy="16" r="13" pathLength="100" strokeDasharray="100" strokeDashoffset={100*(1-Math.min(1,remaining/total))}/>
    </svg>
    <span><small>{t('Time remaining')}</small><b>{clockText(remaining)}</b></span>
  </span>
}
