import {useEffect,useLayoutEffect,useRef,useState} from 'react'
import {Check,Monitor,Sun,Moon,RotateCcw,Palette,Bot} from 'lucide-react'
import {colorValue,finishValue,finishes,initialLook,modeValue,swatches} from './appearance'
import type {Finish,VisualPrefs} from './appearance'
import {useI18n} from './i18n'
import {portrait} from './studio'

const modes=[['light','Light',Sun],['dark','Dark',Moon],['system','System',Monitor]] as const
type Props={prefs:VisualPrefs;change:(next:VisualPrefs)=>void}

function Sample({finish,accent}:{finish:Finish;accent:string}){
  const canvas=useRef<HTMLCanvasElement>(null)
  const preview=useRef<ReturnType<typeof portrait>|null>(null)
  const [fallback,showIcon]=useState(false)
  useLayoutEffect(()=>{
    if(!canvas.current||!window.WebGL2RenderingContext){showIcon(true);return}
    try {preview.current=portrait(canvas.current)}
    catch {showIcon(true)}
    return ()=>{preview.current?.dispose();preview.current=null}
  },[])
  useLayoutEffect(()=>{preview.current?.draw(finish,accent)},[finish,accent])
  return <div className="finish-preview" aria-hidden="true">
    {fallback?<Bot size={86} fill={finishes[finish].shell}/>:<canvas ref={canvas}/>}
  </div>
}
function CustomColor({value,change}:{value:string;change:(color:string)=>void}){
  const {t}=useI18n()
  const [hex,setHex]=useState(value)
  const native=useRef<HTMLInputElement>(null)
  const changed=useRef(change)
  changed.current=change
  useEffect(()=>{setHex(value);if(native.current)native.current.value=value},[value])
  useEffect(()=>{
    const color=native.current!
    // A native color panel can send many input events. Commit the final color,
    // so scrubbing through the palette never repeatedly rewrites meeting history.
    const commit=()=>changed.current(colorValue(color.value))
    color.addEventListener('change',commit)
    return ()=>color.removeEventListener('change',commit)
  },[])
  const trimmed=hex.trim().replace(/^#/,'')
  const invalid=!/^[\da-f]{6}$/i.test(trimmed)
  function commit(){
    const next=invalid?value:colorValue('#'+trimmed)
    setHex(next)
    if(value!==next)change(next)
  }
  return <div className="custom-color">
    <label className="native-color" title={t('Choose a custom color')}><Palette size={15}/>
      <input ref={native} type="color" defaultValue={value} aria-label={t('Choose a custom color')} onInput={e=>setHex(e.currentTarget.value)}/>
    </label>
    <input className="hex" autoComplete="off" spellCheck="false" aria-label={t('Hex color')} maxLength={7}
      value={hex} onChange={e=>setHex(e.target.value)} onBlur={commit} onFocus={e=>e.target.select()}
      onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();e.currentTarget.blur()}if(e.key==='Escape'){e.preventDefault();setHex(value)}}}/>
  </div>
}
export function Personalization({prefs,change}:Props){
  const {t}=useI18n()
  const mode=modeValue(prefs.appearance)
  const color=colorValue(prefs.accent)
  const finish=finishValue(prefs.finish)
  const original=mode===initialLook.appearance&&color===initialLook.accent&&finish===initialLook.finish
  return <section className="customize" aria-labelledby="appearance-title">
    <h3 id="appearance-title" className="subhead">{t('Appearance')}
      <button className="text-btn" disabled={original} onClick={()=>change(initialLook)}><RotateCcw size={13}/>{t('Reset appearance')}</button>
    </h3>
    <div className="look-card list-card">
      <Sample finish={finish} accent={color}/>
      <div className="look-fields">
        <div className="look-row">
          <b>{t('Theme')}</b>
          <div className="segments modes" role="group" aria-label={t('Theme')}>
            {modes.map(([appearance,name,Icon])=><button key={appearance} aria-pressed={mode===appearance}
              title={appearance==='system'?t('Follow system'):t(name)} onClick={()=>change({appearance})}><Icon size={15}/>{t(name)}</button>)}
          </div>
        </div>
        <div className="look-row">
          <b>{t('Accent color')}</b>
          <div className="paint-choices" role="group" aria-label={t('Accent color')}>
            {swatches.map(([name,accent])=><button key={name} className="paint-dot" aria-label={t(name)} title={t(name)} aria-pressed={accent===color} onClick={()=>change({accent})}>
              <span style={{backgroundColor:accent}}>{accent===color&&<Check size={13} strokeWidth={3}/>}</span>
            </button>)}
            <CustomColor value={color} change={accent=>change({accent})}/>
          </div>
        </div>
        <div className="look-row">
          <b>{t('Robot finish')}</b>
          <div className="finish-choices" role="group" aria-label={t('Robot finish')}>
            {Object.entries(finishes).map(([key,item])=><button key={key} title={t(item.name)} aria-pressed={finish===key} onClick={()=>change({finish:key as Finish})}>
              <i style={{background:'linear-gradient(145deg,'+item.shell+' 40%,'+item.edge+')'}}/>{t(item.name)}
            </button>)}
          </div>
        </div>
      </div>
    </div>
  </section>
}
