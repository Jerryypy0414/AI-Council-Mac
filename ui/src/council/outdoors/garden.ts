import {cos,ellipse,frac,glow,PI,ramp,seed,sin,snow,tau} from './paint'
import type {Paint,Painter} from './paint'

export const seasons=['spring','summer','autumn','winter'] as const
export function gardenSeason(t:number){
  const phase=frac(t/32)*4
  const from=Math.floor(phase)
  return {from,to:(from+1)%4,blend:ramp(frac(phase),.56,1)}
}
function canopy(c:Paint,t:number,autumn:boolean){
  const colors=autumn?['#ffcc4f','#f87723','#c63910','#f1a428']:['#f4a0ab','#ffd9dd','#fff7fc','#f98fa5']
  for(let i=1;i<=53;i++){
    const depth=seed(i),phase=tau*seed(i+54)
    const age=frac(t*(.095+.097*depth)+seed(i+110))
    const twist=phase+t*(1.06+depth*1.85)
    // Wind and tumble vary with depth. Petals begin at a branch, not at the lintel.
    const x=175+114*(seed(i+170)-.5)+age*(-129+seed(i+313)*160)+12*sin(t*1.27+phase+age*2)
    const y=108+62*seed(i+311)+age*181+sin(phase+4*t)*2
    const r=.78+depth*1.98
    c.save()
    c.globalAlpha*=ramp(age,0,.15)*ramp(age,1,.72)*(.5+depth*.5)
    c.translate(x,y);c.rotate(twist);c.scale(r*(.18+.82*Math.abs(cos(twist*.83))),r)
    c.fillStyle=colors[i%4];c.beginPath()
    if(autumn){
      for(let k=0;k<10;k++){
        const a=k*PI*.2-.5*PI,size=k%2?.41:1.33
        c.lineTo(size*cos(a),size*sin(a))
      }
      c.closePath()
    }else{
      c.moveTo(0,1.4);c.bezierCurveTo(-1.6,.05,-.93,-1.6,-.05,-.92)
      c.bezierCurveTo(.83,-1.51,1.18,.48,0,1.4)
    }
    c.fill();c.restore()
  }
}
function summer(c:Paint,t:number){
  for(let i=1;i<36;i++){
    const x=18+seed(i)*253+7*sin(t*.63+i*1.2),y=182+seed(i+41)*91+11*cos(t*.78+i)
    c.save();c.globalAlpha*=.18+.81*(.5+.5*sin(i+t*2.3))**2
    glow(c,x,y,7,'#e2fc7599');ellipse(c,x,y,1.14,1.14,'#fdffd1');c.restore()
  }
  for(let i=0;i<3;i++){
    const x=135+82*sin(t*.37+i*2.02),y=189+23*cos(t*.86+i)+9*sin(t*1.7+i)
    c.save();c.translate(x,y);c.rotate(.43*sin(t*1.61+i));c.scale(.27+Math.abs(sin(t*10+i))*.79,1)
    for(const side of [-1,1]){
      ellipse(c,side*2.6,-1.3,2.04,3.65,'#fff2b4',side*.75)
      ellipse(c,side*1.74,1.62,1.31,1.84,'#f6a84e',side*-.32)
    }
    c.restore()
  }
}
export function garden(images:HTMLImageElement[]):Painter{
  return (c,t)=>{
    const {from,to,blend}=gardenSeason(t)
    c.drawImage(images[from],0,0,300,324)
    if(blend>0){
      c.globalAlpha=blend;c.drawImage(images[to],0,0,300,324);c.globalAlpha=1
    }
    for(const [k,alpha] of [[from,1-blend],[to,blend]]){
      if(alpha<.01)continue
      c.save();c.globalAlpha=alpha
      const sun=['#ffb88166','#edffb966','#ffaa4677','#bbdfff99'][k]
      glow(c,247,69,48+sin(t)*4,sun)
      if(k===1)summer(c,t)
      else if(k===3)snow(c,t,300,324,118)
      else canopy(c,t,k===2)
      c.restore()
    }
    glow(c,78,243,22+2.5*sin(t*2),'#ffbd5080')
  }
}
