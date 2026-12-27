import {useI18n} from './i18n'
import {useEffect,useState} from 'react'
import type {ReactNode} from 'react'
import Markdown from 'react-markdown'
import gfm from 'remark-gfm'
import {ArrowRight,Check,ChevronDown,CircleCheck,Download,FileCode2,FolderOpen,MessageSquareText,RotateCw,Square,UsersRound} from 'lucide-react'
import {CopyButton,ErrorBox,Logo,MemberSelect,Modal,Spin} from './shared'
import {assignedRoles,busyPhase,canEdit,discussionEndLabels,discussionRounds,eligible,errorText,exportNotes,memberOf,roles,stamp,titles,validateTeam} from './types'
import {FloorClock} from './DiscussionLimit'
import {byTime,clockText,roundLimit,timeLimit,turns} from './discussion'
import type {Meeting,Member,Note,Roles,Step} from './types'
import {call} from './bridge'
import {Chamber} from './Chamber'
import {notesFor} from './engine'

export type Project={path:string;folder:string}
type Props={
  motion:boolean;data:Meeting; active:boolean; locked:boolean;cancel:()=>void; redo:()=>void
  scenery:boolean; summarize:()=>void; execute:(folder?:Project,team?:Roles)=>void; retry:()=>void; report:(message:string)=>void
}
function Approval({meeting,close,accept}:{meeting:Meeting;close:()=>void;accept:Props['execute']}){
  const {t}=useI18n()
  const {members,mode}=meeting.agenda
  const [team,setTeam]=useState(meeting.roles)
  const member=memberOf(members,team.executor)
  const valid=validateTeam(members,team)&&member&&canEdit(member)
  const [edit,setEdit]=useState(false)
  const [project,setProject]=useState<Project>()
  const [error,setError]=useState('')
  const [busy,setBusy]=useState(false)
  async function choose(){
    setError('');setBusy(true)
    try{
      const value=await call<Project>('selectFolder')
      if(value?.folder)setProject(value)
    }catch(e){setError(errorText(e))}
    finally{setBusy(false)}
  }
  return <Modal title={t("Approve execution")} description={member?t('Executor')+' · '+member.name:t('Choose the agents and reviewers for this decision.')} extra={member&&<div className="brand-tile"><Logo icon={member.icon} name={member.name}/></div>}
    className="authorize" close={()=>{if(!busy)close()}} actions={<><button className="button light" disabled={busy} onClick={close}>{t("Back")}</button>
    <button className="button primary" disabled={busy||!valid||(edit&&!project)} onClick={()=>accept(edit?project:undefined,team)}>{edit?t('Approve project edits'):t('Approve & execute')}<ArrowRight size={16}/></button></>}>
    {mode==='free'&&<div className="execution-roles">
      {roles.slice(1).map(r=><div key={r.key} className="role-row">
        <div><b>{t(r.name)}</b><small>{t(r.description)}</small></div>
        <MemberSelect disabled={busy} label={t(r.name)} options={eligible(members,r.key)} value={team[r.key]} onChange={id=>{
          setTeam({...team,[r.key]:id})
          if(r.key==='executor')setProject(undefined)
        }}/>
      </div>)}
      {team.executor&&team.executor===team.reviewer&&<div className="trust-line">{t('The executor will review its own work.')}</div>}
    </div>}
    {member&&<p className="copy-text">{t('Choose what {name} may do with the decision.',{name:member.name})}</p>}
    {['Deliver in meeting','Work in a project'].map((name,i)=><button key={i} className="option-row" aria-pressed={edit===!!i} onClick={()=>setEdit(!!i)}>
      {i?<FileCode2 size={19}/>:<MessageSquareText size={19}/>}<span><b>{t(name)}</b><small>{i?t('Allow the agent to inspect and edit a folder you choose.'):t('Return the finished work here without a project folder.')}</small></span><i>{edit===!!i&&<Check size={12}/>}</i>
    </button>)}
    {edit&&<button className="choose-file" onClick={()=>void choose()} disabled={busy}><FolderOpen size={16}/><span>{project?.path||t('Choose project folder…')}</span></button>}
    <ErrorBox text={error}/>
    <p className="disclosure">{edit?t('This agent can change files and may use its own tools under its configured permissions. Check your project backup.'):''} {t('The reviewer and supervisor receive the result as text. Provider usage may be billed.')}</p>
  </Modal>
}
function Elapsed({start}:{start:number}){
  const {t}=useI18n()
  const [at,set]=useState(Date.now())
  useEffect(()=>{const i=setInterval(()=>set(Date.now()),1000);return ()=>clearInterval(i)},[])
  const s=Math.max(0,Math.floor((at-start)/1000))
  return <span>{s>=60?Math.floor(s/60)+t('m '):''}{s%60}{t('s')}</span>
}
function NoteBlock({n,m,defaultOpen}:{n:Note;m:Member;defaultOpen:boolean}){
  const {t,locale}=useI18n()
  const [expanded,set]=useState<boolean>()
  const open=expanded??defaultOpen
  return <div className={'note '+n.status}>
    <div className="note-line">
      <button disabled={!n.text&&!n.error} aria-expanded={open} onClick={()=>set(!open)}>
        <Logo icon={m.icon} name={m.name} size={20}/><b className="cut">{m.name}</b>
        {n.status==='complete'?<><CircleCheck size={14} className="ok"/><small>{n.ended&&((n.ended-n.started)/1000).toFixed(1)+t('s')}</small></>:n.status==='pending'?<><Spin/><Elapsed start={n.started}/></>:<small>{t(n.status)}</small>}
        <span className="fill"/>
        {n.ready===true&&<span className="ready-to-close">{t('Ready to conclude')}</span>}
        {(n.text||n.error)&&<ChevronDown className={open?'reverse':''} size={15}/>}
      </button>
      {n.text&&<CopyButton text={n.text}/>}
    </div>
    {n.status==='complete'&&open&&<details className="receipt">
      <summary>{t("Request details")}<ChevronDown size={12}/></summary>
      <dl>
        <dt>{m.agent?t('Agent'):'API'}</dt><dd>{m.name}{n.receipt?.client?'  ·  '+n.receipt.client:''}</dd>
        {m.apiName&&<><dt>{t('Saved connection')}</dt><dd>{m.apiName}</dd></>}
        <dt>{t("Requested")}</dt><dd>{(n.receipt?.model||m.model)==='CLI default'?t('Client default'):n.receipt?.model||m.model}</dd>
        {n.receipt?.configured&&<><dt>{t("Client setting")}</dt><dd>{n.receipt.configured}</dd></>}
        <dt>{t("Reported model")}</dt><dd>{n.receipt?.reported||t('Not reported')}</dd>
        {(n.receipt?.effort||m.effort)&&<><dt>{t("Effort")}</dt><dd>{n.receipt?.effort||m.effort}</dd></>}
        {n.receipt?.route&&<><dt>{t("Gateway")}</dt><dd>{n.receipt.route}</dd></>}
        {n.receipt?.pid&&<><dt>{t("Local process")}</dt><dd>PID {n.receipt.pid}{n.receipt.protocol?' · '+n.receipt.protocol:''}{n.receipt.exitCode!==undefined?' · '+t('Exit')+' '+n.receipt.exitCode:''}</dd></>}
        {!!n.receipt?.fileCount&&<><dt>{t("Files saved by Council")}</dt><dd>{n.receipt.fileCount}</dd></>}
        {n.receipt?.session&&<><dt>{t("Session ID")}</dt><dd>{n.receipt.session}</dd></>}
        <dt>{t("Started")}</dt><dd>{new Date(n.started).toLocaleString(locale)}</dd>
        <dt>{t("Tokens")}</dt><dd>{n.input||n.output?t('{input} in  ·  {output} out',{input:n.input||0,output:n.output||0}):t('Not reported')}</dd>
      </dl>
      {m.agent&&<p>{t("Independent background call. The provider may omit this request from its chat history.")}</p>}
    </details>}
    {n.error&&open&&<ErrorBox text={n.error}/>}
    {n.text&&open&&<div className="markdown">
      <Markdown skipHtml remarkPlugins={[gfm]} components={{
        a:({children,href})=><span>{children}{href&&href!==children&&<code> {href}</code>}</span>,
        img:({alt})=><span>{alt}</span>,
        table:({children})=><div className="table-scroll"><table>{children}</table></div>
      }}>{n.text}</Markdown>
    </div>}
  </div>
}
function Action({icon,children,click,disabled}:{icon:ReactNode;children:ReactNode;click:()=>void;disabled?:boolean}){
  return <button className="button light" onClick={click} disabled={disabled}>{icon}{children}</button>
}
function DiscussionHistory({meeting:m,live,round}:{meeting:Meeting;live:boolean;round:number}){
  const {t}=useI18n()
  const [overrides,setOpen]=useState<Record<number,boolean>>({})
  return <section className="discussion-history" aria-label={t('Conversation')}>
    <h2>{t('Conversation')}</h2>
    {Array.from({length:round},(_,index)=>{
      const number=round-index
      const group=m.notes.filter(n=>n.round===number&&n.action==='Discussion')
      const complete=group.filter(n=>n.status==='complete').length
      // While the conversation is live, keep the most recent speaker within view.
      if(live)group.sort((a,b)=>(b.ended||Infinity)-(a.ended||Infinity))
      const open=overrides[number]??(number===round&&(live||!m.discussionEnd))
      return <div key={number} className="list-card round-card">
        <button className="round-heading" aria-expanded={open} onClick={()=>setOpen(o=>({...o,[number]:!open}))}>
          <b>{number===1?t('Round 1 · Opening views'):t('Round {round}',{round:number})}</b>
          <small>{t('{complete} of {count}',{complete,count:m.agenda.members.length})}</small>
          <ChevronDown size={16} className={open?'reverse':''}/>
        </button>
        {open&&group.map(n=><NoteBlock key={n.id} n={n} m={memberOf(m.agenda.members,n.who)!} defaultOpen/>)}
      </div>
    })}
  </section>
}
const stepNames:Record<Step,string>={Discussion:'Free discussion',Proposal:'Independent proposals','Peer review':'Peer review',Decision:'Council decision',Execution:'Execution',Review:'Review',Supervision:'Final assessment'}
export function Session({motion,scenery,data:m,active,locked,cancel,summarize,redo,execute,retry,report}:Props){
  const {t,locale,count,message}=useI18n()
  const [watch,setWatch]=useState(true)
  const [approving,setApprove]=useState(false)
  const members=m.agenda.members, owner=memberOf(members,m.roles.executor)
  const free=m.agenda.mode==='free'
  const steps=Array.from(new Set(m.notes.map(n=>n.action))).filter(action=>action!=='Discussion')
  const round=discussionRounds(m)
  const limit=roundLimit(m.agenda)
  const timed=free&&byTime(m.agenda)
  const pending=m.notes.filter(n=>n.status==='pending')
  const current=pending[0]?.action
  const decision=notesFor(m,'Decision')[0]?.text
  const canRetry=m.phase==='failed'&&!!m.failedPhase&&!(m.failedPhase==='Execution'&&m.project)
  const running=busyPhase(m)&&active
  const stopped=m.phase==='stopped'||m.phase==='failed'
  const debating=free&&m.phase==='discussing'
  const phaseTitle=debating?(m.discussionEnd?t('Writing the conclusion'):timed?t('Round {round}',{round:round||1}):t('Round {round} of {limit}',{round:round||1,limit})):t(current?stepNames[current]:titles[m.phase])
  const phaseInfo=debating&&m.wrapRequested&&!m.discussionEnd?t('Finishing the current exchange before summarizing…')
    :debating&&pending.length===1?t('{name} is responding',{name:memberOf(members,pending[0].who)?.name||''})
    :running?count(pending.length,'{count} active request','{count} active requests')
    :m.phase==='discussionDone'&&free&&m.discussionEnd?t(discussionEndLabels[m.discussionEnd])
    :m.phase==='decided'&&owner?t('Waiting for your approval')+' · '+owner.name
    :m.phase==='discussionDone'?t('All participants are discussion-only models.')
    :m.phase==='done'?t('The executor, reviewer and supervisor have finished.'):m.error&&message(m.error)
  const mayExecute=decision&&((m.phase==='decided'&&owner&&canEdit(owner))||(free&&m.phase==='discussionDone'&&members.some(canEdit)))
  const floor=running&&watch&&debating
  const history=free&&round>0&&<DiscussionHistory meeting={m} live={debating} round={round}/>
  const room=running&&watch&&<Chamber members={members} animated={motion} working={pending.map(n=>n.who)} free={debating} scenery={scenery} concluding={!!m.discussionEnd} started={m.created}/>
  return <div className={'content-page session'+(free?' free-session':'')+(floor?' showing-floor':'')}>
    <header className="session-head">
      <span className={'state-pill '+(stopped?'bad':'good')}><i/>{t(titles[m.phase])}</span>
      <small>{stamp(m.created,locale)}</small><span className="fill"/>
      {running&&<Action icon={<UsersRound size={15}/>} click={()=>setWatch(!watch)}>{watch?t('Hide room'):t('Show room')}</Action>}
      <Action icon={<Download size={15}/>} click={()=>void call<boolean>('export',{text:exportNotes(m,t,locale)}).then(ok=>{if(ok)report('Meeting exported')}).catch(e=>report(errorText(e)))}>{t("Export")}</Action>
      {!running&&<Action icon={<RotateCw size={14}/>} disabled={locked} click={redo}>{t("Reuse setup")}</Action>}
    </header>
    <h1 className="agenda-title">{m.agenda.question}</h1>
    <details className="roll"><summary><UsersRound size={15}/>{count(members.length,'{count} participant','{count} participants')}<span>·</span>{free?t('Free discussion'):m.agenda.match==='manual'?t('Manual roles'):t('AI match')}<ChevronDown size={15}/></summary>
      <div className="role-list">{members.map(w=><div key={w.id}><Logo icon={w.icon} name={w.name} size={17}/><b>{w.name}</b>
        <span>{[w.specialty,...assignedRoles(m).filter(a=>m.roles[a.key]===w.id).map(a=>t(free&&a.key==='chair'?'Summarizer':a.name))].filter(Boolean).join(' · ')||t('Contributor')}</span>
      </div>)}</div>
      {m.reason&&<p>{m.reason==='Adjusted by you.'?t('Adjusted by you.'):m.reason}</p>}
    </details>
    {m.project&&<p className="project-path"><FolderOpen size={16}/>{m.project}</p>}
    <div className="live-action">
      <div aria-live="polite">
        <b>{phaseTitle}</b>
        <small>{phaseInfo}</small>
      </div>
      {debating&&timed&&!!m.discussionDeadline&&!m.discussionEnd&&<FloorClock end={m.discussionDeadline} total={timeLimit(m.agenda)*60000}/>}
      {debating&&!timed&&!m.discussionEnd&&<span className="round-meter" aria-hidden>
        {Array.from({length:limit},(_,i)=><i key={i} className={i+1<round?'past':i+1===round?'now':''}/>)}
      </span>}
      {running&&<span className="session-actions">
        {debating&&!m.discussionEnd&&<Action disabled={m.wrapRequested} icon={<MessageSquareText size={15}/>} click={summarize}>{t("Summarize now")}</Action>}
        <Action icon={<Square size={13}/>} click={cancel}>{t("Stop")}</Action>
      </span>}
      {canRetry&&<Action disabled={locked} icon={<RotateCw size={14}/>} click={retry}>{t("Retry failed")}</Action>}
      {mayExecute&&<button className="button primary" disabled={locked} onClick={()=>setApprove(true)}>{t(free?'Assign execution':'Review execution')}<ArrowRight size={15}/></button>}
    </div>
    {floor?<div className="floor-layout">{room}{history}</div>:room}
    {free&&decision&&<section className="conclusion">
      <div className="conclusion-heading"><CircleCheck size={18}/><h2>{t('Final conclusion')}</h2>
        <small>{t('{count} rounds',{count:round})} · {t('{count} contributions',{count:turns(m).length})}{timed&&m.discussionElapsed!=null?' · '+clockText(m.discussionElapsed):''}</small>
      </div>
      <NoteBlock n={notesFor(m,'Decision')[0]} m={memberOf(members,m.roles.chair)!} defaultOpen={true}/>
    </section>}
    {steps.map((step,i)=>{
      if(free&&step==='Decision'&&(decision||debating))return null
      const group=m.notes.filter(n=>n.action===step)
      const complete=group.filter(n=>n.status==='complete').length
      const parallel=step==='Proposal'||step==='Peer review'
      return <section key={step} className="note-group">
        <h2><span className="step-index">{String(i+1).padStart(2,'0')}</span>{t(stepNames[step])}{parallel&&<small>{t('{complete} of {count}',{complete,count:members.length})}</small>}</h2>
        <div className="list-card">{group.map(n=><NoteBlock key={n.id} n={n} m={memberOf(members,n.who)!}
          defaultOpen={!parallel||!!n.error||steps.at(-1)===step}/>)}</div>
      </section>
    })}
    {!floor&&history}
    {approving&&mayExecute&&<Approval meeting={m} close={()=>setApprove(false)} accept={(project,team)=>{setApprove(false);execute(project,team)}}/>}
  </div>
}
