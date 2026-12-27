import {initialLook} from './appearance'
import type {VisualPrefs} from './appearance'
export type Wire = 'chat'|'responses'|'anthropic'|'gemini'|'ollama'
export interface ModelMenu {
  models:string[];modelNames?:Record<string,string>;efforts?:Record<string,string[]>
  defaultModel?:string;defaultEffort?:string;route?:string;modelSource?:string
}
export type AgentItem={id:string;name:string;icon:string;command:string;aliases?:string[]}
export type SavedRoute={apiId:string;apiName:string;apiBase:string;model:string}
export interface Provider extends ModelMenu {
  preferredRoute?:SavedRoute
  acp?:boolean;client?:string
  id:string; name:string; icon:string; wire:Wire|'cli'
  agent?:boolean; files?:boolean; installed?:boolean; base?:string; headerNames?:string[]; hasSecret?:boolean; checked?:string
}
export type Member = Pick<Provider,'id'|'name'|'icon'|'agent'|'files'|'base'> & {apiId?:string;apiName?:string;apiBase?:string;rememberAPI?:boolean;model:string; defaultModel?:string; effort?:string; brief:string; specialty:string; seat?:number; cost?:'unspecified'|'plan'|'low'|'metered'}
export type Roles = {chair:string; executor:string; reviewer:string; supervisor:string}
export type Role = keyof Roles
export interface Agenda {
  question:string; members:Member[]; match:'auto'|'manual'; planner:string; critique:boolean
  mode?:'structured'|'free'; roundLimit?:number; limitMode?:'rounds'|'time'; durationMinutes?:number; summarizer?:string
}
export type DiscussionEnd = 'time'|'ready'|'limit'|'repeated'|'requested'
export type Step = 'Discussion'|'Proposal'|'Peer review'|'Decision'|'Execution'|'Review'|'Supervision'
export type Phase = 'discussing'|'paused'|'failed'|'decided'|'discussionDone'|'executing'|'done'|'stopped'
export type Receipt={type:'agent'|'api';client:string;model:string;pid?:number;fileCount?:number;exitCode?:number;session?:string;protocol?:string;reported?:string;effort?:string;configured?:string;route?:string}
export type Note = {
  id:string; who:string; action:Step; started:number; ended?:number
  text?:string; error?:string; status:'pending'|'complete'|'failed'|'stopped'|'skipped'
  input?:number;output?:number;receipt?:Receipt;round?:number;ready?:boolean
}
export type Meeting = {
  id:string; agenda:Agenda; roles:Roles; reason:string; created:number; updated:number; notes:Note[]
  phase:Phase; discussionDeadline?:number; discussionElapsed?:number; project?:string; error?:string; failedPhase?:Step; paused?:boolean; wrapRequested?:boolean; discussionEnd?:DiscussionEnd
}
export type Log = {id:string; name:string; icon:string; model:string; at:number; input:number; output:number; action:string}
export interface Prefs extends VisualPrefs {openCode?:SavedRoute;language?:import('./i18n').LanguagePreference;room?:import('./roomStyles').RoomId;intro?:boolean;motion:boolean; scenery?:boolean; critique:boolean; planner:string; match:'auto'|'manual'; saveMeetings:boolean}
export interface Disk {meetings:Meeting[]; logs:Log[]; prefs:Prefs}
export type Answer = {text:string; input:number; output:number;receipt?:Receipt}
export type Page = 'room'|'history'|'usage'|'settings'|'meeting'
export type Draft = {
  id?:string; name:string; icon:string; wire:Wire; base:string; models:string[]
  efforts?:ModelMenu['efforts']; key:string; reuseKey:boolean; headers:{name:string;value:string;reuse:boolean}[]; verify:boolean
}
export const names:Record<Wire,string> = {chat:'OpenAI Chat Completions',responses:'OpenAI Responses',anthropic:'Anthropic Messages',gemini:'Gemini Generate Content',ollama:'Ollama Chat'}
export const roles: {key:Role;name:string;description:string}[]=[
  {key:'chair',name:'Chair',description:'Reconciles proposals and writes the decision.'},
  {key:'executor',name:'Executor',description:'Carries out the plan after your approval.'},
  {key:'reviewer',name:'Reviewer',description:'Checks the work against the decision.'},
  {key:'supervisor',name:'Supervisor',description:'Audits risks and gives a final assessment.'}
]
export const blankRoles=():Roles=>({chair:'',executor:'',reviewer:'',supervisor:''})
// Tidy historical preset names for display. Never rename saved profiles,
// change credentials or collapse two separately configured connections.
export function displayConnections(list:Provider[]):Provider[]{
  return list.map(p=>{
    if(p.agent)return p
    const label=({qwen:'Qwen',deepseek:'DeepSeek',grok:'Grok'} as Record<string,string>)[p.icon]
    return label&&p.name===label+' API'&&!list.some(other=>other.name===label)?{...p,name:label}:p
  })
}
export const makeMember=(p:Provider):Member=>({id:p.id,name:p.name,icon:p.icon,model:p.models[0],defaultModel:p.defaultModel,agent:p.agent,base:p.base,files:p.files,brief:'',specialty:'',
  ...(p.id==='opencode'&&p.agent&&p.preferredRoute?{...p.preferredRoute,cost:'metered' as const,rememberAPI:true}:{})})
export const compatibleAPI=(p:Provider)=>!p.agent&&p.wire==='chat'&&!!p.base&&p.models.some(validLinkModel)
export function validLinkModel(id:string){return /^[A-Za-z0-9][A-Za-z0-9_.:/@+()\[\]-]{0,156}$/.test(id)}
export function resolveRoute(list:Provider[],m:Partial<SavedRoute>){
  const p=list.find(p=>p.id===m.apiId)
  if(p&&compatibleAPI(p)&&m.model&&validLinkModel(m.model)&&p.models.includes(m.model)&&(!m.apiBase||m.apiBase===p.base)){
    return {apiId:p.id,apiName:p.name,apiBase:p.base!,model:m.model}
  }
}
export function withoutRoute(m:Member):Member{
  const {apiId,apiName,apiBase,rememberAPI,...native}=m
  return native
}
export const memberOf=(members:Member[],id:string)=>members.find(m=>m.id===id)
export const title=(s:string,len=62)=>{const t=s.trim().replace(/\s+/g,' ');return t.length>len?t.slice(0,len)+'…':t}
export const uid=()=>crypto.randomUUID?.()??Array.from(crypto.getRandomValues(new Uint8Array(16)),n=>n.toString(16).padStart(2,'0')).join('')
export const canEdit=(m:Member)=>!!m.agent&&m.files!==false
export const memberModel=(m:Member)=>m.model==='CLI default'?(m.defaultModel||'Client default'):m.model
export const stamp=(ms:number,locale='en-US')=>new Date(ms).toLocaleString(locale,{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'})
export const day=(ms:number,locale='en-US')=>new Date(ms).toLocaleDateString(locale,{month:'short',day:'numeric',year:'numeric'})
export const compact=(n:number,locale='en-US')=>new Intl.NumberFormat(locale,{notation:'compact',maximumFractionDigits:1}).format(n)
export const errorText=(error:unknown)=>error instanceof Error?error.message:String(error)
export const noModel=(p:Provider)=>p.installed===false || !p.models.length
export function neededRoles(members:Member[]){
  return members.some(canEdit)?roles:roles.filter(r=>r.key==='chair')
}
export function eligible(members:Member[],role:Role){
  return role==='executor'?members.filter(canEdit):members
}
export function validateTeam(members:Member[],team:Roles) {
  if(!members.length)return false
  if(!members.some(canEdit)&&(team.executor||team.reviewer||team.supervisor))return false
  return neededRoles(members).every(({key})=>eligible(members,key).some(m=>m.id===team[key]))
}
export const defaults:Prefs={...initialLook,language:'en',room:'oak',intro:true,motion:true,scenery:true,critique:true,planner:'',match:'auto',saveMeetings:true}
export const roleNames=(rolesMap:Roles,m:Member)=>roles.filter(({key})=>rolesMap[key]===m.id).map(r=>r.name)
export const titles:Record<Phase,string>={discussing:'In session',paused:'Paused',failed:'Needs attention',decided:'Decision ready',discussionDone:'Discussion complete',executing:'Executing',done:'Complete',stopped:'Stopped'}
export const byId=(list:Provider[],id:string)=>list.find(p=>p.id===id)
export const shortName=(s:string)=>s==='DeepSeek Harness'?'DeepSeek':s
export const busyPhase=(m?:Meeting)=>m?.phase==='discussing'||m?.phase==='executing'||m?.phase==='paused'
export function cleanMeeting(m:Meeting):Meeting {
  if(!busyPhase(m))return m
  return {...m,phase:'stopped',error:'The app closed before this task finished. Check any project changes before starting again.',
    notes:m.notes.map(n=>n.status==='pending'?{...n,status:'stopped',ended:Date.now()}:n)}
}
export const discussionEndLabels:Record<DiscussionEnd,string>={
  time:'Time limit reached',ready:'Everyone is ready to summarize',limit:'Round limit reached',
  repeated:'No new points in the last round',requested:'You requested a summary'
}
export const discussionRounds=(m:Meeting)=>Math.max(0,...m.notes.map(n=>n.round||0))
export const assignedRoles=(m:Meeting)=>m.agenda.mode==='free'&&!m.roles.executor?roles.slice(0,1):neededRoles(m.agenda.members)
export function exportNotes(m:Meeting,t:import('./i18n').Translate=s=>s,locale='en-US'){
  return ['# AI Council',stamp(m.created,locale),'## '+t('Agenda'), m.agenda.question,
    ...(m.agenda.mode==='free'?[t('Free discussion')+' · '+t('{count} rounds',{count:discussionRounds(m)}),
      ...(m.agenda.limitMode==='time'?[t('Time limit · {count} min',{count:m.agenda.durationMinutes||5})]:[]),
      ...(m.discussionEnd?[t(discussionEndLabels[m.discussionEnd])]:[])]:[]),'## '+t('Assignments'),
    ...assignedRoles(m).map(r=>t(m.agenda.mode==='free'&&r.key==='chair'?'Summarizer':r.name)+' — '+memberOf(m.agenda.members,m.roles[r.key])?.name),
    ...m.agenda.members.filter(w=>w.specialty||w.brief).map(w=>[w.name,w.specialty,w.brief].filter(Boolean).join(' — ')),
    ...(m.project?[t('Project')+' — '+m.project]:[]),
    ...m.notes.flatMap(n=>['### '+(n.round?t('Round {round}',{round:n.round}):m.agenda.mode==='free'&&n.action==='Decision'?t('Final conclusion'):t(n.action))+' · '+memberOf(m.agenda.members,n.who)?.name,n.text||t(n.error||n.status)])].join('\n\n')
}
