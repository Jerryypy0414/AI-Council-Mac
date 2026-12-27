export type Paint=CanvasRenderingContext2D
export type Painter=(ctx:Paint,seconds:number)=>void
export const {cos,sin,PI,pow,sqrt}=Math
export const tau=PI*2
export const mix=(a:number,b:number,t:number)=>a+(b-a)*t
export const clamp=(n:number)=>Math.max(0,Math.min(1,n))
export const frac=(n:number)=>n-Math.floor(n)
export const seed=(n:number)=>frac(Math.sin(325.7*n+2.82)*43758.5453)
export const smooth=(n:number)=>{const t=clamp(n);return t*t*(3-2*t)}
export const ramp=(t:number,lo:number,hi:number)=>smooth((t-lo)/(hi-lo))
export function tone(a:number,b:number,t:number){
  const c=(s:number)=>Math.round(mix((a>>s)&255,(b>>s)&255,t))
  return 'rgb('+c(16)+','+c(8)+','+c(0)+')'
}
export function gradient(c:Paint,top:number,bottom:number,colors:string[]){
  const g=c.createLinearGradient(0,top,0,bottom)
  colors.forEach((col,i)=>g.addColorStop(i/(colors.length-1),col))
  return g
}
export function glow(c:Paint,x:number,y:number,r:number,col:string,h=r){
  c.save();c.translate(x,y);c.scale(1,h/r)
  const g=c.createRadialGradient(0,0,0,0,0,r)
  g.addColorStop(0,col);g.addColorStop(.32,col.slice(0,7)+'44');g.addColorStop(1,col.slice(0,7)+'00')
  c.fillStyle=g;c.fillRect(-r,-r,2*r,2*r);c.restore()
}
export function ellipse(c:Paint,x:number,y:number,rx:number,ry:number,color:string,spin=0) {
  c.fillStyle=color;c.beginPath();c.ellipse(x,y,rx,ry,spin,0,tau);c.fill()
}
export function line(c:Paint,x:number,y:number,xx:number,yy:number,ink:string|CanvasGradient,w:number){
  c.strokeStyle=ink;c.lineWidth=w;c.beginPath();c.moveTo(x,y);c.lineTo(xx,yy);c.stroke()
}
export function birds(c:Paint,t:number,x:number,y:number,count:number,ink:string){
  c.save()
  for(let i=0;i<count;i++){
    const u=t*5.9+i*1.8
    const dx=x+(i%2===0?-1:1)*i*9+3*cos(u*.11)
    const dy=y-i*4+2.5*sin(u*.24)+seed(i)*3
    const length=3.2+2*seed(i+35),height=.57*length*sin(u)
    c.lineWidth=.85;c.strokeStyle=ink;c.beginPath();c.moveTo(dx-length,dy+height)
    c.quadraticCurveTo(dx-length*.22,dy-1,dx,dy+.7)
    c.quadraticCurveTo(dx+length*.22,dy-1,dx+length,dy+height);c.stroke()
  }
  c.restore()
}
export function snow(c:Paint,t:number,w:number,h:number,n:number) {
  c.save()
  const opacity=c.globalAlpha
  for(let i=1;i<=n;i++){
    const depth=seed(i*4),speed=12+depth*36
    const phase=seed(i*4+1)*tau
    const y=frac(t*speed/h+seed(i*4+2))*h
    const x=frac(seed(i*4+3)+(t*speed*.34+sin(t*1.87+phase)*7+sin(t*.41)*13)/w)*w
    c.globalAlpha=opacity*clamp(.31+depth*.62+sin(t*2.2+phase)*.15)
    const r=.41+1.56*depth**3
    if(depth>.915)glow(c,x,y,5,'#e7f9ff66')
    ellipse(c,x,y,r,r*1.23,'#fbfeff',-.4)
  }
  c.restore()
}
export function stars(c:Paint,t:number,width:number,height:number,count:number){
  c.save()
  const strength=c.globalAlpha
  for(let i=0;i<count;i++){
    const x=width*seed(i*3+1),y=height*seed(i*3+2),r=.27+.71*seed(i*3)**6
    c.globalAlpha=strength*(.53+.36*cos(t*(.51+seed(i))+i))
    if(r>.75)glow(c,x,y,4,'#d2e3ff55')
    ellipse(c,x,y,r,r,'#e9f6ff')
  }
  c.restore()
}
