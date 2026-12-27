import {ChevronRight,KeyRound,Plus,Server,Bot} from 'lucide-react'
import type {AgentItem,Provider} from './types'
import {agentAccounts,AccountRow} from './Accounts'
import type {Account} from './Accounts'
import {ConnectionGuide} from './ConnectionPath'
import {Logo,Modal,SearchBox} from './shared'
import {useI18n} from './i18n'
import {catalog,custom,localServers,matchesProvider,modelProviders,platforms,searchable} from './providerCatalog'
import type {Preset} from './providerCatalog'

export type Mode='account'|'api'|'local'
type Props={
  directory?:AgentItem[]
  providers:Provider[]
  mode:Mode
  changeMode:(mode:Mode)=>void
  filter:string
  setFilter:(filter:string)=>void
  account:(a:Account)=>void
  select:(p:Preset)=>void
  close:()=>void
}

export function ProviderPicker({directory,providers,mode,changeMode,filter,setFilter,account,select,close}:Props){
  const {t}=useI18n()
  const query=searchable(filter)
  const visible=(p:Preset)=>!query||matchesProvider(p.icon,query,t(p.name),t(p.hint))
  const accounts=agentAccounts(directory,providers)
  const signIns=accounts.filter(a=>{
    if(!query)return true
    const p=providers.find(p=>p.agent&&p.id===a.id)
    return matchesProvider(a.api,query,a.name,a.via,a.command||'',...(a.aliases??[]),p?.defaultModel||'',...(p?.models??[]))
  })
  const agents=(heading:string,rows:Account[])=>!!rows.length&&<section className="directory-group">
    <h3>{heading}</h3>
    <div className="provider-grid">{rows.map(a=><AccountRow item={a} key={a.id} choose={()=>account(a)}/>)}</div>
  </section>
  const vendors=modelProviders.filter(visible)
  const gateways=platforms.filter(visible)
  const local=localServers.filter(visible)
  const found=vendors.length+gateways.length+local.length+signIns.length
  const tabs=[
    {id:'account',label:t('Agents'),icon:Bot},
    {id:'api',label:t('API key'),icon:KeyRound},
    {id:'local',label:t('Local server'),icon:Server}
  ] as const
  const group=(title:string,items:Preset[])=>!!items.length&&<section className="directory-group">
    <h3>{title}</h3>
    <div className="provider-grid">{items.map(p=>
      <button key={p.icon} className="provider-choice" onClick={()=>select(p)} title={t(p.name)+' · '+t(p.hint)}>
        <span className="brand-tile"><Logo icon={p.icon} size={23} name={p.name}/></span>
        <span><b>{t(p.name)}</b><small>{t(p.hint)}</small></span>
        <ChevronRight size={15}/>
      </button>
    )}</div>
  </section>
  return <Modal title={t('Add provider')} close={close} className="catalog">
    <div className="directory-controls">
      <div className="directory-tools">
        <SearchBox focus value={filter} onChange={setFilter} placeholder={t('Search providers')}/>
        <button type="button" className="button light" onClick={()=>select(custom)}><Plus size={15}/>{t('Custom provider')}</button>
      </div>
      <div className="segments" role="group" aria-label={t('Connection method')}>
        {tabs.map(({id,label,icon:Icon})=><button key={id} aria-pressed={!query&&mode===id} onClick={()=>{
          changeMode(id)
          setFilter('')
        }}><Icon size={15}/>{label}{id!=='local'&&<span aria-hidden="true" className="directory-count">{id==='api'?catalog.length:accounts.length}</span>}</button>)}
      </div>
    </div>
    <div className="directory-list" key={query?'search':mode}>
      <ConnectionGuide mode={query?'all':mode}/>
      {query&&!found&&<p className="empty-directory" role="status">{t('No match. Use Custom provider to enter your endpoint.')}</p>}
      {(query||mode==='account')&&<>
        {agents(t('On this Mac'),signIns.filter(a=>a.installed))}
        {agents(t('More agents'),signIns.filter(a=>!a.installed))}
      </>}
      {(query||mode==='api')&&<>
        {group(t('Model providers'),vendors)}
        {group(t('Inference platforms'),gateways)}
      </>}
      {(query||mode==='local')&&group(t('Local servers'),local)}
    </div>
  </Modal>
}
