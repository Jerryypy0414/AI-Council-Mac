import * as T from 'three'
import {RoundedBoxGeometry} from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import {angle,framing,seatScale,pitch,radius,target,TAU} from './projection'
import type {Member} from './types'
import type {Interior} from './roomStyles'
import {accent} from './shared'
import {finishes} from './appearance'
import type {Finish} from './appearance'

const lerp=T.MathUtils.lerp,clamp=(n:number)=>Math.max(0,Math.min(n,1))
const ease=(t:number)=>1-(1-clamp(t))**3
const smooth=(t:number)=>.5-.5*Math.cos(clamp(t)*Math.PI)
const radDiff=(a:number,b:number)=>Math.atan2(Math.sin(b-a),Math.cos(b-a))
type Figure=ReturnType<typeof figure>
type Paint=T.MeshStandardMaterial|T.MeshBasicMaterial
const shellMaterial=(color:string,roughness:number,metalness:number)=>new T.MeshStandardMaterial({color,roughness,metalness})
function createStore(){
  const c=document.createElement('canvas');c.width=c.height=128
  const ctx=c.getContext('2d')!
  const grad=ctx.createRadialGradient(64,64,1,64,64,64)
  grad.addColorStop(0,'#000');grad.addColorStop(.38,'#000a');grad.addColorStop(.79,'#0002');grad.addColorStop(1,'#0000')
  ctx.fillStyle=grad;ctx.fillRect(0,0,128,128)
  const materials=new Map<string,Paint>()
  const shell=shellMaterial('#fffaf1',.3,.08)
  const edge=shellMaterial('#d3d8dc',.43,.09)
  const steel=shellMaterial('#a2b0bd',.295,.54)
  materials.set('shell',shell);materials.set('edge',edge);materials.set('steel',steel)
  return {geometries:new Map<string,T.BufferGeometry>(),materials,shade:new T.CanvasTexture(c),shell,edge,steel}
}
function applyFinish(store:Store,finish:Finish){
  const look=finishes[finish]
  store.shell.color.set(look.shell);store.shell.roughness=look.roughness
  store.edge.color.set(look.edge);store.steel.color.set(look.metal)
}
function release(cache:Store){
  cache.geometries.forEach(mesh=>mesh.dispose())
  cache.materials.forEach(material=>material.dispose())
  cache.shade.dispose()
}
type Store=ReturnType<typeof createStore>
function surface(cache:Store,key:string,create:()=>T.BufferGeometry){
  const prior=cache.geometries.get(key)
  if(prior)return prior
  const mesh=create()
  cache.geometries.set(key,mesh)
  return mesh
}
function kit(cache:Store) {
  function material(color:string,style:'paint'|'metal'|'light'|'glass'|'leather'='paint'){
    const key=color+style
    const saved=cache.materials.get(key)
    if(saved)return saved
    const m=style==='light'?new T.MeshBasicMaterial({color}):new T.MeshStandardMaterial({
      color,roughness:style==='metal'?.31:style==='glass'?.19:style==='leather'?.68:.44,metalness:style==='metal'?.49:style==='glass'?.21:.04,
      emissive:style==='glass'?0x0b121f:0x000000})
    cache.materials.set(key,m)
    return m
  }
  function put(g:T.Object3D,geom:T.BufferGeometry,mat:Paint,x:number,y:number,z:number){
    const o=new T.Mesh(geom,mat)
    o.position.set(x,y,z);g.add(o)
    return o
  }
  function box(g:T.Object3D,x:number,y:number,z:number,w:number,h:number,d:number,r:number,m:Paint){
    const geom=surface(cache,[w,h,d,r].join('/'),()=>new RoundedBoxGeometry(w,h,d,r>.115?4:r>.04?2:1,r))
    return put(g,geom,m,x,y,z)
  }
  function ball(g:T.Object3D,x:number,y:number,z:number,w:number,h:number,d:number,m:Paint){
    const o=put(g,surface(cache,'ball',()=>new T.SphereGeometry(1,18,14)),m,x,y,z)
    o.scale.set(w,h,d)
    return o
  }
  function cyl(g:T.Object3D,x:number,y:number,z:number,r:number,h:number,m:Paint){
    const o=put(g,surface(cache,'cylinder',()=>new T.CylinderGeometry(1,1,1,26)),m,x,y,z)
    o.scale.set(r,h,r);return o
  }
  function shadow(g:T.Object3D,x:number,y:number,z:number,w:number,d:number,opacity:number){
    const key='shade'+opacity
    let mat=cache.materials.get(key)
    if(!mat){
      mat=new T.MeshBasicMaterial({map:cache.shade,opacity,transparent:true,depthWrite:false,color:0x171323})
      cache.materials.set(key,mat)
    }
    const o=put(g,surface(cache,'shadow',()=>new T.PlaneGeometry(1,1)),mat,x,y,z)
    o.rotation.x=-Math.PI*.5;o.scale.set(w,d,1);return o
  }
  const group=(parent:T.Object3D,x=0,y=0,z=0)=>{
    const g=new T.Group();g.position.set(x,y,z);parent.add(g);return g
  }
  function arc(parent:T.Object3D,key:string,points:number[][],thickness:number,paint:Paint){
    const geometry=surface(cache,key,()=>new T.TubeGeometry(
      new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p))),24,thickness,8,false))
    return put(parent,geometry,paint,0,0,0)
  }
  return {material,group,box,ball,cyl,shadow,arc}
}

function figure(scene:T.Object3D,cache:Store,member:Pick<Member,'icon'|'agent'|'files'>,t:number,entered:number,seed:number,tint=accent(member.icon)){
  const {material,group,box,ball,cyl,shadow,arc}=kit(cache)
  const dark=new T.Color(tint).lerp(new T.Color('#132635'),.75)
  const cloth=material('#'+dark.getHexString(),'leather')
  const mid=material('#'+dark.clone().lerp(new T.Color('#1e2836'),.41).getHexString())
  const spine=material('#353840','metal'),gold=material('#ca9b64','metal'),joint=material('#303a48')
  const {shell:white,edge:rim,steel}=cache
  const glass=material('#0a1422','glass'),enamel=material('#233449','metal')
  const trim=material(tint),light=material(tint,'light'),eyes=material('#9deaef','light')
  const specular=material('#d9fdff','light'),pad=material('#222532','leather')
  const gleam=material('#47576a','light')
  const parent=group(scene)
  // Chair. The casters, column and seat move as one assembly.
  const chair=group(parent)
  shadow(chair,.08,.056,.04,2.1,1.9,.46)
  shadow(chair,0,.057,0,1.31,1.12,.47)
  cyl(chair,0,.36,0,.065,.41,spine)
  cyl(chair,0,.41,0,.073,.11,gold)
  cyl(chair,0,.216,0,.119,.071,steel)
  cyl(chair,0,.489,0,.163,.054,joint)
  for(let n=0;n<5;n++){
    const leg=group(chair);leg.rotation.y=TAU*n/5
    box(leg,0,.193,.231,.065,.064,.466,.024,spine).rotation.x=.12
    const fork=group(leg,0,.121,.438)
    fork.rotation.z=1.571
    cyl(fork,0,0,0,.074,.119,pad)
    for(const side of [-1,1])cyl(fork,0,.061*side,0,.038,.009,steel)
    shadow(leg,0,.06,.45,.27,.24,.56)
  }
  box(chair,0,.517,0,1.02,.098,.84,.075,spine)
  box(chair,0,.620,.018,1.09,.184,.933,.095,cloth)
  box(chair,0,.588,.018,1.098,.023,.936,.013,mid)
  const back=group(chair,0,.9,-.409);back.rotation.x=-.16
  box(back,0,.05,0,1.06,.806,.189,.115,mid)
  box(back,0,.08,.062,.987,.73,.147,.095,cloth)
  // Molded rear panel, welt seam, pivot support and metal inlay.
  box(back,0,.059,-.086,.887,.659,.078,.105,cloth)
  box(back,0,.063,-.129,.101,.737,.049,.022,spine)
  box(back,0,-.151,-.152,.159,.346,.043,.021,steel)
  box(back,0,.236,-.144,.706,.029,.02,.009,gold)
  arc(back,'welting',[[-.431,-.211,-.116],[-.431,.228,-.116],[-.36,.362,-.116],[0,.383,-.116],[.36,.362,-.116],[.431,.228,-.116],[.431,-.211,-.116]],.011,mid)
  box(back,0,.239,-.16,.135,.06,.02,.009,mid)
  box(back,0,.239,-.173,.085,.02,.01,.004,light)
  for(const s of [-1,1]){
    box(chair,.515*s,.769,.044,.04,.388,.058,.02,spine)
    box(chair,.515*s,.897,.018,.093,.043,.53,.02,steel)
    box(chair,.515*s,.936,.018,.104,.078,.592,.038,mid)
    box(chair,.515*s,.97,.012,.104,.041,.569,.02,cloth)
  }
  // An articulated desk companion. The hips, head and both arms rotate
  // independently as the participant approaches the seat and works.
  const bot=group(parent)
  const trunk=group(bot,0,.85,0)
  box(trunk,0,.179,0,.59,.63,.443,.166,white)
  box(trunk,0,.082,-.008,.622,.14,.459,.06,trim)
  box(trunk,0,.269,.211,.31,.151,.029,.014,steel)
  box(trunk,0,.276,.226,.221,.095,.029,.014,joint)
  box(trunk,0,.278,.244,.127,.032,.011,.008,light)
  cyl(trunk,0,.49,0,.118,.185,joint)
  const head=group(trunk,0,.819,.031)
  box(head,0,0,0,1.015,.807,.825,.247,white)
  box(head,0,-.009,.237,.972,.697,.368,.177,steel)
  box(head,0,-.013,.275,.948,.675,.346,.169,joint)
  box(head,0,-.01,.324,.909,.624,.283,.139,glass)
  // Reflections are inset in the visor, away from the animated eye surfaces.
  arc(head,'lens-strip',[[-.335,.136,.463],[-.305,.159,.466],[-.218,.171,.467],[-.101,.171,.467]],.008,gleam)
  box(head,.226,.17,.466,.077,.012,.003,.001,gleam)
  ball(head,.294,.168,.464,.009,.009,.005,specular)
  box(head,0,-.21,.457,.137,.012,.009,.004,gleam)
  const executive=member.agent&&member.files!==false
  const eyesMesh=[]
  for(const s of [-1,1]){
    const eye=group(head,s*.162,-.007,.468)
    box(eye,0,0,0,.083,.168,.047,.023,eyes)
    ball(eye,-.006,.043,.023,.025,.027,.006,specular)
    eyesMesh.push(eye)
    if(executive){
      // The ear pads, ring, headband and boom move with the head.
      const cup=group(head,s*.525,-.018,-.023)
      cup.rotation.z=-s*Math.PI/2
      cyl(cup,0,-.013,0,.212,.102,pad)
      cyl(cup,0,.041,0,.201,.023,steel)
      cyl(cup,0,.073,0,.184,.061,trim)
      cyl(cup,0,.101,0,.151,.027,glass)
      cyl(cup,0,.117,0,.114,.012,light)
      cyl(cup,0,.127,0,.086,.018,enamel)
      cyl(cup,0,.137,0,.045,.012,steel)
    }else{
      box(head,s*.49,.003,-.018,.088,.211,.233,.044,rim)
      box(head,s*.533,.003,-.018,.024,.104,.138,.012,light)
    }
  }
  if(executive){
    const arch=[[-.557,.045,-.057],[-.52,.288,-.057],[-.359,.447,-.057],[0,.483,-.057],[.359,.447,-.057],[.52,.288,-.057],[.557,.045,-.057]]
    arc(head,'headset',arch,.059,pad)
    arc(head,'headset-band',arch.map(([x,y,z])=>[x*1.04,y*1.054,z-.044]),.026,steel)
    arc(head,'headset-piping',arch.map(([x,y,z])=>[x*1.088,y*1.116,z+.003]),.018,light)
    arc(head,'headset-boom',[[.607,-.115,.044],[.619,-.19,.265],[.519,-.245,.471],[.29,-.217,.524]],.024,spine)
    box(head,.248,-.215,.523,.194,.097,.099,.045,joint)
    ball(head,.17,-.211,.538,.035,.036,.044,eyes)
  }
  // Seen from behind at the front of the table: inset speaker grille, two
  // recessed screws and a slim status lamp, with a separate cap on API seats.
  box(head,0,-.034,-.4,.613,.255,.053,.026,rim)
  box(head,0,-.014,-.426,.383,.112,.022,.011,steel)
  for(let j=0;j<5;j++)box(head,(j-2)*.059,-.009,-.439,.024,.047+.032*(1-Math.abs(j-2)/2),.009,.004,joint)
  for(const s of [-1,1])ball(head,.244*s,-.013,-.427,.017,.017,.009,spine)
  box(head,0,-.107,-.427,.144,.018,.013,.006,light)
  if(!executive){
    box(head,0,.394,-.014,.298,.035,.132,.016,steel)
    box(head,0,.412,-.014,.219,.014,.065,.007,light)
  }
  const bones=[-1,1].map(s=>{
    const shoulder=group(trunk,s*.334,.348,.025)
    ball(shoulder,0,0,0,.131,.137,.135,trim)
    box(shoulder,0,-.146,.016,.194,.287,.212,.092,white)
    const elbow=group(shoulder,0,-.271,.025)
    ball(elbow,0,0,0,.077,.083,.086,joint)
    box(elbow,0,0,.135,.175,.174,.27,.081,rim)
    box(elbow,0,.001,.25,.176,.163,.05,.02,trim)
    ball(elbow,0,.007,.314,.101,.094,.113,white)
    ball(elbow,-s*.084,.055,.328,.039,.047,.072,white)
    for(const offset of [-.049,0,.049])ball(elbow,offset,.008,.388,.028,.055,.052,rim)
    const hip=group(bot,s*.166,.812,.06)
    box(hip,0,-.178,0,.217,.34,.23,.096,rim)
    const knee=group(hip,0,-.306,0)
    ball(knee,0,0,0,.105,.114,.104,joint)
    box(knee,0,-.158,0,.179,.281,.21,.076,white)
    box(knee,0,-.306,.045,.243,.151,.323,.064,mid)
    return {s,shoulder,elbow,hip,knee}
  })
  const deskShadow=shadow(parent,0,1.134,.91,1.25,1.14,.20)
  return {parent,chair,bot,trunk,head,eyesMesh,bones,trim,light,deskShadow,entered,seed,goal:t,t,from:t,moving:0,leaving:0,working:false,attention:0,look:0,cloth,mid,gold,tint}
}

function pose(a:Figure,now:number,animated:boolean,scale:number){
  const dt=animated?(now-a.entered)/1000:10
  const out=a.leaving?clamp((now-a.leaving)/420):0
  const at=smooth((now-a.moving)/580)
  a.t=animated?lerp(a.from,a.goal,at):a.goal
  const r=radius+.08*(1-scale),ang=a.t
  a.parent.position.set(Math.sin(ang)*r,.047,-Math.cos(ang)*r)
  a.parent.rotation.y=-ang
  const life=animated?now*.001+a.seed:0
  const run=a.working
  const walk=1-ease((dt-.08)/.65)
  const arrive=smooth((dt-.41)/.54)
  const settle=Math.sin((dt-.69)*12)*Math.exp(-Math.max(0,dt-.69)*7)*.053*arrive
  const stand=(1-arrive)
  const up=1-out
  a.chair.position.z=-.66*(1-ease(dt/.58))-.45*out
  a.chair.scale.setScalar(Math.max(.001,ease(dt/.37)*scale*up))
  a.chair.scale.y*=1+.72*(1/scale-1)
  a.chair.rotation.y=(1-ease(dt/.7))*.3
  const step=Math.sin(dt*24)*walk
  a.bot.scale.setScalar(Math.max(.001,ease((dt-.07)/.32)*scale*(1-smooth(out))))
  a.bot.position.set((.90*walk+out*.56)*(Math.sin(ang)>.01?-1:1),.29*stand+settle+Math.abs(step)*.128+out*.32+.5*(1-scale),-.69*walk+.035+.3*out)
  a.bot.rotation.y=walk*.32+out*.45
  a.trunk.rotation.x=(run?.165:.061)+Math.sin(life*(run?2.45:1.55))*.019
  a.head.rotation.x=.084+.075*Math.sin(life*(run?3.5:1.3))+stand*.119
  a.look=lerp(a.look,a.attention,.22)
  const glance=.35*Math.sin(life*.81)+.079*Math.sin(life*1.41)
  a.head.rotation.y=animated?a.look+glance*(a.attention?.18:1):0
  a.head.rotation.z=Math.sin(life*.93)*.041+.15*step
  const nictation=animated?Math.pow(Math.max(0,Math.cos(life*1.47)),145):0
  for(const eye of a.eyesMesh)eye.scale.y=1-.92*nictation
  for(const b of a.bones){
    const hit=run?.5+.5*Math.sin(life*8.6+b.s*1.4):.25
    b.shoulder.rotation.x=lerp(b.s*step*.85,-(run?1.31:1.05)+hit*.14,arrive)
    b.shoulder.rotation.z=.12*b.s
    b.elbow.rotation.x=lerp(1.11,run?1.26-hit*.32:1.034,arrive)
    b.hip.rotation.x=lerp(-step*.70*b.s,-1.47,arrive)
    b.knee.rotation.x=lerp(.13+Math.abs(step)*.70,1.38,arrive)
  }
  a.deskShadow.visible=dt>.54&&out<.5&&Math.cos(ang)>-.82
  return dt<1.46||at<1||!!a.leaving
}

// Each moving joint keeps its own transform. Collect matching geometry and
// finishes into instance buffers, which keeps the large room inexpensive.
function drawGroups(scene:T.Scene,root:T.Group){
  const groups:{parts:T.Mesh[];mesh:T.InstancedMesh}[]=[]
  function reset(){
    for(const {mesh} of groups){scene.remove(mesh);mesh.dispose()}
    groups.length=0
  }
  function rebuild(){
    reset()
    const items=new Map<string,T.Mesh[]>()
    root.traverse(part=>{
      if(!(part instanceof T.Mesh))return
      const key=part.geometry.id+'-'+part.material.id
      if(!items.has(key))items.set(key,[])
      items.get(key)!.push(part)
    })
    for(const parts of items.values()){
      const first=parts[0],mesh=new T.InstancedMesh(first.geometry,first.material,parts.length)
      mesh.frustumCulled=false
      mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
      if(!Array.isArray(first.material)&&first.material.transparent)mesh.renderOrder=1
      scene.add(mesh)
      groups.push({parts,mesh})
    }
  }
  function sync(){
    root.updateMatrixWorld(true)
    for(const {mesh,parts} of groups){
      let count=0
      for(const part of parts)if(part.visible)mesh.setMatrixAt(count++,part.matrixWorld)
      mesh.count=count
      mesh.instanceMatrix.needsUpdate=true
    }
  }
  return {reset,rebuild,sync}
}

// A real view of the chair and headset, using the same geometry as the room.
// No idle loop and no client or provider access while browsing Settings.
export function portrait(canvas:HTMLCanvasElement){
  const renderer=new T.WebGLRenderer({canvas,alpha:true,antialias:true,powerPreference:'low-power'})
  renderer.setSize(416,416,false)
  const scene=new T.Scene()
  const camera=new T.OrthographicCamera(-1.39,1.39,1.39,-1.39,.1,40)
  camera.position.set(4.1,4.4,8)
  camera.lookAt(0,1.095,.075)
  const cache=createStore()
  const subject=figure(scene,cache,{icon:'',agent:true},0,0,1,'#786de2')
  pose(subject,10000,false,1)
  subject.parent.position.set(0,0,0)
  subject.deskShadow.visible=false
  const {cyl,material}=kit(cache)
  cyl(scene,0,-.002,0,.834,.074,material('#535c76','metal'))
  cyl(scene,0,.039,0,.804,.015,subject.mid)
  cyl(scene,0,-.016,0,.836,.009,subject.light)
  subject.head.rotation.y=.18
  subject.head.rotation.x=-.074
  subject.head.rotation.z=-.072
  subject.trunk.rotation.x=.012
  const key=new T.DirectionalLight('#fff6ec',2.25)
  key.position.set(-3,6,5)
  const edge=new T.DirectionalLight('#badcff',2.72)
  edge.position.set(4,4,-2)
  scene.add(new T.HemisphereLight('#f9fbff','#c3cced',1.72),key,edge)
  return {
    draw(finish:Finish,color:string){
      applyFinish(cache,finish)
      subject.trim.color.set(color)
      subject.light.color.set(color)
      subject.cloth.color.set(color).lerp(new T.Color('#172433'),.73)
      subject.mid.color.set(color).lerp(new T.Color('#142237'),.88)
      renderer.render(scene,camera)
    },
    dispose(){release(cache);scene.clear();renderer.dispose();renderer.forceContextLoss()}
  }
}

export function studio(canvas:HTMLCanvasElement){
  const renderer=new T.WebGLRenderer({canvas,alpha:true,antialias:true,powerPreference:'low-power'})
  renderer.setClearColor(0,0)
  const scene=new T.Scene()
  const camera=new T.OrthographicCamera(-6,6,4,-4,.1,80)
  camera.position.set(0,target+24*Math.sin(pitch),24*Math.cos(pitch))
  camera.lookAt(0,target,0)
  const ambient=new T.HemisphereLight('#fff8e9','#ac9b91',1.88)
  const key=new T.DirectionalLight('#fff2d6',2.22)
  key.position.set(-5.4,8,-3.7)
  const fill=new T.DirectionalLight('#e4ecff',1.29)
  fill.position.set(4,5,4)
  const rim=new T.DirectionalLight('#ebf8ff',.88)
  rim.position.set(1.8,1.7,-6)
  scene.add(ambient,key,fill,rim)
  const cache=createStore()
  const root=new T.Group()
  const batches=drawGroups(scene,root)
  let dirty=false
  const depth=new T.MeshBasicMaterial({colorWrite:false,depthWrite:true})
  const table=new T.Mesh(new T.CylinderGeometry(2.537,2.514,.212,128),depth)
  table.position.y=1.022
  table.renderOrder=-2;scene.add(table)
  const guests=new Map<string,Figure>()
  let raf=0,last=0,motion=true,disposed=false,crowd=0
  function redraw(time:number){
    if(disposed||document.hidden)return
    let moving=false,working=false
    const scale=seatScale(crowd)
    for(const [id,a] of guests){
      if(a.leaving&&(!motion||time-a.leaving>=420)){root.remove(a.parent);guests.delete(id);dirty=true;continue}
      moving=pose(a,time,motion,scale)||moving;working=a.working||working
    }
    if(dirty){batches.rebuild();dirty=false}
    batches.sync()
    renderer.render(scene,camera)
    last=time
    if(guests.size&&motion){
      // Animate arrivals at display speed in typical rooms. Idle poses can
      // share a quieter cadence, especially at crowded tables.
      const crowded=guests.size>10
      schedule(moving?(crowded?32:16):working?(crowded?48:32):crowded?140:92)
    }
  }
  function schedule(interval:number){
    if(raf||disposed||document.hidden)return
    const loop=(t:number)=>{
      if(disposed||document.hidden){raf=0;return}
      if(t-last>=interval){raf=0;redraw(t)}
      else raf=requestAnimationFrame(loop)
    }
    raf=requestAnimationFrame(loop)
  }
  function refresh(){cancelAnimationFrame(raf);raf=0;if(!document.hidden)schedule(0)}
  let lastSize=''
  function resize(width:number,height:number,wide=0){
    if(!width||!height)return
    const {w,h,lift}=framing(width,height,wide)
    camera.left=-w/2;camera.right=w/2;camera.top=h/2+lift;camera.bottom=-h/2+lift
    camera.updateProjectionMatrix()
    const dpr=Math.min(window.devicePixelRatio||1,2,Math.sqrt(4_000_000/(width*height)))
    const dimensions=width+'x'+height+'@'+dpr
    if(lastSize!==dimensions){
      renderer.setPixelRatio(dpr)
      renderer.setSize(width,height,false)
      lastSize=dimensions
    }
    cancelAnimationFrame(raf);raf=0;redraw(performance.now())
  }
  document.addEventListener('visibilitychange',refresh)
  return {resize,
    illuminate(room:Interior,finish:Finish='pearl'){
      applyFinish(cache,finish)
      rim.color.set(room.sky)
      rim.intensity=room.id==='orbit'?1.46:room.id==='nocturne'?1.12:.82
      ambient.color.set(room.sky);ambient.groundColor.set(room.ground)
      key.color.set(room.key);fill.color.set(room.fill)
      key.intensity=room.id==='orbit'?1.68:room.id==='nocturne'?1.74:2.22
      fill.intensity=room.id==='alpine'?1.74:1.29
      for(const g of guests.values()){
        g.cloth.color.set(room.seat).lerp(new T.Color(g.tint),.18)
        g.mid.color.set(room.seat).lerp(new T.Color('#142237'),.31)
        g.gold.color.set(room.trim)
      }
      refresh()
    },
    update(members:Member[],animated:boolean,active:string[],free=false){
      motion=animated
      const now=performance.now()
      crowd=members.length
      const speaker=free&&active.length===1?members.findIndex(p=>p.id===active[0]):-1
      const speakingAngle=speaker>=0?angle(members[speaker],speaker,crowd):0
      for(const [id,g] of guests){
        if(!members.some(m=>m.id===id)&&!g.leaving)g.leaving=now
      }
      members.forEach((m,i)=>{
        const t=angle(m,i,members.length)
        let g=guests.get(m.id)
        if(!g){
          g=figure(root,cache,m,t,now+Math.min(i*18,185),i*2.13+1.3);guests.set(m.id,g);dirty=true
        }else if(Math.abs(radDiff(g.goal,t))>.001){
          g.from=g.t;g.goal=g.t+radDiff(g.t,t);g.moving=now
        }
        g.leaving=0;g.working=active.includes(m.id)
        // Each chair faces the centre. Limit a listener's turn to a natural range.
        const delta=radDiff(t,speakingAngle)
        g.attention=speaker>=0&&!g.working?T.MathUtils.clamp(Math.atan2(Math.sin(delta),1-Math.cos(delta)),-.73,.73):0
      })
      refresh()
    },
    dispose(){
      disposed=true;cancelAnimationFrame(raf);document.removeEventListener('visibilitychange',refresh)
      table.geometry.dispose();depth.dispose()
      batches.reset();root.clear();release(cache);renderer.dispose();renderer.forceContextLoss();scene.clear()
    }
  }
}
