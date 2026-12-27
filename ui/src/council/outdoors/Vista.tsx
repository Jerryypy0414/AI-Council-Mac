import {memo,useEffect,useRef} from 'react'
import type {RoomId} from '../roomStyles'
import {evening,studioDay} from './city'
import {garden,gardenSeason,seasons} from './garden'
import {alpine,riviera} from './landscapes'
import {orbit,starscape} from './orbit'
import {sin,cos,tau,tone} from './paint'
import type {Painter} from './paint'

// Coordinates in the orthographic master render. Mirrors Tools/vista.py.
export const bounds:Record<RoomId,readonly [number,number,number,number]>={
  oak:[96,60,414,330],sakura:[54,114,300,324],riviera:[0,48,540,414],
  alpine:[0,0,540,450],nocturne:[264,0,552,282],orbit:[204,108,672,174]
}
type Screen={paint:(seconds:number)=>void;dispose:()=>void}
function image(src:string){
  return new Promise<HTMLImageElement>((resolve,reject)=>{
    const img=new Image()
    img.onload=()=>resolve(img)
    img.onerror=reject
    img.src=src
  })
}
function reflectedLight(id:RoomId,t:number){
  switch(id){
    case 'sakura':{
      const {from,to,blend}=gardenSeason(t)
      const colors=[0xff8eaa,0x97ec77,0xff9b30,0x81b7ff]
      return tone(colors[from],colors[to],blend)
    }
    case 'oak':return tone(0xffcd80,0x704ca8,.5-.5*cos(tau*(t/37+.085)))
    case 'riviera':return tone(0x51d6fc,0xff7a43,.5-.5*cos(tau*t/42))
    case 'alpine':return tone(0x68e4c5,0x757bff,.5+.5*sin(t*.45))
    case 'nocturne':return tone(0x913cff,0xf29066,.5+.5*sin(t*1.1))
    case 'orbit':return tone(0x5486ff,0xff9850,.5-.5*cos(t*tau/24))
  }
}
function panel(w:number,h:number){
  const el=document.createElement('canvas')
  el.width=w*2;el.height=h*2
  return el
}
export const Vista=memo(function Vista({room,started}:{room:RoomId;started?:number}){
  const host=useRef<HTMLDivElement>(null)
  const rim=useRef<HTMLSpanElement>(null)
  const [x,y,w,h]=bounds[room]
  const mask='./vistas/'+room+'.png'
  useEffect(()=>{
    const box=host.current!,light=rim.current!
    let closed=false,visible=true,frame=0,last=-Infinity
    let screen:Screen|undefined
    const origin=started??Date.now()
    const draw=(now:number)=>{
      frame=0
      if(closed||!visible||document.hidden||!screen)return
      if(now-last>=1000/30-1){
        last=now
        const seconds=Math.max(0,(Date.now()-origin)*.001)
        screen.paint(seconds)
        light.style.setProperty('--spill',reflectedLight(room,seconds))
      }
      frame=requestAnimationFrame(draw)
    }
    const sync=()=>{
      if(frame)cancelAnimationFrame(frame)
      frame=0
      if(!closed&&visible&&!document.hidden&&screen)frame=requestAnimationFrame(draw)
    }
    const observer=typeof IntersectionObserver==='function'?new IntersectionObserver(entries=>{
      visible=entries.some(entry=>entry.isIntersecting);sync()
    }):undefined
    observer?.observe(box)
    document.addEventListener('visibilitychange',sync)
    async function begin(){
      const [matte,images]=await Promise.all([
        image(mask),room==='sakura'?Promise.all(seasons.map(s=>image('./vistas/sakura-'+s+'.jpg'))):Promise.resolve([])
      ])
      if(closed)return
      const painters:Record<RoomId,Painter>={oak:studioDay,nocturne:evening,alpine,riviera,orbit,sakura:garden(images)}
      const canvas=panel(w,h)
      const ctx=canvas.getContext('2d')
      if(!ctx)return
      ctx.scale(2,2)
      box.replaceChildren(canvas)
      // The local file origin in WKWebView can block external CSS mask URLs.
      // Composite with the decoded matte directly to preserve subpixel occlusion.
      const glass=room==='orbit'?panel(w,h):undefined
      const flight=glass?starscape(glass):undefined
      let accelerated=!!flight
      const fallBack=()=>{accelerated=false}
      glass?.addEventListener('webglcontextlost',fallBack,{once:true})
      screen={
        paint(t){
          ctx.clearRect(0,0,w,h)
          ctx.save()
          if(accelerated&&flight&&glass){
            flight.paint(t)
            ctx.drawImage(glass,0,0,w,h)
          }else painters[room](ctx,t)
          ctx.restore()
          ctx.globalCompositeOperation='destination-in'
          ctx.drawImage(matte,0,0,w,h)
          ctx.globalCompositeOperation='source-over'
        },
        dispose(){
          glass?.removeEventListener('webglcontextlost',fallBack)
          flight?.dispose()
        }
      }
      box.classList.add('lit');light.classList.add('lit')
      sync()
    }
    // If a resource is unavailable the original complete room stays visible.
    void begin().catch(()=>{})
    return ()=>{
      closed=true;observer?.disconnect();document.removeEventListener('visibilitychange',sync)
      if(frame)cancelAnimationFrame(frame)
      screen?.dispose();box.replaceChildren()
      box.classList.remove('lit');light.classList.remove('lit')
    }
  },[room,mask,w,h,started])
  return <>
    <div ref={host} className={'vista vista-'+room} style={{
      left:100*x/1080+'%',top:100*y/840+'%',width:100*w/1080+'%',height:100*h/840+'%'
    }}/>
    <span className={'vista-spill spill-'+room} ref={rim}/>
    {room==='alpine'&&<span className="firelight"/>}
  </>
})
