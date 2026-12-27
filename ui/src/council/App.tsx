import {finishValue,useAppearance} from './appearance'
import {useEffect,useRef,useState} from 'react'
import type {ReactNode} from 'react'
import {Activity,ChartNoAxesCombined,CircleCheck,Clock3,MessagesSquare,PanelLeft,Plus,Settings2,X} from 'lucide-react'
import {LanguageContext,resolveLanguage,strings} from './i18n'
import {Brand,ErrorBox,Spin} from './shared'
import {call} from './bridge'
import {useStandby} from './standby'
import {CouncilRun} from './engine'
import {History,Settings,Usage} from './Library'
import {ProviderDialog} from './Providers'
import {Room} from './Room'
import {Arrival} from './Arrival'
import {RoomTheme,getRoom} from './roomStyles'
import {Processes} from './Models'
import {Session} from './Session'
import type {Project} from './Session'
import {byId,cleanMeeting,defaults,displayConnections,errorText,makeMember,memberOf,noModel,resolveRoute,title,uid,withoutRoute} from './types'
import type {AgentItem,Agenda,Answer,Disk,Log,Meeting,Member,Page,Prefs,Provider} from './types'

type SeatHandoff={id:string;apiId?:string;seat:number;model?:string;effort?:string;planner?:boolean}
type Boot={resumeSeats?:SeatHandoff[];agentCatalog?:AgentItem[];providers:Provider[];state:Partial<Disk>;build:string;systemLanguage?:string}
function draftAgenda(prefs:Prefs):Agenda{
  return {members:[],question:'',planner:prefs.planner,match:prefs.match,critique:prefs.critique}
}
function resumeSeats(prefs:Prefs,providers:Provider[],seats:SeatHandoff[]=[]):Agenda{
  const agenda=draftAgenda(prefs)
  for(const seat of seats){
    const p=byId(providers,seat.id)
    if(!p||noModel(p)||memberOf(agenda.members,p.id))continue
    const m=makeMember(p)
    if(seat.model&&(p.models.includes(seat.model)||p.agent&&p.defaultModel===seat.model))m.model=seat.model
    if(seat.effort&&p.agent&&(p.efforts?.[m.model]?.includes(seat.effort)||p.id==='codex'||p.id==='claude'))m.effort=seat.effort
    if(seat.apiId){
      const route=resolveRoute(providers,seat)
      if(!route||p.id!=='opencode'||!p.agent)continue
      Object.assign(m,route,{cost:'metered',effort:'',rememberAPI:prefs.openCode?.apiId===route.apiId&&prefs.openCode?.model===route.model})
    }
    m.seat=seat.seat
    agenda.members.push(m)
    if(seat.planner)agenda.planner=p.id
  }
  if(agenda.members.length&&!memberOf(agenda.members,agenda.planner))agenda.planner=agenda.members[0].id
  return agenda
}
function refreshAgenda(draft:Agenda,providers:Provider[],add?:string){
  const members:Member[]=[]
  for(const p of providers){
    const m=memberOf(draft.members,p.id)
    if((m||add===p.id)&&!noModel(p)){
      const updated=makeMember(p)
      if(!m){members.push(updated);continue}
      if(m.apiId){
        const route=resolveRoute(providers,m)
        if(route&&p.id==='opencode'&&p.agent)members.push({...m,...route})
        continue
      }
      const model=p.agent||p.models.includes(m.model)?m.model:updated.model
      const effort=p.agent||m.effort&&model===m.model&&p.efforts?.[model]?.includes(m.effort)?m.effort:''
      members.push({...m,...updated,model,effort,cost:m.cost,seat:m.seat,brief:m.brief,specialty:m.specialty})
    }
  }
  return {...draft,members,planner:memberOf(members,draft.planner)?.id||members[0]?.id||''}
}
function Start({error}:{error?:string}){
  return <div className="starting"><Brand size={62}/><h1>AI Council</h1>{error?<ErrorBox text={error}/>:<Spin/>}</div>
}
export function App(){
  const [initial,setInitial]=useState<Boot>()
  const [error,setError]=useState('')
  useEffect(()=>{void call<Boot>('bootstrap').then(setInitial).catch(e=>setError(errorText(e)))},[])
  if(!initial)return <Start error={error}/>
  return <Workspace boot={initial}/>
}
const pageNames:Record<Page,string>={room:'New meeting',history:'Meetings',usage:'Usage',settings:'Settings',meeting:'Meeting'}
function Workspace({boot}:{boot:Boot}){
  const [providers,setProviders]=useState(()=>displayConnections(boot.providers))
  const [prefs,setPrefs]=useState<Prefs>({...defaults,motion:!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches,...boot.state.prefs})
  useAppearance(prefs)
  const language=resolveLanguage(prefs.language,boot.systemLanguage||navigator.language)
  const copy=strings(language)
  const {t}=copy
  useEffect(()=>{document.documentElement.lang=language},[language])
  const [managing,setManaging]=useState(false)
  const [meetings,setMeetings]=useState<Meeting[]>(()=>boot.state.meetings?.map(cleanMeeting)??[])
  const [logs,setLogs]=useState<Log[]>(boot.state.logs||[])
  const linked=prefs.openCode&&resolveRoute(providers,prefs.openCode)
  // Only explicitly remembered connections are suggested for an empty seat.
  // A running or restored meeting keeps its own source and model.
  const choices=providers.map(p=>p.id==='opencode'&&p.agent?{...p,preferredRoute:linked}:p)
  function saveRoute(member:Member) {
    if(member.id!=='opencode'||!member.agent)return
    setPrefs(prev=>({...prev,openCode:member.rememberAPI?resolveRoute(providers,member):undefined}))
  }
  useEffect(()=>{
    if(prefs.openCode&&!linked)setPrefs(prev=>({...prev,openCode:undefined}))
  },[providers,prefs.openCode])
  const [agenda,setAgenda]=useState(()=>resumeSeats(prefs,providers,boot.resumeSeats))
  const [page,setPage]=useState<Page>('room')
  const [activity,showActivity]=useState(false)
  const [collapsed,setCollapsed]=useState(false)
  const [current,setCurrent]=useState('')
  const [connection,showProvider]=useState<Provider|'add'>()
  const [live,setLive]=useState('')
  const [toast,notify]=useState('')
  const [storageError,showError]=useState('')
  const running=useRef<CouncilRun|null>(null)
  const privateIds=useRef(new Set<string>())
  const active=meetings.find(m=>m.id===current)
  const locked=!!live
  const scroll=useRef<HTMLDivElement>(null)
  const toastTimer=useRef(0)
  const report=(message:string)=>{
    window.clearTimeout(toastTimer.current);notify(message)
    toastTimer.current=window.setTimeout(()=>notify(''),4200)
  }
  const seats=useStandby(agenda.members,live,report)
  function navigate(next:Page,manage=false){
    setManaging(manage)
    setPage(next)
    scroll.current?.scrollTo(0,0)
  }
  function open(id:string){setCurrent(id);navigate('meeting')}
  function create(){
    if(locked){open(live);return}
    navigate('room')
    requestAnimationFrame(()=>document.querySelector<HTMLTextAreaElement>('#agenda')?.focus())
  }
  function add(){
    if(!locked)showProvider('add')
    else report('Finish or stop the active meeting before changing providers.')
  }
  function saveProvider(p:Provider,selection?:Member){
    if(selection)saveRoute(selection)
    const editing=connection!=='add'
    const list=displayConnections(byId(providers,p.id)?providers.map(v=>v.id===p.id?p:v):[...providers,p])
    setProviders(list)
    setAgenda(last=>{
      const next=refreshAgenda(last,list,editing?undefined:p.id)
      if(p.agent&&selection?.id===p.id){
        next.members=next.members.map(m=>m.id===p.id?{...withoutRoute(m),...selection,seat:m.seat}:m)
      }
      return next
    })
    showProvider(undefined)
    if(!editing)navigate('room')
    report(t(editing?'{name} updated':'{name} selected for your meeting',{name:p.name}))
  }
  async function rescan(){
    if(locked)return
    try{
      const list=displayConnections(await call<Provider[]>('providers'))
      setProviders(list)
      setAgenda(old=>refreshAgenda(old,list))
      report(t('Local agents found: {count}',{count:list.filter(p=>p.agent&&p.installed).length}))
    }catch(e){report(errorText(e))}
  }
  function rememberMenu(id:string,menu:import('./types').ModelMenu){
    setProviders(rows=>rows.map(p=>p.id===id&&p.agent?{...p,...menu}:p))
  }
  async function remove(p:Provider){
    try{
      await call('remove',{id:p.id})
      const list=providers.filter(v=>v.id!==p.id)
      setProviders(list)
      setAgenda(last=>refreshAgenda(last,list))
      if(prefs.planner===p.id)setPrefs(old=>({...old,planner:''}))
      report(t('{name} removed',{name:p.name}))
    }catch(e){report(errorText(e))}
  }
  function record(m:Member,a:Answer,action:string){
    const loggedModel=a.receipt?.reported||a.receipt?.configured||(m.model==='CLI default'&&m.defaultModel)||m.model
    const log={id:uid(),name:m.name,icon:m.icon,model:loggedModel,at:Date.now(),input:a.input,output:a.output,action}
    setLogs(old=>[log,...old].slice(0,15000))
  }
  useEffect(()=>{
    if(page==='meeting'&&active?.agenda.mode==='free'&&active.phase==='discussionDone')scroll.current?.scrollTo(0,0)
  },[page,active?.id,active?.phase,active?.agenda.mode])
  function update(data:Meeting){
    setMeetings(rows=>[data,...rows.filter(v=>v.id!==data.id)])
  }
  function run(m:Meeting,mode:'discuss'|'execute'|'retry',project?:Project){
    if(running.current)return
    for(const member of m.agenda.members){
      const p=byId(providers,member.id)
      if(!p||noModel(p)||(member.apiId&&!resolveRoute(providers,member))||(!p.agent&&!p.models.includes(member.model))||!!member.agent!==!!p.agent||member.base!==p.base){
        report(t('{name} changed or is unavailable. Reuse the setup and review the participants.',{name:member.name}));return
      }
    }
    if(mode==='discuss'){
      if(!prefs.saveMeetings)privateIds.current.add(m.id)
      update(m);open(m.id)
      setAgenda(draftAgenda(prefs))
    }
    const job=new CouncilRun(m,update,record)
    running.current=job;setLive(m.id)
    void job.start(mode,project).catch(e=>job.update({phase:'failed',error:errorText(e)})).finally(()=>{
      if(running.current===job){running.current=null;setLive('')}
    })
  }
  useEffect(()=>{
    const next:Disk={meetings:meetings.filter(m=>!privateIds.current.has(m.id)),prefs,logs}
    void call('saveState',next).then(()=>showError('')).catch(e=>showError(errorText(e)))
  },[meetings,prefs,logs])
  useEffect(()=>{
    void call('loaded').catch(()=>{})
    return ()=>window.clearTimeout(toastTimer.current)
  },[])
  useEffect(()=>{
    function menu(e:Event){
      const code=(e as CustomEvent<string>).detail
      if(document.querySelector('dialog[open]'))return
      if(code==='collapse')setCollapsed(s=>!s)
      else if(code==='new')create()
      else if(code==='add'){navigate('settings');add()}
      else if(code==='providers')navigate('settings',true)
      else if(['history','settings','usage'].includes(code))navigate(code as Page)
    }
    window.addEventListener('council-menu',menu)
    return ()=>window.removeEventListener('council-menu',menu)
  })
  const meetingAction=locked?t('In session'):agenda.question&&page!=='room'?t('Resume draft'):t('New meeting')
  const agentRunning=!!live||Object.values(seats).includes('ready')
  function nav(key:Page,icon:ReactNode){
    const label=t(pageNames[key])
    return <button key={key} aria-label={label} title={collapsed?label:undefined} aria-current={page===key?'page':undefined} className="nav-item" onClick={()=>navigate(key)}>
      {icon}{!collapsed&&label}
    </button>
  }
  return <LanguageContext.Provider value={copy}>
  <RoomTheme.Provider value={{room:getRoom(prefs.room),finish:finishValue(prefs.finish),choose:room=>setPrefs(current=>({...current,room}))}}>
  <div className={'app-frame '+(collapsed?'collapsed':'')}>
    <aside className="sidebar">
      <div className="wordmark">
        {!collapsed&&<><Brand size={30}/><span>AI Council</span></>}
        <button className="icon-btn sidebar-toggle" aria-expanded={!collapsed} aria-label={t('Toggle sidebar')} title={t('Toggle sidebar')} onClick={()=>setCollapsed(!collapsed)}><PanelLeft size={17}/></button>
      </div>
      <button aria-label={meetingAction} title={collapsed?meetingAction:undefined} aria-keyshortcuts="Meta+n" className={'new-meeting '+(page==='room'?'current':'')} onClick={create}>
        {locked?<Activity size={17}/>:<Plus size={18}/>}
        {!collapsed&&<>{meetingAction}<kbd aria-hidden="true">⌘N</kbd></>}
      </button>
      <nav>
        {nav('history',<Clock3 size={17}/>)}
        {nav('usage',<ChartNoAxesCombined size={17}/>)}
      </nav>
      {!collapsed&&meetings.length>0&&<div className="recent">
        <div className="section-caption">{t('Recent')}</div>
        {meetings.slice(0,12).map(m=><button className="recent-item" aria-current={page==='meeting'&&m.id===current?'page':undefined} key={m.id} onClick={()=>open(m.id)} title={title(m.agenda.question,120)}>
          {live===m.id?<Spin/>:<MessagesSquare size={14}/>}<span className="cut">{title(m.agenda.question)}</span>
        </button>)}
      </div>}
      <div className="sidebar-foot">
        <button className="nav-item activity-button" aria-label={t('Agent activity')} title={collapsed?t('Agent activity'):t('Running agents and process IDs')} onClick={()=>showActivity(true)}>
          <Activity size={17}/>{!collapsed&&t('Agent activity')}{agentRunning&&<i/>}
        </button>
        {nav('settings',<Settings2 size={17}/>)}
      </div>
    </aside>
    <main>
      {storageError&&<ErrorBox text={storageError}/>}
      <div ref={scroll} className={'viewport page-'+page}>
        {page==='room'&&<Room saveRoute={saveRoute} rememberMenu={rememberMenu} scenery={prefs.scenery!==false} seats={seats} preferred={prefs.planner} agenda={agenda} providers={choices} change={next=>setAgenda(prev=>({...prev,...next}))} settings={()=>navigate('settings')} motion={prefs.motion} begin={m=>run(m,'discuss')} record={record} locked={locked}/>}
        {page==='history'&&<History list={meetings} live={live} open={open} remove={id=>{setMeetings(list=>list.filter(m=>m.id!==id));privateIds.current.delete(id)}} create={create}/>}
        {page==='usage'&&<Usage logs={logs} clear={()=>setLogs([])}/>}
        {page==='settings'&&<Settings rescan={rescan} prefs={prefs} managing={managing} manage={setManaging}
          add={add} edit={showProvider} remove={remove} locked={locked} record={record}
          change={next=>{setPrefs(prev=>({...prev,...next}));if(!agenda.question&&('critique' in next||'match' in next||'planner' in next))setAgenda(prev=>({...prev,critique:next.critique??prev.critique,match:next.match??prev.match,planner:next.planner!==undefined?(memberOf(prev.members,next.planner)?.id||prev.members[0]?.id||''):prev.planner}))}} providers={providers} build={boot.build} report={report}/>}
        {page==='meeting'&&active&&<Session scenery={prefs.scenery!==false} summarize={()=>running.current?.summarize()} motion={prefs.motion} key={active.id} data={active} active={live===active.id} locked={locked} cancel={()=>running.current?.cancel()} retry={()=>run(active,'retry')} execute={(folder,team)=>run(team?{...active,roles:team}:active,'execute',folder)}
          redo={()=>{setAgenda(refreshAgenda(active.agenda,providers));navigate('room')}} report={report}/>}
      </div>
    </main>
    {activity&&<Processes providers={providers} close={()=>showActivity(false)}/>}
    {connection&&<ProviderDialog members={agenda.members} directory={boot.agentCatalog} providers={choices} editing={connection==='add'?undefined:connection} close={()=>showProvider(undefined)} saved={saveProvider}/>}
    {toast&&<div className="toast" role="status"><CircleCheck size={16}/><span>{copy.message(toast)}</span><button className="icon-btn sm" aria-label={t("Dismiss")} onClick={()=>notify('')}><X size={14}/></button></div>}
  </div>
  <Arrival enabled={prefs.intro!==false}/>
  </RoomTheme.Provider>
  </LanguageContext.Provider>
}
