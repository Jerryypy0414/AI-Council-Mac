import {useLayoutEffect,useSyncExternalStore} from 'react'

export const swatches=[
  ['Iris','#8c78ee'],['Azure','#337bdc'],['Lagoon','#008d87'],['Fern','#679446'],
  ['Apricot','#e47b35'],['Rose','#d95782']
] as const
export const finishes={
  pearl:{name:'Pearl',shell:'#fffaf1',edge:'#d3d8dc',metal:'#a2b0bd',roughness:.30},
  graphite:{name:'Graphite',shell:'#495263',edge:'#2e3745',metal:'#8794a6',roughness:.37},
  mist:{name:'Sea glass',shell:'#b0dbcf',edge:'#709e9a',metal:'#b6cecb',roughness:.31},
  champagne:{name:'Champagne',shell:'#f3d4b0',edge:'#ba8968',metal:'#e4bb87',roughness:.35}
} as const
export type Finish=keyof typeof finishes
export type Appearance='dark'|'light'|'system'
export type VisualPrefs={appearance?:Appearance;accent?:string;finish?:Finish}
export const initialLook={appearance:'dark',accent:swatches[0][1],finish:'pearl'} as const
const hex=/^#[a-f0-9]{6}$/i
export const colorValue=(value?:string)=>typeof value==='string'&&hex.test(value)?value.toLowerCase():initialLook.accent
export const modeValue=(value?:string):Appearance=>value==='system'||value==='light'?value:'dark'
export const finishValue=(value?:string):Finish=>value&&Object.hasOwn(finishes,value)?value as Finish:'pearl'
const rgb=(color:string)=>[1,3,5].map(index=>parseInt(color.slice(index,index+2),16))
function blend(base:string,target:string,amount:number){
  const b=rgb(target)
  return '#'+rgb(base).map((v,i)=>Math.round(v*(1-amount)+b[i]*amount).toString(16).padStart(2,'0')).join('')
}
function light(color:string) {
  const [r,g,b]=rgb(color).map(c=>c<=10.314?c/3294.6:((c/255+.055)/1.055)**2.4)
  return r*.2126+g*.7152+b*.0722
}
export function contrast(first:string,second:string) {
  const a=light(first),b=light(second)
  return (Math.max(a,b)+.05)/(Math.min(a,b)+.05)
}
// Preserve the selected hue. Adjust tone only as far as needed for small text,
// including white, near-black and bright yellow picked with the system chooser.
function readable(color:string,background:string,towards:string,ratio:number){
  if(contrast(color,background)>=ratio)return color
  let lo=0,hi=1
  for(let i=0;i<10;i++){
    const t=(lo+hi)/2
    if(contrast(blend(color,towards,t),background)>=ratio)hi=t
    else lo=t
  }
  return blend(color,towards,hi)
}
export function palette(input:string,day:boolean){
  const seed=colorValue(input)
  const target=day?'#100f24':'#ffffff'
  const label=day?'#ffffff':'#10121c'
  const text=readable(seed,day?'#e4e9f1':'#2c3041',target,day?5:5.3)
  const fill=readable(seed,label,target,day?5.25:7.45)
  return {
    '--seed':seed,'--accent':text,'--accent-strong':blend(text,target,.23),
    '--glow':fill,'--primary':fill,'--primary-end':blend(fill,target,.105),
    '--on-primary':label
  }
}
const systemDark=()=>window.matchMedia?.('(prefers-color-scheme: dark)')
const readDark=()=>systemDark()?.matches??true
const subscribe=(run:()=>void)=>{
  const media=systemDark()
  media?.addEventListener?.('change',run)
  return ()=>media?.removeEventListener?.('change',run)
}
export function useAppearance(prefs:VisualPrefs){
  const dark=useSyncExternalStore(subscribe,readDark,()=>true)
  const mode=modeValue(prefs.appearance)
  const day=mode==='system'?!dark:mode==='light'
  const accent=colorValue(prefs.accent)
  useLayoutEffect(()=>{
    const root=document.documentElement
    // Enable transitions only after the persisted palette has painted.
    const ready=window.requestAnimationFrame?.(()=>{root.dataset.lookReady='true'})
    return ()=>{if(ready!==undefined)window.cancelAnimationFrame?.(ready);delete root.dataset.lookReady}
  },[])
  useLayoutEffect(()=>{
    const root=document.documentElement
    root.dataset.theme=day?'light':'dark'
    for(const [name,value] of Object.entries(palette(accent,day)))root.style.setProperty(name,value)
  },[day,accent])
}
