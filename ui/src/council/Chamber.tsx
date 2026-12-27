import {useI18n} from './i18n'
import {useContext,useEffect,useLayoutEffect,useRef,useState} from 'react'
import type {CSSProperties,PointerEvent as Press,RefObject} from 'react'
import {Armchair,Headset,MousePointer2,X} from 'lucide-react'
import {studio} from './studio'
import {angle,framing,nearestSpot,normalized,project,nameplate,TAU} from './projection'
import {Logo,Spin,vars} from './shared'
import {shortName} from './types'
import {seatLabel} from './standby'
import type {Seats} from './standby'
import type {Member} from './types'
import {RoomInterior,SelectRoom} from './Interiors'
import {RoomTheme} from './roomStyles'
type Float={m:Member;x:number;y:number;inside:boolean;seat:number;fromRoom:boolean}
type Source=(e:Press<HTMLElement>,m:Member,fromRoom:boolean)=>void
export function useFloorDrag(members:Member[],seat:(member:Member,slot:number)=>void,remove:(id:string)=>void){
  const area=useRef<HTMLDivElement>(null)
  const [floating,show]=useState<Float>()
  const wide=useRef(0)
  const latest=useRef({members,seat,remove})
  latest.current={members,seat,remove}
  const press=useRef<{id:number;m:Member;x:number;y:number;fromRoom:boolean;started:boolean;target:HTMLElement}|undefined>(undefined)
  const suppress=useRef(false)
  const start:Source=(ev,m,fromRoom)=>{
    if(ev.button!==0||press.current||!ev.isPrimary)return
    suppress.current=false
    press.current={id:ev.pointerId,m,x:ev.clientX,y:ev.clientY,fromRoom,started:false,target:ev.currentTarget}
  }
  // The roster accepts a pointer down as soon as it appears. Install the
  // window handlers in that same commit so the first drag cannot miss a move.
  useLayoutEffect(()=>{
    function cancel(){
      press.current=undefined
      show(undefined)
      document.body.classList.remove('arranging')
    }
    function key(e:KeyboardEvent){if(e.key==='Escape')cancel()}
    function handle(e:PointerEvent,end:boolean){
      const p=press.current
      if(!p||e.pointerId!==p.id)return
      // WebKit can miss pointerup when a release occurs outside the window
      // or an accessibility action synthesizes a click. Hover must never drag.
      if(!end&&e.pointerType==='mouse'&&!(e.buttons&1)){cancel();return}
      const x=e.clientX,y=e.clientY
      if(!p.started&&Math.hypot(x-p.x,y-p.y)>5){p.started=true;suppress.current=true;document.body.classList.add('arranging')
        if(!end&&p.target.isConnected&&p.target.hasPointerCapture?.(p.id)===false){
          try{p.target.setPointerCapture?.(p.id)}catch{/* Pointer left the window. */}
        }}
      if(!p.started||!area.current){
        if(end)cancel()
        return
      }
      e.preventDefault()
      const box=area.current.getBoundingClientRect()
      const inside=x>=box.left&&x<=box.right&&y>=box.top&&y<=box.bottom
      const {members,seat,remove}=latest.current
      const spot=nearestSpot(members,p.m.id,x-box.left,y-box.top,box.width,box.height,wide.current)
      if(!end){show({x,y,m:p.m,fromRoom:p.fromRoom,inside,seat:spot});return}
      if(inside)seat(p.m,spot)
      else if(p.fromRoom)remove(p.m.id)
      cancel()
    }
    const move=(e:PointerEvent)=>handle(e,false)
    const up=(e:PointerEvent)=>handle(e,true)
    const guard=(e:MouseEvent)=>{
      if(press.current)cancel()
      if(suppress.current&&e.detail!==0){suppress.current=false;e.preventDefault();e.stopImmediatePropagation()}
    }
    const clear=(e:PointerEvent)=>{
      if(!e.isPrimary||e.button!==0)return
      if(press.current)cancel()
      suppress.current=false
    }
    window.addEventListener('pointermove',move,{passive:false})
    window.addEventListener('pointerup',up)
    window.addEventListener('pointerdown',clear,true)
    window.addEventListener('pointercancel',cancel)
    window.addEventListener('click',guard,true)
    window.addEventListener('blur',cancel)
    window.addEventListener('keydown',key)
    return ()=>{
      document.body.classList.remove('arranging')
      window.removeEventListener('pointermove',move)
      window.removeEventListener('pointerup',up)
      window.removeEventListener('pointerdown',clear,true)
      window.removeEventListener('pointercancel',cancel)
      window.removeEventListener('click',guard,true)
      window.removeEventListener('blur',cancel)
      window.removeEventListener('keydown',key)
    }
  },[])
  return {area,start,floating,wide}
}
type ChamberProps={
  members:Member[];animated:boolean;focus?:(id:string)=>void;remove?:(id:string)=>void
  drag?:ReturnType<typeof useFloorDrag>;seats?:Seats;working?:string[]
  free?:boolean;scenery?:boolean;concluding?:boolean;started?:number
}
const none:string[]=[]
export function Chamber({members,animated,focus,remove,drag,seats={},working=none,free=false,scenery=true,concluding=false,started}:ChamberProps){
  const {t}=useI18n()
  const {room,finish}=useContext(RoomTheme)
  const canvas=useRef<HTMLCanvasElement>(null)
  const plain=useRef<HTMLDivElement>(null)
  const area:RefObject<HTMLDivElement|null>=drag?.area||plain
  const scene=useRef<ReturnType<typeof studio>|null>(null)
  const [flat,backup]=useState(false)
  const [size,resize]=useState({w:13,h:7.88,lift:0})
  const [reduce,setReduce]=useState(()=>!!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)
  const framingAmount=useRef(free?1:0)
  const syncLayout=useRef<()=>void>(()=>{})
  const dragFrame=drag?.wide
  const showScenery=free&&scenery&&!reduce
  useEffect(()=>{
    const media=window.matchMedia?.('(prefers-reduced-motion: reduce)')
    const update=()=>setReduce(!!media?.matches)
    media?.addEventListener?.('change',update)
    return ()=>media?.removeEventListener?.('change',update)
  },[])
  const people=normalized(members)
  const present=useRef({people,animated,working,free})
  present.current={people,animated:animated&&!reduce,working,free}
  const keys=people.map(m=>m.id+'_'+m.seat).join('/')+'#'+working.join('/')
  useLayoutEffect(()=>{
    const el=area.current!
    const ctx=canvas.current!
    const fail=()=>backup(true)
    ctx.addEventListener('webglcontextlost',fail)
    try{
      scene.current=studio(ctx)
    }catch{backup(true)}
    const layout=()=>{
      if(!el.clientWidth||!el.clientHeight)return
      const amount=framingAmount.current
      if(dragFrame)dragFrame.current=amount
      resize(framing(el.clientWidth,el.clientHeight,amount))
      scene.current?.resize(el.clientWidth,el.clientHeight,amount)
    }
    syncLayout.current=layout
    const observe=new ResizeObserver(layout)
    observe.observe(el);layout()
    return ()=>{
      observe.disconnect()
      ctx.removeEventListener('webglcontextlost',fail)
      scene.current?.dispose();scene.current=null
    }
  },[])
  useLayoutEffect(()=>{
    const from=framingAmount.current,to=free?1:0
    if(from===to)return
    const start=performance.now()
    let raf=0
    function move(time:number){
      const progress=reduce||!scenery?1:Math.min(1,Math.max(0,(time-start)/750))
      framingAmount.current=from+(to-from)*progress*progress*(3-2*progress)
      syncLayout.current()
      if(progress<1)raf=requestAnimationFrame(move)
    }
    move(start)
    return ()=>cancelAnimationFrame(raf)
  },[free,scenery,reduce])
  useLayoutEffect(()=>{const p=present.current;scene.current?.update(p.people,p.animated,p.working,p.free)},[keys,animated,free,reduce])
  useLayoutEffect(()=>{scene.current?.illuminate?.(room,finish)},[room,finish,keys])
  const f=drag?.floating
  const proposed=people.length+(f&&!people.some(m=>m.id===f.m.id)?1:0)
  const landing=f?.inside&&project(proposed>8?(f.seat+.5)*TAU/proposed:f.seat*TAU/8,.95,size)
  const slim=people.length>6
  const dense=people.length>14
  return <div ref={area} aria-label={t("Roundtable meeting room")} className={'office '+(free?'panorama ':'')+(showScenery?'scenic ':'')+(concluding&&free?'concluding ':'')+(f?.inside?'accepting ':'')+(slim?'compact-seats ':'')+(dense?'dense-seats ':'')+(flat?'fallback ':'')+(drag?'editable':'live-room')}
    >
    <RoomInterior width={size.w} height={size.h} lift={size.lift} animated={animated&&!reduce} scenic={showScenery} started={started}/>
    <canvas ref={canvas} aria-hidden/>
    <div className="office-bar"><SelectRoom scenic={showScenery}/></div>
    {drag&&!people.length&&!f&&<div className="empty-guide"><MousePointer2 size={14}/>{t('Click or drag a participant to the table.')}</div>}
    {people.map((m,i)=>{
      const theta=angle(m,i,people.length),at=nameplate(theta,size,people.length),work=working.includes(m.id)
      const pending=seats[m.id]==='starting'
      const executive=m.agent&&m.files!==false
      const status=work?t('Working'):m.agent?t(seatLabel(seats[m.id])):t('Discussion only')
      const nearTop=at.y<14
      return <div key={m.id} style={{...vars(m.icon),left:at.x+'%',top:at.y+'%',zIndex:Math.floor(at.y)+1,'--dx':at.dx+'cqw','--dy':at.dy+'cqw'} as CSSProperties} className={'guest '+at.placement+' '+(executive?'agent-seat ':'model-seat ')+(work?'working ':'')+(nearTop?'near-top ':'')+(f?.fromRoom&&f.m.id===m.id?'source ':'')}>
        <button className="grab-seat" aria-label={t('{name} details',{name:m.name})} title={[m.name,m.model==='CLI default'?m.defaultModel||t('Client default'):m.model,executive?t('Agent'):t('Discussion only'),status].filter((v,i,a)=>a.indexOf(v)===i).join(' · ')+(drag?' · '+t('Drag to move or remove'):'')}
          disabled={!drag&&!focus} onClick={()=>focus?.(m.id)}
          onPointerDown={e=>drag?.start(e,m,true)}>
          {flat&&<span className="static-chair"><Armchair size={43}/><Logo icon={m.icon} name={m.name} size={29}/></span>}
          <span className="guest-badge">{flat&&executive&&<Headset size={12} className="seat-headset"/>}<Logo icon={m.icon} size={16} name={m.name}/><span className="cut">{shortName(m.name)}</span>{work&&free?<span aria-hidden className="speaking-wave"><i/><i/><i/><i/></span>:(pending||work)&&<Spin/>}</span>
        </button>
        {remove&&<button className="kick" aria-label={t('Remove {name} from meeting',{name:m.name})} title={t("Remove from meeting")} onClick={()=>remove(m.id)}><X size={12}/></button>}
      </div>
    })}
    {f&&<>
      {landing&&<div className="seat-marker" style={{left:landing.x+'%',top:landing.y+'%'}}><Armchair size={22}/></div>}
      <div className="drag-tip">{f.inside?(f.fromRoom?t('Move seat'):t('Release to join')):f.fromRoom?t('Release to remove'):t('Drop anywhere in the room')}</div>
    </>}
    {f&&<div className="floating-person" style={{...vars(f.m.icon),left:f.x,top:f.y}}><Logo icon={f.m.icon} size={24} name={f.m.name}/><b>{f.m.name}</b>{f.m.agent&&<Headset size={14} className="seat-headset"/>}</div>}
  </div>
}
