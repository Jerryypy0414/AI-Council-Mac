import {birds,cos,ellipse,frac,glow,gradient,line,seed,sin,snow,stars,tau,tone} from './paint'
import type {Paint} from './paint'

function sail(c:Paint,t:number,x:number,y:number,size:number,port:boolean,flag:string){
  c.save();c.translate(x,y+sin(t*2.1)*1.44);c.scale(port?-size:size,size)
  c.fillStyle='#e2fffcaa'
  for(let i=0;i<44;i++){
    const u=frac(t*.47+seed(i+100))
    c.globalAlpha=.75*(1-u)
    c.fillRect(-15-43*u,(2.9+5*u)*sin(i*6.83),1+seed(i*4)*7,.59+seed(i*12))
  }
  for(let j=0;j<11;j++){
    c.fillStyle='#fffbdb';c.globalAlpha=.43-j*.025
    c.fillRect(-12+4*sin(t*3+j),j*1.85+4,21-j*1.67,.8)
  }
  c.globalAlpha=1;c.rotate(.058*sin(t*1.7+x*.01))
  line(c,0,0,-1,-49,'#485369',1.03)
  line(c,-1,-46,22,0,'#697a85',.42)
  c.beginPath();c.moveTo(-2,-46);c.quadraticCurveTo(-8,-20,-18,-6);c.lineTo(-2,-8);c.closePath()
  c.fillStyle=gradient(c,-46,-7,['#fffde6','#ffffff','#e1effc']);c.fill()
  c.beginPath();c.moveTo(.64,-41);c.quadraticCurveTo(16,-19,20,-6);c.lineTo(.64,-9);c.closePath()
  c.fillStyle=gradient(c,-41,-6,['#fffef8','#fff8d1','#ffe8b3']);c.fill()
  for(let j=0;j<3;j++)line(c,-2,-16-j*6,-12+j*2.3,-15-j*6,'#bddbe7',.55)
  c.fillStyle=flag;c.beginPath();c.moveTo(-1,-49);c.lineTo(-11,-47+sin(t*6));c.lineTo(-1,-45);c.fill()
  c.fillStyle='#fff5d6';c.fillRect(-11,-4,18,4)
  c.fillStyle='#384959';c.fillRect(-10,-3.52,15,1.9)
  c.beginPath();c.moveTo(-20,-2);c.lineTo(24,-3);c.lineTo(16,2);c.lineTo(-16,2);c.closePath();c.fill()
  line(c,-18,-.8,22,-2.11,'#fff9ed',2.53)
  line(c,-16,1,17,1,flag,1.21)
  c.restore()
}
export function riviera(c:Paint,t:number){
  const evening=.5-.5*cos(t*tau/42)
  const sx=277+108*sin(t*.113+.3),sy=118+51*evening-28*sin(t*.113+.3)
  c.fillStyle=gradient(c,0,200,[tone(0x489edd,0x5854a2,evening),tone(0x80d3ee,0xf89786,evening),tone(0xfff2cf,0xffcf87,evening)])
  c.fillRect(0,0,540,414)
  for(let i=0;i<11;i++){
    const x=frac(seed(i+18)+t*(.006+.009*seed(i+151)))*860-160
    const y=69+seed(i+123)*104
    glow(c,x,y,106,'#fffdf590',4+11*seed(i+87))
  }
  glow(c,sx,sy,103,'#ffe6a9d9');ellipse(c,sx,sy,21,21,'#fffce3')
  const horizon=190
  // A distant cape and the softer ridge behind it.
  for(let layer=0;layer<2;layer++){
    c.beginPath();c.moveTo(0,horizon)
    for(let x=0;x<=541;x+=1.5){
      const h=(22*sin(x*.014+layer*3.4)+5*sin(x*.068+layer)+4*sin(x*.115))*(.45+layer*.25)
      c.lineTo(x,183+3*layer-h+seed(x*4)*1.88)
    }
    c.lineTo(540,horizon);c.closePath()
    c.fillStyle=layer?tone(0x75aeb7,0xb28286,evening):tone(0x9ccaca,0xdbaba3,evening)
    c.fill()
  }
  c.fillStyle=gradient(c,horizon,405,[tone(0x6abbda,0xdba2a7,evening),tone(0x187faf,0x546997,evening),tone(0x43c6cc,0x404d7a,evening),tone(0x91e6d1,0x386578,evening)])
  c.fillRect(0,horizon,540,414-horizon)
  line(c,0,horizon,540,horizon,'#fff9cb',1.1)
  c.save()
  for(let i=0;i<689;i++){
    const depth=seed(i*3+7)**2
    const v=seed(i+20)*tau
    const y=horizon+depth*206+1.3*depth*sin(v+t*1.37)
    const x=frac(seed(i*3)+t*.0038*(.33+depth))*566-21
    const length=2+depth*11+seed(i+140)*7
    c.globalAlpha=.17+.13*sin(v+t*1.7)
    line(c,x,y,x+length,y+cos(t+v)*depth,i%4?'#d4fffb':'#064467',.43+depth*1.32)
  }
  for(let i=0;i<126;i++){
    const depth=seed(i*13+80)**2
    const y=horizon+depth*138
    const x=sx-depth*89+(seed(i*31)-.5)*(41+106*depth)+sin(t*1.45+i)*3
    c.globalAlpha=.41+.38*sin(t*(1.7+seed(i+66))+i*17)
    line(c,x,y,x+3+seed(i)*13,y,'#fffad7',.57+depth)
  }
  c.restore()
  sail(c,t*.84,514-frac(t/32+.48)*571,215,.59,true,'#2a80ba')
  sail(c,t,514-frac(t/29+.62)*597,263,1.26,true,'#d56338')
  sail(c,t*.91,frac(t/39+.99)*594-55,294,.86,false,'#157aa0')
  birds(c,t,frac(t/26+.43)*650-51,171-16*sin(t*.47),5,'#345877eb')
  birds(c,t,460-frac(t/21+.58)*590,224+11*sin(t*.37),3,'#ffffefff')
  glow(c,sx,sy,96,'#fff3bb6e')
}

function aurora(c:Paint,t:number){
  c.save();c.globalCompositeOperation='lighter'
  for(let k=0;k<3;k++){
    // The lower curtain folds in the wind. Thin rays stretch away from it.
    const curve=(x:number)=>299-.422*x+15*k+17*sin(x*.015+t*.36+k)+7*cos(x*.034-t*.55+k)
    const ink=k===0?'#8f7dff':k===1?'#45f6cf':'#6adaff'
    for(let x=-4;x<=547;x+=2){
      const y=curve(x)
      const height=51+16*sin(x*.061+.47*t)+12*seed(x)
      c.globalAlpha=(.41+.16*sin(x*.087+t*.63+k)+.16*cos(x*.018-t*.61))*(.63+.44*seed(x))*(k===1?1:.72)
      const ray=c.createLinearGradient(x,y-height,x,y+9)
      ray.addColorStop(0,ink+'00');ray.addColorStop(.61,ink+'83');ray.addColorStop(.85,ink);ray.addColorStop(1,ink+'00')
      line(c,x-7,y-height,x,y+9,ray,2.22)
    }
  }
  c.restore()
}
function ridge(c:Paint,x:number,y:number,r:number,shade:string,light:string){
  c.save();c.translate(x,y);c.scale(r,r)
  c.beginPath();c.moveTo(-98,95);c.lineTo(-36,46);c.lineTo(-22,36);c.lineTo(0,0)
  c.lineTo(39,34);c.lineTo(46,36);c.lineTo(84,82);c.lineTo(100,145);c.lineTo(-99,145)
  c.fillStyle=shade;c.fill()
  c.fillStyle=light;c.beginPath();c.moveTo(-79,79);c.lineTo(-24,36);c.lineTo(0,0);c.lineTo(39,34)
  c.lineTo(19,24);c.lineTo(26,38);c.lineTo(3,13);c.lineTo(14,29);c.lineTo(0,17)
  c.lineTo(-5,30);c.lineTo(-6,24);c.lineTo(-35,62);c.lineTo(-21,37);c.lineTo(-44,61);c.lineTo(-41,52)
  c.fill()
  c.fillStyle='#7199c77a';c.beginPath();c.moveTo(-22,36);c.lineTo(0,0);c.lineTo(-7,25)
  c.lineTo(-19,41);c.lineTo(-16,34);c.lineTo(-67,84);c.fill();c.restore()
}
function fir(c:Paint,x:number,y:number,height:number,ink:string){
  c.save();c.translate(x,y);c.scale(height,height)
  c.fillStyle=ink
  c.fillRect(-.024,-1,.048,1.24)
  for(let j=0;j<3;j++){
    const h=-1+j*.22,r=.139+j*.044
    c.beginPath();c.moveTo(0,h);c.lineTo(-r,h+.5);c.lineTo(0,h+.45);c.lineTo(r,h+.51);c.fill()
    c.fillStyle='#aec8e392';c.beginPath();c.moveTo(0,h);c.lineTo(-r,h+.5);c.lineTo(-.04,h+.33);c.fill()
    c.fillStyle=ink
  }
  c.restore()
}
export function alpine(c:Paint,t:number){
  const sky=c.createLinearGradient(0,248,86,439)
  sky.addColorStop(0,'#071537');sky.addColorStop(.29,'#183b67');sky.addColorStop(.6,'#6182ab');sky.addColorStop(.8,'#ffdac3');sky.addColorStop(1,'#f1e9d8')
  c.fillStyle=sky;c.fillRect(0,0,540,450)
  stars(c,t,540,406,387);aurora(c,t)
  const x=312+65*cos(.067*t),y=303-.441*x
  glow(c,x,y,56,'#baf2ff8c');ellipse(c,x,y,11.4,11.4,'#e2fffe')
  for(let i=0;i<8;i++){
    const dx=i*77+14
    ridge(c,dx,332-.445*dx+seed(i+41)*16,.94,'#52638e','#e1f5ff')
  }
  for(let i=0;i<7;i++){
    const dx=i*92+9
    ridge(c,dx,345-.445*dx+seed(i+20)*34,1.07,'#304469','#c5dffb')
  }
  for(let layer=0;layer<2;layer++){
    for(let i=0;i<75;i++){
      const dx=i*7.5
      const dy=425-.445*dx+layer*16
      const height=11+seed(i+layer*80)*33+layer*14
      fir(c,dx,dy,height,layer?'#122440':'#243b5d')
    }
  }
  snow(c,t,540,450,319)
}
