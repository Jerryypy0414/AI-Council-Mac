import {useEffect,useState} from 'react'
import {ArrowRight,ChevronDown,Languages,Layers3,FileClock,FolderOpen,History as Clock,Plus,Trash2,ChartNoAxesCombined} from 'lucide-react'
import {call} from './bridge'
import {AssignmentMode} from './Room'
import {Personalization} from './Personalization'
import {Providers} from './Providers'
import type {ManageProps} from './Providers'
import {preference,useI18n} from './i18n'
import {AddButton,Brand,Confirm,FacePile,Logo,SearchBox,Toggle} from './shared'
import {compact,day,errorText,noModel,stamp,title,titles} from './types'
import type {Log,Meeting,Prefs} from './types'

export function History({list,open,remove,create,live}:{list:Meeting[];open:(id:string)=>void;remove:(id:string)=>void;create:()=>void;live?:string}){
  const {t,locale}=useI18n()
  const [filter,set]=useState('')
  const [confirm,check]=useState<Meeting>()
  const items=list.filter(m=>[m.agenda.question,...m.agenda.members.map(w=>w.name)].join(' ').toLowerCase().includes(filter.toLowerCase()))
  return <div className="content-page">
    <div className="page-head"><div><h1>{t("Meetings")}</h1><p>{t("Review decisions, execution reports and conversations.")}</p></div><button disabled={!!live} className="button primary" onClick={create}><Plus size={16}/>{t("New meeting")}</button></div>
    <SearchBox value={filter} onChange={set} placeholder={t("Search agendas or participants")}/>
    {items.length?<div className="history-list">{items.map((m,i)=><div key={m.id}>
      {(!i||day(items[i-1].updated,locale)!==day(m.updated,locale))&&<div className="section-caption">{day(m.updated,locale)}</div>}
      <div className="history-item">
        <button className="history-open" onClick={()=>open(m.id)}>
          <span><b className="cut">{title(m.agenda.question,110)}</b><small>{stamp(m.created,locale)} · {m.agenda.mode==='free'&&t('Free discussion')+' · '}{t(titles[m.phase])}</small></span><FacePile members={m.agenda.members}/><ArrowRight size={15}/>
        </button>
        <button className="icon-btn delete" title={t("Delete meeting")} aria-label={t("Delete meeting")} disabled={live===m.id} onClick={()=>check(m)}><Trash2 size={15}/></button>
      </div>
    </div>)}</div>:<div className="empty-page"><Clock/><h2>{filter?t('No matching meetings'):t('No meetings yet')}</h2><p>{filter?t('Try another agenda or participant.'):t('Start your first meeting to see it here.')}</p></div>}
    {confirm&&<Confirm title={t("Delete meeting?")} body={t('This removes the meeting and its notes from this Mac. Project files and usage totals are unchanged.')} action={t("Delete")} danger accept={()=>{remove(confirm.id);check(undefined)}} close={()=>check(undefined)}/>}
  </div>
}
export function Usage({logs,clear}:{logs:Log[];clear:()=>void}){
  const {t,locale,count}=useI18n()
  const [confirm,set]=useState(false)
  const [period,filter]=useState(30)
  const rows=logs.filter(l=>!period||l.at>Date.now()-period*86400000)
  const known=rows.filter(l=>l.input||l.output)
  const sum=(field:'input'|'output')=>rows.reduce((n,l)=>n+l[field],0)
  const byProvider=new Map<string,Log[]>()
  for(const row of rows){
    const key=row.name+'\n'+row.model
    const group=byProvider.get(key)||[]
    group.push(row);byProvider.set(key,group)
  }
  return <div className="content-page">
    <div className="page-head"><div><h1>{t("Usage")}</h1><p>{t("Successful model replies recorded on this Mac.")}</p></div>
      <div className="select"><select aria-label={t("Period")} value={period} onChange={e=>filter(Number(e.target.value))}><option value={7}>{t("Last 7 days")}</option><option value={30}>{t("Last 30 days")}</option><option value={0}>{t("All recorded")}</option></select><ChevronDown size={15}/></div>
    </div>
    <div className="totals">{[['Replies',rows.length],['Input tokens',sum('input')],['Output tokens',sum('output')]].map(([key,n],i)=><div key={key} className="panel"><small>{t(String(key))}</small><b>{i&&!known.length?'—':Number(n).toLocaleString(locale)}</b></div>)}</div>
    {!rows.length?<div className="empty-page"><ChartNoAxesCombined/><h2>{t("No replies in this period")}</h2><p>{t("Usage appears after a participant replies.")}</p></div>:<>
      <h3 className="subhead">{t("By provider")}</h3><div className="list-card">
        {[...byProvider.entries()].sort((a,b)=>b[1].length-a[1].length).map(([id,group])=>{
          const l=group[0],tokens=group.reduce((n,a)=>n+a.input+a.output,0)
          return <div key={id} className="usage-row"><Logo icon={l.icon} name={l.name} size={23}/><span><b>{l.name}</b><small>{l.model}</small></span>
            <div className="meter"><i style={{width:100*group.length/rows.length+'%'}}/></div>
            <small>{count(group.length,'{count} reply','{count} replies')}</small><b>{tokens?compact(tokens,locale)+' tokens':'—'}</b></div>
        })}
      </div>
      <h3 className="subhead">{t("Latest activity")}</h3>
      <div className="list-card">{rows.slice(0,40).map(l=><div key={l.id} className="usage-row"><Logo icon={l.icon} name={l.name} size={18}/><span><b>{l.name}</b><small>{t(l.action)}</small></span><small>{stamp(l.at,locale)}</small><b>{l.input+l.output?compact(l.input+l.output,locale)+' tokens':'—'}</b></div>)}</div>
    </>}
    <p className="disclosure">{t("Counts include role matching, meetings and manual tests. Some clients omit token counts. Setup probes, failed calls and unreported tokens are excluded. See your provider for billing.")}</p>
    {!!logs.length&&<button className="text-btn delete" onClick={()=>set(true)}><Trash2 size={14}/>{t("Clear usage history")}</button>}
    {confirm&&<Confirm title={t("Clear usage history?")} body={t("Delete all recorded usage on this Mac. This leaves your meetings and account billing unchanged.")} danger close={()=>set(false)} action={t("Clear history")} accept={()=>{clear();set(false)}}/>}
  </div>
}
type SettingsProps=ManageProps & {
  prefs:Prefs;change:(values:Partial<Prefs>)=>void;build:string;report:(message:string)=>void
  managing:boolean;manage:(open:boolean)=>void
}
export function Settings({prefs,change,build,report,managing,manage,...connections}:SettingsProps){
  const {t,count}=useI18n()
  const {providers,locked,add}=connections
  const [transition,animate]=useState(0)
  function pickLanguage(value:string){
    const choice=preference(value)
    if(choice===preference(prefs.language))return
    change({language:choice})
    if(!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)animate(previous=>previous+1)
  }
  useEffect(()=>{
    if(!transition)return
    const finish=window.setTimeout(()=>animate(0),720)
    return ()=>window.clearTimeout(finish)
  },[transition])
  const agents=providers.filter(p=>p.agent&&!noModel(p)).length
  const apis=providers.filter(p=>!p.agent).length
  return <div className="content-page settings">
    <div className="page-head"><div><h1>{t("Settings")}</h1></div></div>
    <div className="list-card preferences">
      <div className="setting-row language-row">
        <span className="pref-icon" aria-hidden>
          <Languages size={19}/>
          {transition>0&&<span key={transition} className="language-feedback" onAnimationEnd={e=>{
            if(e.animationName==='language-mark')animate(0)
          }}><Brand size={20}/></span>}
        </span>
        <div className="pref-info"><label htmlFor="language"><b>{t("Language")}</b></label><small>{t("Change the interface and menus on this Mac.")}</small></div>
        <div className="select"><select id="language" value={preference(prefs.language)} onChange={e=>pickLanguage(e.target.value)}>
          <option value="system">{t("Follow system")}</option>
          <option value="en" lang="en">English</option>
          <option value="zh-Hans" lang="zh-Hans">简体中文</option>
        </select><ChevronDown size={15}/></div>
      </div>
      <div className="setting-row">
        <span className="pref-icon"><Layers3 size={19}/></span>
        <div className="pref-info"><b>{t("Providers")}</b><small>{count(agents,'{count} local agent','{count} local agents')} · {count(apis,'{count} API connection','{count} API connections')}</small></div>
        <div className="pref-controls">
          <button className="button light" aria-expanded={managing} aria-controls={managing?'connections':undefined} onClick={()=>manage(!managing)}>
            {managing?t('Collapse'):t('Manage')}<ChevronDown size={14} className={managing?'reverse':''}/>
          </button>
          <AddButton disabled={locked} onClick={add}/>
        </div>
      </div>
      {locked&&<p className="settings-lock">{t("Finish or stop the active meeting before changing providers.")}</p>}
      {managing&&<Providers {...connections}/>}
    </div>
    <Personalization prefs={prefs} change={change}/>
    <h3 className="subhead">{t("Meeting defaults")}</h3>
    <div className="list-card">
      <div className="setting-row"><div><b>{t("Role assignment")}</b><small>{t("You can change assignments before every meeting.")}</small></div><AssignmentMode mode={prefs.match} change={match=>change({match})}/></div>
      <div className="setting-row"><div><b>{t("Preferred planner")}</b><small>{t("Used only if this participant is selected. The planner suggests roles.")}</small></div>
        <div className="select"><select aria-label={t("Preferred planner")} value={prefs.planner} onChange={e=>change({planner:e.target.value})}><option value="">{t("First selected")}</option>{providers.filter(p=>!noModel(p)).map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select><ChevronDown size={15}/></div>
      </div>
      <div className="setting-row"><div><b>{t("Peer review")}</b><small>{t("Each participant makes an additional call to review all proposals.")}</small></div><Toggle label={t("Default peer review")} checked={prefs.critique} onChange={critique=>change({critique})}/></div>
    </div>
    <h3 className="subhead">{t("Motion and storage")}</h3>
    <div className="list-card">
      <div className="setting-row"><div><b>{t("Opening animation")}</b><small>{t("Show the intro on launch and when reopening a closed window.")}</small></div><Toggle label={t("Opening animation")} checked={prefs.intro!==false} onChange={intro=>change({intro})}/></div>
      <div className="setting-row"><div><b>{t("Room animation")}</b><small>{t("Animate seating, movement and work at the meeting table.")}</small></div><Toggle label={t("Room animation")} checked={prefs.motion} onChange={motion=>change({motion})}/></div>
      <div className="setting-row"><div><b>{t("Free discussion scenery")}</b><small>{t("Animate the view outside each room during free discussion. Follows Reduce Motion.")}</small></div><Toggle label={t("Free discussion scenery")} checked={prefs.scenery!==false} onChange={scenery=>change({scenery})}/></div>
      <div className="setting-row"><div><b>{t("Save new meetings")}</b><small>{t("Keep agendas and replies locally. Turning this off preserves previous meetings and usage totals.")}</small></div><Toggle label={t("Save new meetings")} checked={prefs.saveMeetings} onChange={saveMeetings=>change({saveMeetings})}/></div>
      <div className="setting-row"><div><b>{t("Local data")}</b><small>{t("Provider settings and meeting notes are stored in Application Support. API credentials use Keychain.")}</small></div><button className="button light" onClick={()=>void call('showStorage').catch(e=>report(errorText(e)))}><FolderOpen size={15}/>{t("Show in Finder")}</button></div>
    </div>
    <div className="trust-line"><FileClock size={15}/>{t("Only the participants you select receive meeting requests. Their own account settings, retention policies and usage limits apply.")}</div>
    <small className="version"><span className="brand-name">AI Council</span> · {t('Version {build}',{build})} · macOS</small>
  </div>
}
