import fragment from './flight.glsl?raw'
import {cos,ellipse,frac,glow,gradient,line,ramp,seed,sin,tau} from './paint'
import type {Painter} from './paint'

const vertex='#version 300 es\nvoid main(){vec2 v=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.);gl_Position=vec4(v,0.,1.);}'

export function starscape(canvas:HTMLCanvasElement) {
  const gl=canvas.getContext('webgl2',{antialias:false,alpha:false,depth:false,stencil:false,powerPreference:'low-power'})
  if(!gl)return
  const program=gl.createProgram()
  const field=gl.createTexture()
  function dispose() {
    gl!.useProgram(null)
    gl!.deleteProgram(program)
    gl!.deleteTexture(field)
    gl!.getExtension('WEBGL_lose_context')?.loseContext()
  }
  if(!program||!field){dispose();return}
  for(const [type,source] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]] as const){
    const shader=gl.createShader(type)
    if(!shader){dispose();return}
    gl.shaderSource(shader,source);gl.compileShader(shader)
    gl.attachShader(program,shader);gl.deleteShader(shader)
  }
  gl.linkProgram(program)
  if(!gl.getProgramParameter(program,gl.LINK_STATUS)){dispose();return}
  gl.useProgram(program)
  // One tile of deterministic noise seeds both the interstellar clouds and the planets.
  const noise=Uint8Array.from({length:256*256*4},(_,i)=>seed(i)*256)
  gl.bindTexture(gl.TEXTURE_2D,field)
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,256,256,0,gl.RGBA,gl.UNSIGNED_BYTE,noise)
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR)
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR)
  gl.uniform1i(gl.getUniformLocation(program,'field'),0)
  gl.uniform2f(gl.getUniformLocation(program,'resolution'),canvas.width,canvas.height)
  const time=gl.getUniformLocation(program,'clockTime')
  return {
    paint(seconds:number){
      gl.uniform1f(time,seconds)
      gl.drawArrays(gl.TRIANGLES,0,3)
    },
    dispose
  }
}

// Keep forward motion in low-power WebViews that cannot allocate a second GL context.
export const orbit:Painter=(c,t)=>{
  c.fillStyle=gradient(c,0,174,['#100f2c','#14224c','#091028'])
  c.fillRect(0,0,672,174)
  glow(c,277+169*sin(t*.14),112,260,'#2953adb0',58)
  glow(c,410+187*cos(t*.11),54,193,'#822d93a6',91)
  const phase=(t+6)%12,warp=Math.exp(-((phase-3)**2)*.54)
  const speed=t*.16+.21*sin((t-9)*tau/12)
  c.save()
  c.translate(336,87);c.lineCap='round'
  for(let i=1;i<=633;i++){
    const z=1.024-frac(seed(i)+speed)
    const r=(seed(i+770)*207+6)/z,a=i*2.39996
    const x=cos(a)*r,y=sin(a)*r
    if(Math.abs(x)>355||Math.abs(y)>93)continue
    const stretch=1+.34*warp+.025/z
    c.globalAlpha=.37+.6*seed(i+238)
    line(c,x,y,x*stretch,y*stretch,i%2?'#c1dfff':'#fff5dc',.6+.42/z)
  }
  const giant=(t+6)%24>12
  const z=Math.max(.105,1.27-phase*.101)
  c.globalAlpha=ramp(phase,.35,2.5)
  c.translate((giant?88:-90)/z,(giant?-23:39)/z)
  const r=(giant?49:65)/z
  c.rotate(-.25)
  if(giant)ellipse(c,0,0,2.05*r,.44*r,'#ffd6a783')
  glow(c,0,0,1.42*r,giant?'#ffc05986':'#66caffbd')
  const g=c.createRadialGradient(r*(giant?-.56:.56),-r*.56,.01,0,0,r)
  g.addColorStop(0,giant?'#fce9b4':'#92ecff')
  g.addColorStop(.42,giant?'#e58e49':'#3774c5')
  g.addColorStop(.83,'#0a1537')
  g.addColorStop(1,'#142348')
  c.beginPath();c.arc(0,0,r,0,tau);c.fillStyle=g;c.fill()
  c.strokeStyle=giant?'#ffeecb':'#afe9ff';c.lineWidth=1.4;c.stroke()
  if(giant){
    c.beginPath();c.ellipse(0,0,1.72*r,.38*r,0,0,Math.PI)
    c.strokeStyle='#ffe4b58a';c.lineWidth=7;c.stroke()
  }
  c.restore()
  glow(c,336,87,123,'#a9d8ff66')
}
