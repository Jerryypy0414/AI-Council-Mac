import {birds,clamp,cos,ellipse,frac,glow,gradient,line,mix,ramp,seed,sin,sqrt,stars,tau,tone} from './paint'
import type {Paint} from './paint'

function district(c:Paint,t:number,w:number,h:number,oak:boolean,dark:number){
  const palettes=oak?
    [[0x93bcd0,0x7b638e],[0x6c97b1,0x43365c],[0x497489,0x23223c]]:
    [[0x674579,0x50306b],[0x3d3259,0x242249],[0x1e223e,0x16142f]]
  for(let layer=0;layer<3;layer++){
    const [day,night]=palettes[layer]
    const shades=[tone(day,night,dark),tone(day+0x080808,night+0x090913,dark),tone(day-0x080808,night-0x05050c,dark)]
    let x=-15-layer*5
    for(let i=1;x<w;i++){
      const j=i+layer*41
      const width=Math.floor(10+seed(j+37)*(oak?19:24)+layer*5)
      const y=(oak?309-.445*x:177)+layer*31-seed(j+133)*(oak?36:46)-(.55*layer+1)*9*cos(i*.603)
      const wall=shades[j%3]
      c.fillStyle=wall;c.fillRect(x,y,width,h-y)
      if(seed(j+172)>.25){
        c.fillRect(x+width*.17,y-4,width*.53,4)
        c.fillRect(x+width*.34,y-14,1,11)
        if(dark>.26&&sin(t*2.32+j)>0)ellipse(c,x+width*.34,y-14,1,1,'#ff9797')
      }
      c.fillStyle='#1b153744';c.fillRect(x+.79*width,y,.21*width,h-y)
      c.fillStyle='#fffaf636';c.fillRect(x,y,width,1)
      if(layer>0){
        const factor=oak?5.9:5.12
        const base=oak?335-.445*x:h
        for(let row=0;row*factor<base-y-2;row++){
          const active=seed(row*1.74+j)
          if(active<.24)continue
          c.fillStyle=active>.84?'#ffb484':active>.66?'#ffe2ae':active>.48?'#d9e9ff':'#9dafff'
          for(let k=0;k*4.14<width*.748-3;k++){
            const id=row*7.63+k*153+j*351
            if(seed(id)>.46+.18*sin(t*.81+id))continue
            c.globalAlpha=mix(.33,.88,dark)*(.72+.28*sin(t*1.74+id))
            c.fillRect(x+2.68+k*4.14,y+3.72+row*factor,oak?2.46:1.95,oak?2.77:1.63)
          }
        }
        c.globalAlpha=1
        if(j%6===0&&dark>.36){
          c.fillStyle=j%12?'#987aff88':'#ff9c7188'
          c.fillRect(x+width*.775,y,1.25,h-y)
        }
      }
      x+=width+1+Math.floor(seed(j+21)*5)
    }
  }
}
export function studioDay(c:Paint,t:number){
  const a=tau*(t/37+.085)
  const sunset=clamp(.5-.52*cos(a)),night=ramp(sunset,.53,.98)
  const sky=gradient(c,20,302,[
    tone(toneNumber(0x6ba5d5,0xd87b76,sunset),0x242854,night),
    tone(toneNumber(0xffdfb8,0xff9860,sunset),0x806098,night),
    tone(0xfff1ca,0xc17889,sunset)])
  c.fillStyle=sky;c.fillRect(0,0,414,330)
  c.save();c.globalAlpha=night;stars(c,t,414,330,96);c.restore()
  const x=219+87*sin(a),y=247+32*sunset-.445*x
  glow(c,x,y,87,night>.8?'#ffe5c481':'#fff7c8e0')
  ellipse(c,x,y,19,19,'#fff7d3')
  for(let i=1;i<14;i++){
    const pt=frac(seed(i+140)+t*(.011+seed(i+14)*.011))*618-102
    const top=57+seed(i+90)*177
    c.globalAlpha=(1-.92*night)*.64
    glow(c,pt,top,76+seed(i+68)*67,'#fff7e9ad',4+seed(i+8)*9)
  }
  c.globalAlpha=1
  district(c,t,414,330,true,night)
  const flight=frac(t/23+.61)*566-69
  birds(c,t,flight,268-.445*flight+7*cos(a),7,'#263650cd')
  c.fillStyle=gradient(c,0,330,['#ffffee2d','#fff3ca3b','#ffd8aa26']);c.fillRect(0,0,414,330)
  c.save()
  c.globalAlpha=1-.86*night
  glow(c,x,y,142,'#ffdc97c5')
  c.restore()
}
function toneNumber(a:number,b:number,u:number){
  const channel=(s:number)=>Math.round(mix((a>>s)&255,(b>>s)&255,u))
  return channel(16)*65536+channel(8)*256+channel(0)
}

function firework(c:Paint,t:number,j:number){
  const start=j*2.84
  const a=t-start
  if(a<0||a>4.52)return
  const x=49+frac(.632*j+.215)*453,y=91+seed(j+104)*40
  const color=['#fca368','#9ddaff','#ff8db8','#ffdc81','#b7a0ff'][((j%5)+5)%5]
  c.save()
  if(a<1.17){
    const rise=254+(y-254)*(1-(1-a/1.17)**2)
    const dx=x+7*cos(a*4)-7*cos(4.68)
    line(c,dx,rise,dx+1,rise+35*(1-a/1.17),color,1.23)
    glow(c,dx,rise,7,'#fff3cfbf')
  }else{
    const u=a-1.17
    const shine=clamp(1-u*.32)
    c.globalCompositeOperation='lighter'
    c.globalAlpha=shine*.46+.42*Math.exp(-u*9)
    glow(c,x,y,75+52*u,color+'99')
    c.lineCap='round'
    for(let i=0;i<92;i++){
      // A spherical shell in ballistic flight with air drag, intermittent sparks and trails.
      const phase=i*2.399963+j,depth=2*(i+.5)/92-1
      const speed=sqrt(1-depth*depth)*(61+31*seed(i*53+j))
      const vx=cos(phase)*speed,vy=sin(phase)*speed
      const px=(q:number)=>x+vx*(1-Math.exp(-q*1.5))+q*6.1
      const py=(q:number)=>y+vy*(1-Math.exp(-q*1.5))+q*q*13
      const tail=Math.max(0,u-.17-.085*seed(i*4))
      c.globalAlpha=shine*(.6+.4*seed(i+j))*ramp(u,2.94,.8)*(.83+.17*sin(u*19+i))
      line(c,px(tail),py(tail),px(u),py(u),color,1.05)
      ellipse(c,px(u),py(u),.87,.87,'#fffadc')
    }
  }
  c.restore()
}
export function evening(c:Paint,t:number){
  const night=.5+.5*sin(t*.23)
  c.fillStyle=gradient(c,0,253,[tone(0x2d3271,0x061434,night),tone(0x87508c,0x2c2864,night),tone(0xf78780,0x87466b,night)])
  c.fillRect(0,0,552,282)
  stars(c,t,552,193,164)
  const x=285+141*sin(.086*t),y=61+28*cos(.086*t)
  glow(c,x,y,60,'#ffdda862');ellipse(c,x,y,14,14,'#ffeaca')
  const sun=t+1.61
  const j=Math.floor(sun/2.84)
  firework(c,sun,j-1);firework(c,sun,j)
  district(c,t,552,282,false,night)
  // A commuter train with warm windows vanishes behind the window mullions.
  const tram=frac(t/14+.28)*896-341
  c.fillStyle='#0c1630';c.fillRect(0,252,552,6)
  for(let car=0;car<6;car++){
    const left=tram+car*45
    c.fillStyle='#505578';c.fillRect(left,244,43,8)
    c.fillStyle='#ffdaad';for(let k=0;k<7;k++)c.fillRect(left+2+k*5.9,245.5,4.3,3)
    c.fillStyle='#ff8459';c.fillRect(left,250,43,.89)
  }
  glow(c,tram+270,248,15,'#ffd989ad',4)
  c.fillStyle=gradient(c,230,282,['#17132700','#120d2bbb']);c.fillRect(0,230,552,52)
}
