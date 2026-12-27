import {ModelSource} from './ModelSource'
import {useI18n} from './i18n'
import {useEffect,useRef,useState} from 'react'
import {ArrowRight,Check,ChevronDown,Headset,Link2,MessagesSquare,Plus,RotateCw,SlidersHorizontal,Sparkles,UserRoundCog,UserRoundMinus} from 'lucide-react'
import {Chamber,useFloorDrag} from './Chamber'
import {validModel} from './Models'
import {normalized} from './projection'
import {seatLabel} from './standby'
import type {Seats} from './standby'
import {Calls} from './bridge'
import {DiscussionLimit} from './DiscussionLimit'
import {byTime,discussionRoles,roundLimit,timeLimit,summarySeat} from './discussion'
import {assignmentPrompt,meeting,readAssignment} from './engine'
import {searchable} from './providerCatalog'
import {ErrorBox,Logo,MemberSelect,Modal,SearchBox,Spin,Toggle} from './shared'
import {blankRoles,byId,canEdit,compatibleAPI,eligible,errorText,makeMember,memberModel,memberOf,neededRoles,noModel,shortName,validateTeam} from './types'
import type {Agenda,Answer,Meeting,Member,ModelMenu,Provider,Roles} from './types'

type RecordReply=(member:Member,answer:Answer,action:string)=>void
type Remember=(id:string,menu:ModelMenu)=>void
type RoomProps={
  rememberMenu:Remember; saveRoute:(m:Member)=>void
  seats:Seats; preferred:string; agenda:Agenda; providers:Provider[]; change:(next:Partial<Agenda>)=>void; settings:()=>void
  scenery:boolean; motion:boolean; begin:(data:Meeting)=>void; record:RecordReply; locked:boolean
}
export function AssignmentMode({mode,change}:{mode:Agenda['match'];change:(m:Agenda['match'])=>void}){
  const {t}=useI18n()
  return <div className="segments">
    <button aria-pressed={mode==='auto'} onClick={()=>change('auto')}><Sparkles size={15}/>{t("AI match")}</button>
    <button aria-pressed={mode==='manual'} onClick={()=>change('manual')}><SlidersHorizontal size={14}/>{t("Manual")}</button>
  </div>
}
function Customize({member,provider,providers,close,save,seated,rememberMenu}:{providers:Provider[];rememberMenu:Remember;member:Member;provider:Provider;seated:boolean;close:()=>void;save:(m:Member)=>void}){
  const {t}=useI18n()
  const [m,set]=useState(member)
  const [refreshing,setRefreshing]=useState(false)
  return <Modal wide title={m.name} description={canEdit(m)?t('Agent · Discussion and execution'):t('API · Discussion only')} extra={<span className="brand-tile"><Logo icon={m.icon} name={m.name}/></span>} close={close}
    actions={<><button className="button light" onClick={close}>{t("Cancel")}</button><button className="button primary" disabled={refreshing||!validModel(m)} onClick={()=>save(m)}><Check size={15}/>{seated?t('Apply to meeting'):t('Apply & join')}</button></>}>
    <div className="fields">
      <ModelSource providers={providers} remember={rememberMenu} m={m} provider={provider} update={set} busy={setRefreshing} autoDiscover={m.id!=='opencode'||!providers.some(compatibleAPI)}/>
      <label className="field">{t("Perspective")}<input data-focus="" placeholder={t("e.g. Robotics engineer")} maxLength={90} value={m.specialty} onChange={e=>set({...m,specialty:e.target.value})}/></label>
      <label className="field">{t("Instructions for this participant")}<textarea rows={3} maxLength={1500} placeholder={t("What should this participant focus on?")} value={m.brief} onChange={e=>set({...m,brief:e.target.value})}/></label>
      {canEdit(m)&&<label className="field">{t("Execution cost")}<div className="select"><select aria-label={t("Execution cost")} value={m.cost||'unspecified'} onChange={e=>set({...m,cost:e.target.value as Member['cost']})}>
        <option value="unspecified">{t("Unspecified")}</option><option value="plan">{t("Included in my plan")}</option><option value="low">{t("Lower cost")}</option><option value="metered">{t("Metered")}</option>
      </select><ChevronDown size={15}/></div><small>{t("AI match prefers capable agents you mark as included or lower cost. Actual charges depend on your account.")}</small></label>}
    </div>
  </Modal>
}

function ReviewRoles({agenda,close,begin,record}:{agenda:Agenda;close:()=>void;begin:(m:Meeting)=>void;record:RecordReply}){
  const {t,count}=useI18n()
  const [team,setTeam]=useState<Roles>(blankRoles)
  const [reason,setReason]=useState('')
  const [busy,setBusy]=useState(agenda.match==='auto')
  const [error,setError]=useState('')
  const [adjusted,adjust]=useState(false)
  const [manual,setManual]=useState(agenda.match==='manual')
  const running=useRef<Calls|null>(null)
  const members=agenda.members
  const planner=memberOf(members,agenda.planner)
  const seats=neededRoles(members)
  const executor=memberOf(members,team.executor)
  const labelled=members.map(m=>m.specialty?{...m,name:m.name+' · '+m.specialty}:m)
  async function request(){
    const calls=new Calls()
    running.current?.stop();running.current=calls
    setBusy(true);setError('');setReason('');setManual(false)
    try{
      if(!planner)throw new Error('Select a planner for this meeting.')
      const answer=await calls.ask(planner,assignmentPrompt(agenda))
      if(calls.stopped)return
      record(planner,answer,'Role assignment')
      const {team,reason}=readAssignment(answer.text,members)
      setTeam(team);setReason(reason);adjust(false)
    }catch(e){if(!calls.stopped)setError(errorText(e))}
    finally{if(!calls.stopped)setBusy(false)}
  }
  useEffect(()=>{
    if(agenda.match==='auto')void request()
    return ()=>running.current?.stop()
  },[])
  function switchToManual(){running.current?.stop();setBusy(false);setManual(true);setError('');setReason('')}
  function confirm(){
    if(busy||!validateTeam(members,team))return
    const data=meeting({...agenda,match:manual?'manual':'auto'},team,adjusted?'Adjusted by you.':reason)
    begin(data)
  }
  return <Modal title={busy?t('Matching roles'):manual?t('Assign roles'):t('Review roles')}
    description={busy?t('Your selected planner is reading the agenda.'):t('Assignments apply only to this meeting.')}
    extra={<span className="brand-tile lilac">{busy?<Spin/>:manual?<UserRoundCog size={20}/>:<Sparkles size={20}/>}</span>}
    close={close} wide className="roles-confirm" actions={<>
      <button className="button light" onClick={close}>{t("Back")}</button>
      {busy||error?<button className="button primary" onClick={switchToManual}>{t("Assign manually")}</button>:<button className="button primary" disabled={!validateTeam(members,team)} onClick={confirm}>{t("Start meeting")} <ArrowRight size={16}/></button>}
    </>}>
    {busy?<div className="assigning">{planner&&<Logo icon={planner.icon} name={planner.name} size={34}/>}<b>{t('{name} is matching roles',{name:planner?.name||''})}</b><div className="loader-line"/></div>:<>
      <ErrorBox text={error}/>
      {error&&<button className="text-btn" onClick={()=>void request()}><RotateCw size={14}/>{t("Try again")}</button>}
      {reason&&!adjusted&&<div className="callout"><Sparkles size={15}/><span>{reason}</span></div>}
      {seats.map(r=><div key={r.key} className="role-row">
        <div><b>{t(r.name)}</b><small>{t(r.description)}</small></div>
        <MemberSelect options={eligible(labelled,r.key)} label={t(r.name)} value={team[r.key]} onChange={id=>{setTeam({...team,[r.key]:id});adjust(true);if(error)setManual(true);setError('')}}/>
      </div>)}
      <div className="trust-line"><MessagesSquare size={16}/><span>{count(members.length,'One participant will receive your agenda.','{count} participants will receive your agenda.')} {seats.length===1?t('This meeting ends with the decision. Add an agent to enable execution.'):executor?t('{name} can execute only after you approve the decision.',{name:executor.name}):t('Only an agent can execute. You approve the decision first.')}</span></div>
      {team.executor&&team.executor===team.reviewer&&<div className="trust-line">{t("The executor will review its own work.")}</div>}
    </>}
  </Modal>
}

export function Room({rememberMenu,saveRoute,seats,preferred,agenda,providers,change,settings,motion,scenery,begin,record,locked}:RoomProps) {
  const {t,locale,language,effort}=useI18n()
  const [editing,setEditing]=useState<Member>()
  const [roles,setRoles]=useState(false)
  const [search,setSearch]=useState('')
  const {members,question,match,planner}=agenda
  const apiId=memberOf(members,'opencode')?.apiId
  const shared=apiId?memberOf(members,apiId):undefined
  const query=searchable(search)
  const available=providers.filter(p=>!noModel(p))
  const matches=(value?:string)=>!!value&&searchable(value).includes(query)
  // Keep one seat per connection. Searching never changes a seated model.
  const visible=providers.flatMap(p=>{
    const member=memberOf(members,p.id)||makeMember(p)
    if(!query||[p.name,p.client,p.defaultModel,member.model,member.apiName,member.specialty,p.route,
      p.agent?t('Agent'):'API',...(p.agent?[]:[p.base])].some(matches))return [{p,member,hit:''}]
    const hit=member.apiId?undefined:p.models.find(id=>id!=='CLI default'&&(matches(id)||matches(p.modelNames?.[id])))
    return hit?[{p,member,hit}]:[]
  })
  const candidates=visible.filter(({p})=>!noModel(p))
  const free=agenda.mode==='free'
  const limit=roundLimit(agenda)
  const timed=byTime(agenda)
  const ready=!!question.trim()&&members.length>=(free?2:1)&&!locked&&!members.some(m=>m.agent&&seats[m.id]==='starting')
  function start(){
    if(!ready)return
    if(!free){setRoles(true);return}
    const team=discussionRoles(agenda)
    begin(meeting({...agenda,roundLimit:limit,durationMinutes:timeLimit(agenda),summarizer:team.chair},team,''))
  }
  const plannerName=memberOf(members,planner)?.name||members[0]?.name
  const plannerLabel=plannerName&&Array.from(plannerName).length>19?Array.from(plannerName).slice(0,18).join('')+'…':plannerName
  const roleHint=members.length&&!members.some(canEdit)
    ?t('Discussion only. Add an agent to enable task execution.')
    :match==='manual'
      ?t('Choose each role yourself. Only agents can execute tasks.')
      :plannerLabel
        ?t('{name} will receive your agenda and suggest roles for you to review.',{name:plannerLabel})
        :t('Review AI suggestions before starting.')
  const all=candidates.length>0&&candidates.every(({p})=>!!memberOf(members,p.id))
  const update=(list:Member[])=>{
    const next=normalized(list)
    const prior=memberOf(next,planner)?.id
    const prefer=memberOf(next,preferred)?.id
    change({members:next,planner:prefer&&!memberOf(members,preferred)?prefer:prior||next[0]?.id||''})
  }
  const remove=(id:string)=>update(members.filter(m=>m.id!==id))
  const place=(m:Member,slot:number)=>{
    const seated=memberOf(members,m.id)
    if(members.length+(seated?0:1)>8){
      const next=members.filter(w=>w.id!==m.id)
      next.splice(slot,0,seated||m)
      update(next)
      return
    }
    update(seated?members.map(w=>w.id===m.id?{...w,seat:slot}:w):[...members,{...m,seat:slot}])
  }
  const drag=useFloorDrag(members,place,remove)
  const toggle=(p:Provider)=>update(memberOf(members,p.id)?members.filter(m=>m.id!==p.id):[...members,makeMember(p)])
  const selectedNames=new Set(candidates.map(({p})=>p.id))
  const selectVisible=()=>{
    if(all)update(members.filter(m=>!selectedNames.has(m.id)))
    else update([...members,...candidates.filter(({p})=>!memberOf(members,p.id)).map(({p,hit})=>hit?{...makeMember(p),model:hit}:makeMember(p))])
  }
  const customize=(id:string)=>{
    const provider=byId(providers,id)
    if(provider&&!noModel(provider))setEditing(memberOf(members,id)||makeMember(provider))
  }
  const editingProvider=editing&&byId(providers,editing.id)
  return <div className={'room'+(free?' free-room':'')}>
    <div className="room-left">
      <Chamber members={members} free={free} scenery={scenery&&!editing} animated={motion&&!roles&&!editing} focus={customize} seats={seats} remove={remove} drag={drag}/>
      <section className="composer panel">
        <div className="composer-label"><label htmlFor="agenda">{t("Meeting agenda")}</label>
          {question.length>=8000&&<small>{question.length.toLocaleString(locale)} / 10,000</small>}
          <button type="button" className="free-toggle" role="switch" aria-checked={free} aria-label={t('Free discussion')}
            title={t('Everyone responds to one another until the group is ready to conclude.')}
            onClick={()=>change({mode:free?'structured':'free'})}>
            <MessagesSquare size={15}/>{t('Free discussion')}<span aria-hidden><i/></span>
          </button>
        </div>
        <textarea id="agenda" value={question} onChange={e=>change({question:e.target.value})} maxLength={10000}
          placeholder={free?t('What should everyone discuss?'):t("What would you like the council to work on?")} onKeyDown={e=>{if(e.key==='Enter'&&e.metaKey&&ready&&!e.nativeEvent.isComposing){e.preventDefault();start()}}}/>
        <div className="compose-bar">
          {free?<span className="discussion-cost" title={t('Includes the final summary. One turn may involve several billable model requests.')}>
            {members.length<2?t('Select at least two participants.'):timed?t('{count} min + summary · usage may be billed',{count:timeLimit(agenda)}):t('Up to {count} turns · usage may be billed',{count:members.length*limit+1})}
          </span>:members.length>1&&<div className="peer-option" title={t("Each participant reviews the anonymized proposals before the chair decides.")}><Toggle label={t("Peer review")} checked={agenda.critique} onChange={critique=>change({critique})}/>{t("Peer review")}</div>}
          <button className="button primary review" title={free?t('Start discussion (⌘ Enter)'):t("Review roles (⌘ Enter)")} disabled={!ready} onClick={start}>{free?t('Start discussion'):match==='manual'?t('Assign roles'):t('Review roles')}<ArrowRight size={17}/></button>
        </div>
      </section>
    </div>
    <div className="room-side panel">
      <section className="participant-panel">
        <div className="section-title"><h2>{t("Participants")}{members.length>0&&<span className="counter">{members.length}</span>}</h2>
          <button type="button" className="text-btn" aria-controls="meeting-participants" disabled={!candidates.length} onClick={selectVisible} title={query?t('Applies to matching connections only'):undefined}>{all?t('Clear'):t('Select all')}</button>
        </div>
        {!!available.length&&<div className="roster-search"><SearchBox value={search} onChange={setSearch} placeholder={t('Search agents or models')}/></div>}
        {shared&&<div className="shared-api">
          <Link2 size={14}/>
          <span className="cut" role="status" title={t('OpenCode and {name} each send requests to this API.',{name:shared.name})}>
            {t('{name} · 2 seats',{name:shared.name})}
          </span>
          <button type="button" aria-label={t('Remove the separate {name} seat',{name:shared.name})}
            title={t('Remove the separate {name} seat',{name:shared.name})} onClick={()=>remove(shared.id)}>
            <UserRoundMinus size={13}/>{t('Unseat API')}
          </button>
        </div>}
        <div id="meeting-participants" className="participant-list">
          {!!query&&!visible.length&&<p className="empty-roster">{t('No matching connections')}</p>}
          {visible.map(({p,member:m,hit})=>{
            const selected=!!memberOf(members,p.id)
            const model=noModel(p)?t('Not installed'):m.model==='CLI default'&&!m.defaultModel?t('Client default'):memberModel(m)
            const detail=m.effort?' · '+(language==='en'?m.effort:effort(m.effort)):''
            const status=!canEdit(m)?t('Discussion only'):selected?t(seatLabel(seats[m.id])):''
            const caption=noModel(p)?model:hit?t('Available · {model}',{model:hit}):[m.apiId?m.apiName:status,(m.specialty||model)+detail].filter(Boolean).join(' · ')
            const showMatch=()=>setEditing({...m,model:hit,effort:''})
            return <div key={p.id} className={'participant '+(selected?'selected':'')+(noModel(p)?' unavailable':'')}>
              <button className="pick-person" role="checkbox" aria-checked={selected} aria-label={p.name} disabled={noModel(p)} onClick={()=>hit?showMatch():toggle(p)} onPointerDown={e=>drag.start(e,hit&&!selected?{...m,model:hit,effort:''}:m,false)} title={hit?t('Choose this model'):selected?t('Drag to move or click to remove'):t('Drag to the meeting room or click to join')}>
                <Logo icon={p.icon} name={p.name} size={27}/>
                <span className="identity"><span className="person-name"><b className="cut" title={p.name}>{p.name}</b>
                  {canEdit(m)?<span className="agent-indicator" title={t('Agent · Discussion and execution')}><Headset size={13}/></span>:<span className="api-indicator" title={t('API · Discussion only')}>API</span>}</span><small className="cut" title={m.specialty?caption+' · '+model:caption}>{selected&&m.agent&&<i className={'process-dot '+seats[m.id]}/>}{caption}</small></span>
                <span className="join-sign" aria-hidden>{selected?<Check size={15} strokeWidth={2.6}/>:<Plus size={16}/>}</span>
              </button>
              <button className="icon-btn details" title={p.name+' · '+t('Model and instructions')} aria-label={t('Model settings for {name}',{name:shortName(p.name)})} disabled={noModel(p)} onClick={()=>hit?showMatch():customize(p.id)}><SlidersHorizontal size={14}/></button>
            </div>
          })}
        </div>
        {!available.length&&<button className="text-btn" onClick={settings}>{t("Connect a provider in Settings")}</button>}
      </section>
      <section className="role-panel">
        {free?<div className="discussion-options">
          <div className="section-title"><h2>{t("Discussion settings")}</h2></div>
          <DiscussionLimit agenda={agenda} change={change}/>
          <div className="planner-row"><span>{t('Summarizer')}</span>
            <MemberSelect label={t('Summarizer')} disabled={!members.length} value={summarySeat(agenda)?.id||''} options={members} onChange={summarizer=>change({summarizer})}/>
          </div>
          <p className="role-help">{timed?t('When time runs out, unfinished turns stop and the summary uses completed replies. The group can finish early.'):t('Everyone shares a view, then takes turns responding. The group can wrap up early and keep disagreements in the conclusion.')}</p>
        </div>:<>
        <div className="section-title"><h2>{t("Role assignment")}</h2></div>
        <AssignmentMode mode={match} change={match=>change({match})}/>
        {match==='auto'&&members.length>1&&<div className="planner-row"><span>{t("Planner")}</span><MemberSelect label={t("Role planner")} value={planner} options={members} onChange={planner=>change({planner})}/></div>}
        <p className="role-help" title={plannerLabel!==plannerName&&match==='auto'?plannerName:undefined}>{roleHint}</p>
        </>}
      </section>
    </div>
    {editing&&editingProvider&&<Customize providers={providers} rememberMenu={rememberMenu} seated={!!memberOf(members,editing.id)} member={editing} provider={editingProvider} close={()=>setEditing(undefined)} save={m=>{saveRoute(m);update(memberOf(members,m.id)?members.map(a=>a.id===m.id?m:a):[...members,m]);setEditing(undefined)}}/>}
    {roles&&<ReviewRoles agenda={agenda} close={()=>setRoles(false)} record={record} begin={m=>{setRoles(false);begin(m)}}/>}
  </div>
}
