import {Vista} from './outdoors/Vista'
import {useI18n} from './i18n'
import {memo,useContext,useEffect,useState} from 'react'
import {Check,ChevronDown,GalleryHorizontalEnd,PanelsTopLeft} from 'lucide-react'
import {Modal} from './shared'
import {interiors,roomPhoto,RoomTheme} from './roomStyles'
import type {RoomId} from './roomStyles'

const scenicDescription:Record<RoomId,string>={
  oak:'City sunrise to sunset',
  sakura:'Four seasons under the cherry tree',
  riviera:'Sailboats on a shimmering sea',
  alpine:'Aurora over snowy peaks',
  nocturne:'Fireworks above the night train',
  orbit:'Interstellar flight past ringed planets'
}

export function SelectRoom({scenic=false}:{scenic?:boolean}){
  const {t}=useI18n()
  const {room,choose}=useContext(RoomTheme)
  const [open,show]=useState(false)
  return <>
    <button className="occupancy room-swatch" title={t("Change room")} aria-label={t('Change room')+' · '+t(room.name)} onClick={()=>show(true)}>
      <PanelsTopLeft size={15}/>{t(room.name)}<ChevronDown size={13}/>
    </button>
    {open&&<Modal title={t("Meeting rooms")} description={t("Choose a room for this Mac. Your participants and meeting stay in place.")}
      close={()=>show(false)} className="room-picker" extra={<span className="brand-tile lilac"><GalleryHorizontalEnd size={21}/></span>}>
        <div className="room-grid">
          {interiors.map(option=><button key={option.id} className="room-option" aria-pressed={option.id===room.id}
            aria-label={t(option.name)} onClick={()=>{choose(option.id);show(false)}}>
            <span className="room-preview"><img alt="" draggable={false} src={roomPhoto(option)}/>
            {option.id===room.id&&<span className="room-selected"><Check size={14} strokeWidth={3}/></span>}</span>
            <strong>{t(option.name)}</strong><small>{t(scenic?scenicDescription[option.id]:option.description)}</small>
          </button>)}
        </div>
    </Modal>}
  </>
}

// The scene, the clip paths for the window and the live camera share the same
// 18 by 14 composition. Effects stay behind the agents even when resized.
const shimmer=(i:number)=>((Math.sin(i*17.31+1)*2303.76)%1+1)%1
const Weather=memo(function Weather({id}:{id:RoomId}){
  const n={sakura:14,alpine:60,riviera:14,orbit:21,nocturne:21,oak:14}[id]
  const fall=id==='sakura'||id==='alpine'
  return <div className={'weather weather-'+id}>
    <div className="beyond-window">
      {Array.from({length:n},(_,i)=>{
        const x=shimmer(i)*100,y=shimmer(i+38)*100
        const duration=(fall?4.1:2.3)+shimmer(i+107)*4
        return <i key={i} style={{left:x+'%',top:fall?'-2%':y+'%',animationDelay:-shimmer(i+90)*duration+'s',animationDuration:duration+'s',opacity:.24+shimmer(i+5)*.66}}/>
      })}
    </div>
    {id==='alpine'&&<span className="firelight"/>}
    {id==='orbit'&&<span className="meteor"/>}
  </div>
})

export function RoomInterior({width,height,lift,animated,scenic,started}:{width:number;height:number;lift:number;animated:boolean;scenic:boolean;started?:number}){
  const {room}=useContext(RoomTheme)
  const [base,setBase]=useState(room)
  useEffect(()=>{
    if(room.id===base.id)return
    const timer=window.setTimeout(()=>setBase(room),animated?520:0)
    return ()=>window.clearTimeout(timer)
  },[room,base,animated])
  return <div aria-hidden className="interior-wrap" style={{top:50+100*lift/height+'%',width:1800/width+'%',height:1400/height+'%'}}>
    <img className="interior-image" alt="" draggable={false} src={roomPhoto(base)}/>
    {room.id!==base.id&&<img key={room.id} className="interior-image arriving" alt="" draggable={false} src={roomPhoto(room)}/>}
    {scenic?(room.id===base.id&&<Vista key={room.id} room={room.id} started={started}/>):animated&&<Weather id={room.id}/>}
  </div>
}
