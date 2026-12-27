import {useI18n} from './i18n'
import {useEffect,useRef,useState} from 'react'
import {ArrowLeft,ArrowUpRight,Check,ChevronRight,ExternalLink,KeyRound,RefreshCw,ShieldCheck} from 'lucide-react'
import {call} from './bridge'
import {Logo,ErrorBox,Spin,Modal} from './shared'
import {errorText,makeMember,uid} from './types'
import {validModel} from './Models'
import {ModelSource} from './ModelSource'
import type {AgentItem,Member,ModelMenu,Provider} from './types'

export const accounts=[
  {id:'codex',icon:'openai',name:'ChatGPT',via:'Codex',api:'openai',action:'Continue with ChatGPT',detail:'Connect your ChatGPT plan through Codex. Your browser handles sign-in, including Google if you normally use it. Access follows your ChatGPT plan.'},
  {id:'gemini',icon:'gemini',name:'Gemini',via:'Google Antigravity',api:'gemini',action:'Continue with Google',detail:'Google opens in your browser through Antigravity. Available models and quota depend on your Google account.'},
  {id:'deepseek',icon:'deepseek',name:'DeepSeek',via:'DeepSeek Harness',api:'deepseek',action:'Open DeepSeek Harness',detail:'Sign in inside DeepSeek Harness, then return here. Council uses the desktop account through its local agent.'},
  {id:'claude',icon:'claude',name:'Claude',via:'Claude Code',api:'anthropic',action:'Continue with Claude',detail:'Connect your Claude account through Claude Code. Your browser handles sign-in. Your client’s existing routing and billing settings still apply.'},
  {id:'qwen',icon:'qwen',name:'Qwen',via:'Qwen Code',api:'qwen',action:'Open Qwen Code',detail:'Use /auth in Qwen Code, choose Qwen Subscription and finish signing in. Return here to use your configured client.'},
  {id:'grok',icon:'grok',name:'Grok',via:'Grok Build',api:'grok',action:'Continue with Grok',detail:'Grok Build opens the provider’s sign-in page. This connection delivers replies in the meeting.'},

]
export type Account=typeof accounts[number]&{command?:string;aliases?:string[];installed?:boolean}
export function agentAccounts(directory:AgentItem[]|undefined,providers:Provider[]):Account[]{
  const links:Record<string,string>={kimi:'moonshot','gemini-cli':'gemini','minimax-code':'minimax',vibe:'mistral'}
  const entries:AgentItem[]=directory?.length?directory:accounts.map(item=>({...item,name:item.via,command:item.id}))
  return entries.map(entry=>{
    const existing=accounts.find(item=>item.id===entry.id)
    const match=providers.find(p=>p.id===entry.id&&p.agent)
    const action=match?.acp&&entry.id!=='qwen'?'':existing?.action||''
    const api=existing?.api||links[entry.id]||''
    return {...entry,api,action,command:match?.client||entry.command,installed:!!match?.installed,
      via:match?.route||match?.defaultModel||existing?.name||entry.command,detail:action&&existing?existing.detail:
        'Council uses the models and account already set up in this client. Sign in there first, then refresh. Model choices apply to this meeting.'}
  })
}
export function AccountRow({item,choose}:{item:Account;choose:()=>void}){
  const {t}=useI18n()
  return <button className="provider-choice" onClick={choose} title={item.name+' · '+item.command}>
    <span className="brand-tile"><Logo icon={item.icon} name={item.name} size={24}/></span>
    <span><b>{item.name}</b><small className={item.installed?'agent-found':''}>{item.installed&&<i/>}{item.via!==item.command?item.via:item.installed?t('Installed'):item.command}</small></span><ChevronRight size={16}/>
  </button>
}
const statuses:Record<string,string>={
  chatgpt:'Signed in with ChatGPT', google:'Signed in with Google', signedOut:'Sign-in required', configured:'Client connected',
  key:'Codex is using an API key', installed:'Client installed', missing:'Client not found',
  opened:'Finish signing in in the other app', checking:'Checking this Mac…'
}
export function AccountDialog({account,providers,provider,seated,back,close,saved,api}:{account:Account;providers:Provider[];provider?:Provider;seated?:Member;back:()=>void;close:()=>void;saved:(p:Provider,member?:Member)=>void;api:()=>void}){
  const {t}=useI18n()
  const [state,setState]=useState('checking')
  const [client,setClient]=useState(provider)
  const [selection,select]=useState<Member|undefined>(()=>seated??(provider?makeMember(provider):undefined))
  const [menu,setMenu]=useState<ModelMenu>()
  const [waitingForMenu,loading]=useState(false)
  const [revision,revise]=useState(0)
  const [error,setError]=useState('')
  const [busy,setBusy]=useState('')
  const active=useRef('')
  const id=account.id
  const doAction=async(op:'accountStatus'|'signIn'|'installInfo'|'use')=>{
    if(active.current)return
    const request=uid()
    active.current=request;setError('');setBusy(op)
    try {
      if(op==='use'){
        const list=await call<Provider[]>('providers',{},request)
        const item=list.find(p=>p.id===id&&p.agent&&p.installed)
        if(!item)throw new Error('Install the client first and refresh its status.')
        if(active.current===request)saved(menu?{...item,...menu}:item,selection)
      } else if(op==='installInfo'){
        await call('installInfo',{id},request)
      } else {
        const result=await call<string>(op,{id},request)
        if(active.current!==request)return
        if(['installed','configured','chatgpt','google','key'].includes(result)&&(!client?.installed||op==='signIn'||state!=='checking')){
          const rows=await call<Provider[]>('providers',{},request)
          if(active.current!==request)return
          const found=rows.find(p=>p.id===id&&p.agent&&p.installed)
          if(!found){setState('missing');return}
          // A status refresh on the same client should keep the model and
          // effort the user just chose. A new login or route must start fresh.
          const sameClient=op==='accountStatus'&&state===result&&client?.installed&&
            client.route===found.route&&client.defaultModel===found.defaultModel&&client.client===found.client
          setClient({...found,preferredRoute:provider?.preferredRoute})
          if(!sameClient){select(makeMember({...found,preferredRoute:provider?.preferredRoute}));setMenu(undefined);revise(n=>n+1)}
        }
        setState(result)
      }
    }catch(e){if(active.current===request){setError(errorText(e));if(op==='accountStatus')setState('unknown')}}
    finally{if(active.current===request){active.current='';setBusy('')}}
  }
  useEffect(()=>{
    void doAction('accountStatus')
    return ()=>{const token=active.current;active.current='';if(token)void call('cancel',{ids:[token]})}
  },[id])
  const found=['installed','configured','chatgpt','google','key'].includes(state)
  const signed=['chatgpt','google','configured'].includes(state)
  const waiting=busy==='signIn'
  const blocked=!!busy||waitingForMenu
  const missing=state==='missing'
  const signIn=account.action&&!missing&&<button disabled={blocked} className={'button '+(found?'light':'primary')} onClick={()=>void doAction('signIn')}>
    {waiting?<Spin/>:id==='gemini'?<Logo icon="google" size={16}/>:<ArrowUpRight size={16}/>}
    {waiting?t('Waiting for browser…'):signed?t('Sign in again'):t(account.action)}
  </button>
  return <Modal title={t('Connect {name}',{name:account.name})} description={t('Local agent')+' · '+account.command} className="account-info"
    close={close} extra={<button className="icon-btn" aria-label={t("Back to providers")} onClick={back}><ArrowLeft size={18}/></button>}
    actions={<><button className="button light" onClick={close}>{waiting?t('Cancel sign-in'):t('Cancel')}</button>
    {missing&&<button className="button primary" onClick={()=>void doAction('installInfo')}>{t('Get {client}',{client:account.name})}<ExternalLink size={15}/></button>}
    {!found&&signIn}
    {found&&<button className="button primary" onClick={()=>void doAction('use')} disabled={blocked||!selection||!validModel(selection)}><Check size={15}/>{selection?.apiId?t('Use this model'):signed?t('Use this account'):t('Use local client')}</button>}</>}>
    <div className="auth-state"><span className="brand-tile"><Logo icon={account.icon} name={account.name} size={28}/></span>
      <div><b>{account.name}</b><small className={signed?'ok':''}>{t(statuses[state]||'Status unavailable')}</small></div>
      <button className="icon-btn" title={t("Refresh status")} aria-label={t("Refresh status")} disabled={blocked} onClick={()=>void doAction('accountStatus')}>{busy==='accountStatus'?<Spin/>:<RefreshCw size={16}/>}</button>
    </div>
    {found&&client&&selection?<div className="agent-binding">
      <fieldset disabled={!!busy}>
        <ModelSource providers={providers} key={revision} m={selection} provider={client} update={select} remember={(_,value)=>setMenu(value)} autoDiscover={false} busy={loading}/>
      </fieldset>
      {!selection.apiId&&<p>{t('Your choice applies to this meeting. The agent uses its own account, tools and permissions.')}</p>}
      {state==='installed'&&!selection.apiId&&<p>{t('Found on this Mac. Sign-in and model access have not been verified.')}</p>}
    </div>:<p className="copy-text">{t(account.detail)}</p>}
    {missing&&<p className="callout">{t('Install the client that provides the {command} command, then rescan agents in Settings.',{command:account.command||account.name})}</p>}
    {found&&signIn&&<div className="auth-cta">{signIn}</div>}
    {!!account.action&&!missing&&<div className="trust-line"><ShieldCheck size={15}/>{t("Signing in can switch the account in this client. Its configured API gateway may still take priority.")}</div>}
    {!!account.api&&<button className="text-btn api-instead" disabled={blocked} onClick={api}><KeyRound size={15}/>{t("Connect an API key")}<small>{t('Separate discussion seat')}</small></button>}
    <ErrorBox text={error}/>
  </Modal>
}
