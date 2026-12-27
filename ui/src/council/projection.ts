import type {Member} from './types'
export const pitch=Math.PI*.20
export const target=1.54
export const radius=3.12
export const seatScale=(count:number)=>Math.min(1,12.2/Math.max(count,1))
export const TAU=Math.PI*2
export const preference=[7,1,5,3,6,2,0,4]
export type Frame={w:number;h:number;lift?:number}
export function framing(width:number,height:number,wide=0){
  const aspect=Math.max(.01,width/Math.max(1,height))
  const close=Math.min(18,14*aspect,Math.max(11.25,7.88*aspect))
  const panorama=Math.min(18,14*aspect,Math.max(14.5,10.4*aspect))
  const w=close+(panorama-close)*wide,h=w/aspect
  // Tilt the film gate towards the windows. Leave space for the nearest chair
  // and never expose the edges of the architectural render.
  const lift=wide*Math.max(0,Math.min(.68,(14-h)/2,h/2-3.54))
  return {w,h,lift}
}
export function normalized(members:Member[]){
  const used=new Set<number>()
  return members.map(m=>{
    let slot=m.seat
    if(slot===undefined||slot<0||slot>=8||used.has(slot)){
      slot=preference.find(s=>!used.has(s))??used.size
    }
    used.add(slot)
    return {...m,seat:slot}
  })
}
export function angle(m:Member,index:number,count:number){
  return count<=8?(m.seat??preference[index])*TAU/8:(index+.5)*TAU/count
}
export function project(t:number,z:number,view:Frame){
  return {x:50+100*Math.sin(t)*radius/view.w,y:50-100*(Math.cos(t)*radius*Math.sin(pitch)+(z-target)*Math.cos(pitch)-(view.lift||0))/view.h}
}
export function nearestSpot(members:Member[],id:string,x:number,y:number,width:number,height:number,wide=0){
  const active=normalized(members)
  const taken=new Set(active.filter(m=>m.id!==id).map(m=>m.seat))
  const frame=framing(width,height,wide)
  const total=taken.size+1
  if(total>preference.length){
    const existing=active.findIndex(m=>m.id===id)
    if(Math.hypot((x/width-.5)*frame.w,(y/height-.54-frame.lift/frame.h)*frame.h)<1.07)return existing<0?total-1:existing
    const distance=(n:number)=>{
      const p=project((n+.5)*TAU/total,1.1,frame)
      return Math.hypot(x-p.x*width/100,y-p.y*height/100)
    }
    let best=0
    for(let i=1;i<total;i++)if(distance(i)<distance(best))best=i
    return best
  }
  const candidates=preference.filter(k=>!taken.has(k))
  if(!candidates.length)return active.find(m=>m.id===id)?.seat??members.length
  if(Math.hypot((x/width-.5)*frame.w,(y/height-.54-frame.lift/frame.h)*frame.h)<1.07)return active.find(m=>m.id===id)?.seat??candidates[0]
  const distance=(n:number)=>{
    const point=project(n*TAU/8,1.1,frame)
    return Math.hypot(x-point.x*width/100,y-point.y*height/100)
  }
  return candidates.sort((a,b)=>distance(a)-distance(b))[0]
}

// Position badges around the silhouette of the table. The underlying button
// also has a hit target at the actual head, so both remain draggable.
export function nameplate(t:number,view:Frame,count:number){
  const scale=seatScale(count)
  const head=project(t,1.72*scale+.5*(1-scale),view)
  const back=Math.cos(t)
  let {x,y}=project(t,2.55,view)
  let placement='above'
  if(count>6){
    placement='orbit'
    const center=50+((view.lift||0)+.18+.67*(1-scale))*100/view.h
    const height=Math.min(100*(3.47-.92*(1-scale))/view.h,center-7,93-center)
    const width=Math.min(40,100*(4.42-.48*(1-scale))/view.w)
    x=50+width*Math.sin(t)
    y=center-height*back
  }else if(Math.abs(back)<.3){
    placement='side'
    x=50+Math.min(37,100*4.8/view.w)*Math.sin(t)
    y=head.y-100*.04/view.h
  }else if(back<0&&(count>4||back<-.9)){
    placement='below'
    y=project(t,-.59,view).y
  }
  // CSS centers on this point. Keep corners and the window controls clear.
  y=Math.max(8,Math.min(93,y))
  return {x,y,placement,dx:head.x-x,dy:(head.y-y)*view.h/view.w}
}
