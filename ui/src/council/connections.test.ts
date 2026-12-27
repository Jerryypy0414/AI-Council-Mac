/// <reference types="node" />
// @vitest-environment jsdom
import {createElement} from 'react'
import {afterEach,beforeEach,describe,expect,it,vi} from 'vitest'
import {cleanup,fireEvent,render,screen,waitFor,within} from '@testing-library/react'
import {createInterface} from 'node:readline'
import {spawn} from 'node:child_process'
import {env} from 'node:process'
import {App} from './App'
import {accounts} from './Accounts'
import {colorValue,contrast,finishValue,modeValue,palette,swatches} from './appearance'
import {catalog,initialBase,localServers} from './providerCatalog'
import {interiors} from './roomStyles'
import {defaults,exportNotes} from './types'
import {resolveLanguage,strings} from './i18n'
import {zh} from './zh-Hans'
import {framing,nearestSpot,normalized,project,TAU} from './projection'
import type {Meeting,Member,Provider} from './types'
vi.mock('./studio',()=>({studio:()=>({resize(){},update(){},dispose(){}})}))
type Input={op:string;arg:Record<string,unknown>;requestID:string}
const builtIns:Provider[]=['Codex','Claude Code','Gemini','DeepSeek Harness'].map((name,i)=>({
  id:['codex','claude','gemini','deepseek'][i],name,agent:true,files:true,installed:true,models:['default'],icon:'test',wire:'cli'
}))
const native=async({op}:Input)=>{
  if(op==='bootstrap')return {providers:builtIns,state:{prefs:defaults},build:'test'}
  if(op==='providers')return builtIns
  if(op==='seat')return 'ready'
  if(op==='accountStatus')return 'chatgpt'
  return true
}
function web(handler:(v:Input)=>Promise<unknown>){
  window.webkit={messageHandlers:{council:{postMessage:v=>handler(v as Input)}}}
  return render(createElement(App))
}
beforeEach(()=>{
  vi.stubGlobal('ResizeObserver',class {observe(){}disconnect(){}})
  HTMLDialogElement.prototype.showModal=function(){this.open=true}
  HTMLDialogElement.prototype.close=function(){this.open=false}
  HTMLElement.prototype.scrollIntoView=()=>{}
  HTMLElement.prototype.scrollTo=()=>{}
})
afterEach(()=>{cleanup();delete window.webkit;vi.unstubAllGlobals()})
const button=(name:string)=>screen.getByRole('button',{name})
const choose=(node:Element)=>fireEvent.click(node)
function moveInput(node:Element,value:string){fireEvent.change(node,{target:{value}})}
describe('Room controls',()=>{
  it('cancels a lost mouse release, then seats exactly once on the next real drop',async()=>{
    const provider:Provider={id:'saved',name:'Qwen API',icon:'qwen',wire:'chat',models:['qwen-flash']}
    const send=vi.fn(async(input:Input)=>input.op==='bootstrap'?{providers:[provider],state:{prefs:defaults},build:'test'}:native(input))
    web(send)
    const row=await screen.findByRole('checkbox',{name:'Qwen'})
    const room=screen.getByLabelText('Roundtable meeting room')
    vi.spyOn(room,'getBoundingClientRect').mockReturnValue(new DOMRect(0,0,600,440))
    const pointer=(target:Element,type:string,x:number,buttons:number)=>{
      const event=new MouseEvent(type,{clientX:x,clientY:185,button:0,buttons,bubbles:true,cancelable:true})
      Object.assign(event,{isPrimary:true,pointerType:'mouse',pointerId:1})
      fireEvent(target,event)
    }
    pointer(row,'pointerdown',720,1)
    pointer(room,'pointermove',445,1)
    expect(document.querySelector('.floating-person')).toBeTruthy()
    pointer(room,'pointermove',420,0)
    expect(document.querySelector('.floating-person')).toBeNull()
    expect(document.body.classList.contains('arranging')).toBe(false)
    expect(row.getAttribute('aria-checked')).toBe('false')
    pointer(row,'pointerdown',720,1)
    pointer(room,'pointermove',445,1)
    pointer(room,'pointerup',445,0)
    fireEvent.click(row,{detail:1})
    expect(row.getAttribute('aria-checked')).toBe('true')
    expect(document.querySelectorAll('.model-seat')).toHaveLength(1)
    expect(send.mock.calls.some(([m])=>['seat','run','signIn'].includes(m.op))).toBe(false)
  })
  it('starts on an empty table and starts only the selected client',async()=>{
    const send=vi.fn(native)
    web(send)
    await screen.findByText('Click or drag a participant to the table.')
    expect(send.mock.calls.filter(([m])=>m.op==='seat')).toHaveLength(0)
    const toggle=screen.getByRole('checkbox',{name:'Claude Code'})
    choose(toggle)
    await screen.findByText(/^Ready · default$/)
    const joined=send.mock.calls.filter(([m])=>m.op==='seat')
    expect(joined.map(([m])=>m.arg.id)).toEqual(['claude'])
    choose(toggle)
    await screen.findByText('Click or drag a participant to the table.')
    expect(send.mock.calls.filter(([m])=>m.op==='unseat').map(([m])=>m.arg.id)).toEqual(['claude'])
    expect(send.mock.calls.filter(([m])=>m.op==='run'||m.op==='signIn')).toHaveLength(0)
  })
  it('keeps API and account entry paths separate and lists requested brands',async()=>{
    const send=vi.fn(native)
    web(send)
    choose(await screen.findByRole('button',{name:'Settings'}))
    choose(button('Add provider'))
    for(const a of accounts)expect(within(screen.getByRole('dialog')).getByText(a.via)).toBeTruthy()
    choose(within(screen.getByRole('dialog')).getByText('ChatGPT'))
    await screen.findByText('Signed in with ChatGPT')
    choose(button('Use this account'))
    await screen.findByText(/^Ready · default$/)
    expect(send.mock.calls.find(([m])=>m.op==='signIn')).toBeUndefined()
    choose(button('Settings'))
    choose(button('Add provider'))
    choose(button('API key'))
    for(const name of ['OpenAI','Anthropic','Google Gemini','DeepSeek','Qwen','Grok','MiniMax'])
      expect(within(screen.getByRole('dialog')).getByText(name)).toBeTruthy()
  })
  it('shows all editable roles for local agents and makes no calls in manual mode',async()=>{
    const send=vi.fn(native)
    web(send)
    choose(await screen.findByRole('checkbox',{name:'Codex'}))
    await screen.findByText(/^Ready · default$/)
    choose(screen.getByRole('checkbox',{name:'Claude Code'}))
    await screen.findAllByText(/^Ready · default$/)
    choose(button('Manual'))
    moveInput(screen.getByLabelText('Meeting agenda'),'Test meeting')
    await waitFor(()=>expect((button('Assign roles') as HTMLButtonElement).disabled).toBe(false))
    choose(button('Assign roles'))
    for(const name of ['Chair','Executor','Reviewer','Supervisor']){
      const select=screen.getByRole('combobox',{name})
      expect(within(select).getByRole('option',{name:'Claude Code'})).toBeTruthy()
      expect(within(select).getByRole('option',{name:'Codex'})).toBeTruthy()
      moveInput(select,name==='Executor'?'claude':'codex')
    }
    expect((button('Start meeting') as HTMLButtonElement).disabled).toBe(false)
    expect(send.mock.calls.filter(([m])=>m.op==='run')).toHaveLength(0)
  })
  it('changes rooms without resetting seats, agenda, or the current agent',async()=>{
    const send=vi.fn(native)
    web(send)
    choose(await screen.findByRole('checkbox',{name:'Codex'}))
    await screen.findByText(/^Ready · default$/)
    moveInput(screen.getByLabelText('Meeting agenda'),'A meeting stays in place')
    let current:string=interiors[0].name
    for(const option of interiors.slice(1)){
      choose(button('Change room · '+current))
      const dialog=screen.getByRole('dialog')
      expect(within(dialog).getAllByRole('button',{pressed:true})).toHaveLength(1)
      choose(button(option.name))
      current=option.name
      expect(button('Change room · '+current)).toBeTruthy()
      expect(screen.getByRole('checkbox',{name:'Codex'}).getAttribute('aria-checked')).toBe('true')
      expect((screen.getByLabelText('Meeting agenda') as HTMLTextAreaElement).value).toEqual('A meeting stays in place')
    }
    expect(send.mock.calls.filter(([m])=>m.op==='seat')).toHaveLength(1)
    expect(send.mock.calls.filter(([m])=>m.op==='unseat'||m.op==='run')).toHaveLength(0)
    const saved=send.mock.calls.filter(([m])=>m.op==='saveState').at(-1)
    expect(saved?.[0].arg.prefs).toMatchObject({room:'orbit'})
  })
  it('allows skipping the intro and replays only on reopening the window',async()=>{
    web(vi.fn(native))
    const intro=await screen.findByRole('button',{name:'Enter AI Council'})
    expect(intro.textContent?.trim()).toBe('AI Council')
    expect(intro.querySelector('.skip-scene')).toBeNull()
    choose(intro)
    expect(screen.queryByRole('button',{name:'Enter AI Council'})).toBeNull()
    fireEvent(window,new Event('council-reopen'))
    await screen.findByRole('button',{name:'Enter AI Council'})
    fireEvent.keyDown(window,{key:'Escape'})
    expect(screen.queryByRole('button',{name:'Enter AI Council'})).toBeNull()
  })
  it('uses client-reported models and only restarts the participant when the choice changes',async()=>{
    const send=vi.fn(async(input:Input)=>{
      if(input.op==='modelMenu')return {models:['default','new-choice','basic'],defaultModel:'new-choice',efforts:{'new-choice':['low','high']},modelSource:'Live menu'}
      if(input.op==='activity')return [{pid:3307,name:'Codex',id:'codex',client:'codex',stage:'Waiting for input',model:'new-choice',effort:'high',executable:'/path/codex'}]
      return native(input)
    })
    web(send)
    choose(await screen.findByRole('button',{name:'Model settings for Codex'}))
    await screen.findByText('Live menu')
    expect(screen.queryByLabelText('Reasoning effort')).toBeNull()
    moveInput(screen.getByLabelText('Model'),'new-choice')
    moveInput(screen.getByLabelText('Reasoning effort'),'high')
    choose(button('Apply & join'))
    await screen.findByText(/^Ready · new-choice · high/)
    const seats=()=>send.mock.calls.filter(([m])=>m.op==='seat').map(([m])=>m.arg)
    expect(seats()).toEqual([{id:'codex',model:'new-choice',effort:'high'}])
    choose(button('Agent activity'))
    await screen.findByText(/PID 3307/)
    choose(button('Close'))
    choose(button('Model settings for Codex'))
    await screen.findByText('Live menu')
    moveInput(screen.getByLabelText('Model'),'basic')
    expect(screen.queryByLabelText('Reasoning effort')).toBeNull()
    choose(button('Apply to meeting'))
    await screen.findByText(/^Ready · basic/)
    expect(seats().at(-1)).toEqual({id:'codex',model:'basic',effort:''})
    expect(send.mock.calls.find(([m])=>m.op==='run'||m.op==='signIn')).toBeUndefined()
  })
  it('assigns an exact advertised variant for Gemini and keeps unsupported levels out',async()=>{
    const send=vi.fn(async(input:Input)=>input.op==='modelMenu'?
      {models:['default','gemini-other-high','gemini-other-low'],modelSource:'Returned choices'}:native(input))
    web(send)
    choose(await screen.findByRole('button',{name:'Model settings for Gemini'}))
    await screen.findByText(/Returned choices/)
    moveInput(screen.getByLabelText('Model'),'gemini-other')
    const effort=screen.getByLabelText('Reasoning effort')
    expect(within(effort).getAllByRole('option').map(o=>o.textContent)).toEqual(['Low','High'])
    moveInput(effort,'gemini-other-high')
    choose(button('Apply & join'))
    await screen.findByText(/^Ready · gemini-other-high/)
    expect(send.mock.calls.find(([m])=>m.op==='seat')?.[0].arg).toEqual({id:'gemini',model:'gemini-other-high',effort:''})
  })
  it('finds distinct seats and respects drag coordinates',()=>{
    const people=normalized(builtIns.map(p=>({...p,model:'default',specialty:'',brief:''} as Member)))
    expect(new Set(people.map(m=>m.seat)).size).toBe(4)
    expect(nearestSpot([],people[0].id,310,168,840,480)).toBe(7)
    expect(nearestSpot(people,people[0].id,620,242,840,480)).toBe(2)
  })
})

const address=env.COUNCIL_TEST_URL
it.skipIf(!address)('connects the actual provider form through Swift, HTTP and Keychain to a discussion-only meeting',async()=>{
  const process=spawn('../desktop/council/.work/ConnectionHost',[address!])
  const awaiting=new Map<string,{ok:(v:unknown)=>void;fail:(e:Error)=>void}>()
  const received:string[]=[]
  const reader=createInterface({input:process.stdout})
  reader.on('line',line=>{
    const message=JSON.parse(line)
    const call=awaiting.get(message.requestID)
    if(message.error)call?.fail(new Error(message.error))
    else call?.ok(message.value)
    awaiting.delete(message.requestID)
  })
  const post=async(input:Input)=>new Promise<unknown>((ok,fail)=>{
    if(input.op==='run')received.push(input.arg.purpose as string)
    awaiting.set(input.requestID,{ok,fail})
    process.stdin.write(JSON.stringify(input)+'\n')
  })
  try{
    const first=web(post)
    choose(await screen.findByRole('button',{name:'Settings'},{timeout:5000}))
    choose(button('Add provider'))
    choose(button('API key'))
    choose(screen.getByText('Custom provider'))
    moveInput(screen.getByPlaceholderText('My provider'),'Contract API')
    moveInput(screen.getByPlaceholderText('https://api.example.com/v1'),address!)
    moveInput(screen.getByPlaceholderText('Enter API key'),'local-council-check')
    choose(button('Fetch models'))
    await screen.findByText('contract-b')
    const pending=screen.getByLabelText('Model ID')
    moveInput(pending,'forbidden-model')
    choose(button('Verify & add'))
    await screen.findByText(/Model\.AccessDenied/)
    expect(screen.queryByText(/fixture-private-token/)).toBeNull()
    expect((screen.getByPlaceholderText('Enter API key') as HTMLInputElement).value).toBe('local-council-check')
    moveInput(pending,'')
    choose(screen.getByText('contract-b'))
    choose(button('Verify & add'))
    await screen.findByRole('checkbox',{name:'Contract API'})
    expect(screen.getByText(/Discussion only. Add an agent/)).toBeTruthy()
    choose(button('Model settings for Contract API'))
    const reasoning=screen.getByLabelText('Reasoning effort')
    expect(within(reasoning).getAllByRole('option').map(o=>o.textContent)).toEqual(['Provider default','Low','High'])
    moveInput(reasoning,'high')
    choose(button('Apply to meeting'))
    moveInput(screen.getByLabelText('Meeting agenda'),'Run the local contract check')
    choose(button('Review roles'))
    choose(await screen.findByRole('button',{name:'Start meeting'}))
    await screen.findByText('All participants are discussion-only models.')
    expect(screen.queryByText('Review execution')).toBeNull()
    await screen.findByText('Verified')
    expect(received).toEqual(['discuss','discuss','discuss'])
    await waitFor(()=>expect(awaiting.size).toBe(0))
    first.unmount()
    web(post)
    choose(await screen.findByRole('button',{name:'Settings'}))
    choose(button('Add provider'))
    choose(button('API key'))
    choose(screen.getByText('Custom provider'))
    moveInput(screen.getByPlaceholderText('My provider'),'Second contract API')
    moveInput(screen.getByPlaceholderText('https://api.example.com/v1'),address!)
    moveInput(screen.getByPlaceholderText('Enter API key'),'local-council-check')
    choose(button('Fetch models'))
    choose(await screen.findByText('contract-a'))
    choose(button('Verify & add'))
    await screen.findByRole('checkbox',{name:'Second contract API'})
    choose(screen.getByRole('checkbox',{name:'Contract API'}))
    choose(screen.getByRole('switch',{name:'Free discussion'}))
    const chair=screen.getByLabelText('Summarizer')
    moveInput(chair,(within(chair).getByRole('option',{name:/Second contract API/}) as HTMLOptionElement).value)
    moveInput(screen.getByLabelText('Meeting agenda'),'Test an exchange over loopback')
    choose(button('Start discussion'))
    await screen.findByText('Both local participants contributed to the final conclusion.',{},{timeout:4000})
    expect(screen.getByText('Everyone is ready to summarize')).toBeTruthy()
    expect(screen.getByText('2 rounds · 4 contributions')).toBeTruthy()
    expect(received.slice(3)).toEqual(Array(5).fill('discuss'))
    expect(screen.queryByText('Assign execution')).toBeNull()
    choose(button('Settings'))
    choose(button('Manage'))
    expect(within(screen.getByRole('region',{name:'Manage providers'})).getByText('Contract API')).toBeTruthy()
    choose(button('Remove Second contract API'))
    choose(button('Remove provider'))
    await waitFor(()=>expect(screen.queryByRole('button',{name:'Edit Second contract API'})).toBeNull())
    choose(button('Edit Contract API'))
    expect(await screen.findByPlaceholderText('Saved in Keychain · leave blank to keep')).toBeTruthy()
    choose(button('Cancel'))
    choose(button('Remove Contract API'))
    choose(button('Remove provider'))
    await waitFor(()=>expect(screen.queryByRole('button',{name:'Edit Contract API'})).toBeNull())
  }finally{process.stdin.end();reader.close()}
},15000)


describe('Settings and interface language',()=>{
  const menu=(detail:string)=>fireEvent(window,new CustomEvent('council-menu',{detail}))
  it('keeps connection controls in Settings and routes both menu shortcuts through it',async()=>{
    const send=vi.fn(native)
    web(send)
    await screen.findByText('Click or drag a participant to the table.')
    for(const target of ['Meetings','Usage','New meeting']){
      expect(screen.queryByRole('button',{name:/provider/i})).toBeNull()
      choose(button(target))
    }
    menu('settings')
    expect(screen.getByRole('combobox',{name:'Language'})).toBeTruthy()
    expect(screen.getAllByRole('button',{name:'Add provider'})).toHaveLength(1)
    expect(document.querySelector('.topbar')).toBeNull()
    expect(document.querySelector('.preferences .add-provider')).toBe(button('Add provider'))
    choose(button('Manage'))
    expect(screen.getByRole('region',{name:'Manage providers'})).toBeTruthy()
    choose(button('Collapse'))
    expect(screen.queryByRole('region',{name:'Manage providers'})).toBeNull()
    menu('providers')
    expect(screen.getByRole('region',{name:'Manage providers'})).toBeTruthy()
    menu('new')
    menu('add')
    expect(screen.getByRole('dialog',{name:'Add provider'})).toBeTruthy()
    choose(button('Close'))
    expect(button('Settings').getAttribute('aria-current')).toBe('page')
    expect(send.mock.calls.filter(([m])=>!['bootstrap','loaded','saveState'].includes(m.op))).toEqual([])
  })
  it('switches instantly, retains a live draft and a seated agent, then restores the saved choice',async()=>{
    let state:Record<string,unknown>={prefs:{...defaults,intro:false,room:'orbit'}}
    const send=vi.fn(async(input:Input)=>{
      if(input.op==='bootstrap')return {providers:builtIns,state,systemLanguage:'en-GB',build:'test'}
      if(input.op==='saveState')state=input.arg
      return native(input)
    })
    const first=web(send)
    choose(await screen.findByRole('checkbox',{name:'Codex'}))
    await screen.findByText(/^Ready · default$/)
    moveInput(screen.getByLabelText('Meeting agenda'),'Review Meeting · 保持原文')
    choose(button('Manual'))
    choose(button('Settings'))
    moveInput(screen.getByLabelText('Language'),'zh-Hans')
    expect(document.documentElement.lang).toEqual('zh-Hans')
    expect(state.prefs).toMatchObject({language:'zh-Hans',room:'orbit',intro:false})
    expect(button('设置').getAttribute('aria-current')).toBe('page')
    choose(button('管理'))
    expect(screen.getByRole('region',{name:'管理服务商'})).toBeTruthy()
    choose(button('添加服务商'))
    const dialog=screen.getByRole('dialog',{name:'添加服务商'})
    expect(within(dialog).getByText('Qwen')).toBeTruthy()
    choose(button('API 密钥'))
    choose(within(dialog).getByText('自定义服务商'))
    expect(screen.getByPlaceholderText('输入 API 密钥')).toBeTruthy()
    expect(button('验证并添加')).toBeTruthy()
    choose(button('取消'))
    choose(button('继续编辑'))
    expect(button('切换会议室 · 轨道舱')).toBeTruthy()
    expect(screen.getByRole('checkbox',{name:'Codex'}).getAttribute('aria-checked')).toBe('true')
    expect((screen.getByLabelText('会议议题') as HTMLTextAreaElement).value).toBe('Review Meeting · 保持原文')
    expect(button('手动分工').getAttribute('aria-pressed')).toEqual('true')
    expect(screen.queryByRole('button',{name:'添加服务商'})).toBeNull()
    expect(send.mock.calls.filter(([m])=>m.op==='seat')).toHaveLength(1)
    expect(send.mock.calls.filter(([m])=>['unseat','run','signIn','accountStatus','add'].includes(m.op))).toEqual([])
    first.unmount()
    web(send)
    choose(await screen.findByRole('button',{name:'设置'}))
    expect((screen.getByLabelText('界面语言') as HTMLSelectElement).value).toEqual('zh-Hans')
    moveInput(screen.getByLabelText('界面语言'),'en')
    expect(button('Add provider')).toBeTruthy()
    expect(document.documentElement.lang).toBe('en')
    expect(state.prefs).toMatchObject({language:'en'})
  })
  it('respects the system choice and leaves older profiles in English',async()=>{
    expect(resolveLanguage(undefined,'zh-CN')).toBe('en')
    expect(resolveLanguage('system','zh_Hans_CN')).toBe('zh-Hans')
    expect(resolveLanguage('system','fr-CA')).toBe('en')
    expect(resolveLanguage('zh-Hans','en-US')).toBe('zh-Hans')
    expect(resolveLanguage('en','zh-Hans')).toBe('en')
    web(async input=>input.op==='bootstrap'?{providers:[],state:{prefs:{}},build:'test',systemLanguage:'zh-Hans-CN'}:native(input))
    choose(await screen.findByRole('button',{name:'Connect a provider in Settings'}))
    moveInput(screen.getByLabelText('Language'),'system')
    expect((screen.getByLabelText('界面语言') as HTMLSelectElement).value).toBe('system')
    expect(button('添加服务商')).toBeTruthy()
  })
  it('preserves placeholders, model identifiers, provider names and actual meeting content',()=>{
    for(const [source,localized] of Object.entries(zh)){
      const params=(text:string)=>text.match(/\{\w+\}/g)?.sort()||[]
      expect(params(localized),source).toEqual(params(source))
    }
    const {t,locale,message}=strings('zh-Hans')
    expect(message('Access denied (HTTP 403). Check the key, model access and any required headers.')).toContain('拒绝访问（HTTP 403）')
    expect(message('This model is no longer configured for Settings.')).toBe('Settings 已不再配置此模型。')
    expect(message('An unknown message')).toEqual('An unknown message')
    expect(t('Remove {name}',{name:'Settings $& {name}'})).toBe('移除 Settings $& {name}')
    const meeting={created:0,agenda:{question:'New meeting',members:[{name:'Review',id:'api',agent:false}]},
      roles:{chair:'api'},notes:[{action:'Decision',who:'api',text:'Settings',status:'complete'}]} as Meeting
    const text=exportNotes(meeting,t,locale)
    expect(text).toContain('## 会议议题\n\nNew meeting')
    expect(text).toContain('主持人 — Review')
    expect(text).toContain('### 决议 · Review\n\nSettings')
  })
})


it('keeps a discussion alive and connections locked across a language change',async()=>{
  const provider:Provider={id:'demo-api',name:'Room API',wire:'chat',icon:'custom',models:['test-id']}
  let release!:()=>void
  const firstReply=new Promise<void>(resolve=>{release=resolve})
  const send=vi.fn(async(input:Input)=>{
    if(input.op==='bootstrap')return {state:{prefs:{...defaults,intro:false,match:'manual'}},providers:[provider],build:'test'}
    if(input.op==='run'){
      await firstReply
      return {text:'An original reply',input:1,output:3}
    }
    return native(input)
  })
  web(send)
  choose(await screen.findByRole('checkbox',{name:'Room API'}))
  moveInput(screen.getByLabelText('Meeting agenda'),'Keep the agenda intact')
  choose(button('Assign roles'))
  moveInput(screen.getByLabelText('Chair'),provider.id)
  choose(button('Start meeting'))
  await screen.findByText('1 active request')
  expect(document.querySelector('.live-room')).toBeTruthy()
  expect(screen.queryByRole('button',{name:/^(Play|Pause) motion/})).toBeNull()
  choose(button('Settings'))
  moveInput(screen.getByLabelText('Language'),'zh-Hans')
  expect((button('添加服务商') as HTMLButtonElement).disabled).toEqual(true)
  fireEvent(window,new CustomEvent('council-menu',{detail:'add'}))
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(send.mock.calls.filter(([m])=>m.op==='run')).toHaveLength(1)
  expect(send.mock.calls.some(([m])=>m.op==='cancel')).toBe(false)
  choose(button('Keep the agenda intact'))
  expect(screen.getByText('1 个请求进行中')).toBeTruthy()
  release()
  await screen.findByText('本次参会的模型都只参与讨论。')
  expect(screen.getByText('An original reply')).toBeTruthy()
  expect(screen.queryByText('确认执行')).toBeNull()
  expect(send.mock.calls.filter(([m])=>m.op==='run').map(([m])=>m.arg.model)).toEqual(['test-id','test-id'])
  choose(button('设置'))
  expect((button('添加服务商') as HTMLButtonElement).disabled).toBe(false)
})


describe('Compact meeting layout',()=>{
  it('keeps room motion in Settings, with room selection and agent activity always accessible',async()=>{
    const send=vi.fn(async(input:Input)=>input.op==='activity'?[]:native(input))
    web(send)
    await screen.findByRole('button',{name:'Change room · Oak Studio'})
    expect(screen.queryByRole('button',{name:/^(Play|Pause) motion/})).toBeNull()
    expect(document.querySelectorAll('.office-bar button')).toHaveLength(1)
    expect(document.querySelector('.recent')).toBeNull()
    choose(button('Toggle sidebar'))
    expect(button('Toggle sidebar').getAttribute('aria-expanded')).toBe('false')
    choose(button('Agent activity'))
    await screen.findByText(/No active agents/)
    choose(button('Close'))
    choose(button('Settings'))
    const motion=screen.getByRole('switch',{name:'Room animation'})
    expect(motion.getAttribute('aria-checked')).toBe('true')
    choose(motion)
    expect(motion.getAttribute('aria-checked')).toBe('false')
    choose(button('New meeting'))
    expect(screen.queryByRole('button',{name:/^(Play|Pause) motion/})).toBeNull()
    choose(button('Change room · Oak Studio'))
    choose(button('Orbit'))
    expect(button('Change room · Orbit')).toBeTruthy()
    expect(send.mock.calls.filter(([m])=>m.op==='saveState').at(-1)?.[0].arg.prefs).toMatchObject({motion:false,room:'orbit'})
    expect(send.mock.calls.filter(([m])=>['seat','signIn','run'].includes(m.op))).toEqual([])
  })
  it('reveals peer review and the planner only when there are multiple participants',async()=>{
    const send=vi.fn(native)
    web(send)
    const codex=await screen.findByRole('checkbox',{name:'Codex'})
    const other=screen.getByRole('checkbox',{name:'Gemini'})
    const planner=()=>screen.queryByRole('combobox',{name:'Role planner'})
    const review=()=>screen.queryByRole('switch',{name:'Peer review'})
    expect(planner()).toBeNull()
    expect(review()).toBeNull()
    choose(codex)
    await screen.findByText('Ready · default')
    expect(planner()).toBeNull()
    expect(review()).toBeNull()
    choose(other)
    await screen.findByText('Codex will receive your agenda and suggest roles for you to review.')
    expect(review()?.getAttribute('aria-checked')).toBe('true')
    choose(review()!)
    moveInput(planner()!,'gemini')
    expect(screen.getByText(/Gemini will receive/)).toBeTruthy()
    choose(other)
    expect(review()).toBeNull()
    expect(planner()).toBeNull()
    choose(other)
    expect(review()?.getAttribute('aria-checked')).toBe('false')
    expect((planner() as HTMLSelectElement).value).toBe('codex')
    choose(button('Manual'))
    expect(planner()).toBeNull()
    expect(review()).toBeTruthy()
    expect(send.mock.calls.some(([m])=>m.op==='run')).toBe(false)
  })
  it('switches labels immediately while the short language feedback is visible and clears it',async()=>{
    web(native)
    choose(await screen.findByRole('button',{name:'Settings'}))
    expect(document.querySelector('.language-feedback')).toBeNull()
    moveInput(screen.getByLabelText('Language'),'zh-Hans')
    const mark=document.querySelector('.language-feedback')
    expect(mark).toBeTruthy()
    expect(button('添加服务商')).toBeTruthy()
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(screen.queryByText('跳过')).toBeNull()
    moveInput(screen.getByLabelText('界面语言'),'en')
    expect(document.querySelector('.language-feedback')).not.toBe(mark)
    expect(button('Add provider')).toBeTruthy()
    await waitFor(()=>expect(document.querySelector('.language-feedback')).toBeNull(),{timeout:1600})
  })
  it('respects reduced motion during launch, reopen and language changes',async()=>{
    vi.stubGlobal('matchMedia',()=>({matches:true}))
    web(native)
    await screen.findByRole('button',{name:'Settings'})
    expect(document.querySelector('.arrival')).toBeNull()
    fireEvent(window,new Event('council-reopen'))
    expect(document.querySelector('.arrival')).toBeNull()
    choose(button('Settings'))
    moveInput(screen.getByLabelText('Language'),'zh-Hans')
    expect(button('添加服务商')).toBeTruthy()
    expect(document.querySelector('.language-feedback')).toBeNull()
  })
})


describe('Free discussion controls',()=>{
  const api:Provider={id:'discussion-only',name:'Qwen API',wire:'chat',icon:'qwen',models:['sample']}
  const ready=(text:string)=>({text,input:2,output:4})
  it('lets users preview each room without making a request and keeps standard roles intact',async()=>{
    const send=vi.fn(async (input:Input)=>input.op==='bootstrap'?{providers:[api],state:{prefs:{...defaults,intro:false,motion:false}},build:'test'}:native(input))
    web(send)
    const toggle=await screen.findByRole('switch',{name:'Free discussion'})
    expect(document.querySelector('.vista')).toBeNull()
    choose(toggle)
    moveInput(screen.getByLabelText('Meeting agenda'),'Design a workshop')
    choose(screen.getByRole('checkbox',{name:'Qwen'}))
    expect((button('Start discussion') as HTMLButtonElement).disabled).toBe(true)
    expect(screen.getByText('Select at least two participants.')).toBeTruthy()
    expect(document.querySelector('.scenic .vista-oak')).toBeTruthy()
    let last:string='Oak Studio'
    for(const r of interiors.slice(1)){
      choose(button('Change room · '+last))
      expect(screen.getByText('Four seasons under the cherry tree')).toBeTruthy()
      choose(button(r.name));last=r.name
      await waitFor(()=>expect(document.querySelector('.vista-'+r.id)).toBeTruthy())
    }
    choose(toggle)
    expect(document.querySelector('.vista')).toBeNull()
    expect(button('Review roles')).toBeTruthy()
    choose(toggle)
    choose(button('Settings'))
    choose(screen.getByRole('switch',{name:'Free discussion scenery'}))
    choose(button('Resume draft'))
    expect(screen.getByRole('switch',{name:'Free discussion'}).getAttribute('aria-checked')).toBe('true')
    expect(document.querySelector('.scenic')).toBeNull()
    expect(send.mock.calls.filter(([input])=>['run','seat','signIn'].includes(input.op))).toHaveLength(0)
  })
  it('respects the system motion preference without disabling discussion',async()=>{
    vi.stubGlobal('matchMedia',()=>({matches:true}))
    web(vi.fn(native))
    choose(await screen.findByRole('switch',{name:'Free discussion'}))
    expect(document.querySelector('.panorama')).toBeTruthy()
    expect(document.querySelector('.vista')).toBeNull()
    expect(button('Start discussion')).toBeTruthy()
  })
  it('lets the chosen API summarize an agent discussion, then requires a separate explicit execution decision',async()=>{
    let release!:()=>void
    const wait=new Promise<void>(done=>{release=done})
    const send=vi.fn(async(input:Input)=>{
      if(input.op==='bootstrap')return {providers:[builtIns[0],api],state:{prefs:{...defaults,intro:false,motion:false,room:'sakura'}},build:'test'}
      if(input.op==='run'){
        if(String(input.arg.prompt).includes('assignment is Decision'))return ready('An actionable summary')
        await wait
        return ready('Opening contribution from '+input.arg.provider)
      }
      return native(input)
    })
    web(send)
    choose(await screen.findByRole('switch',{name:'Free discussion'}))
    choose(screen.getByRole('checkbox',{name:'Codex'}))
    choose(screen.getByRole('checkbox',{name:'Qwen'}))
    await screen.findByText('Ready · default')
    expect(screen.getByText(/Up to 11 turns/)).toBeTruthy()
    choose(button('3 rounds'))
    expect(screen.getByText(/Up to 7 turns/)).toBeTruthy()
    moveInput(screen.getByLabelText('Summarizer'),api.id)
    moveInput(screen.getByLabelText('Meeting agenda'),'Plan a workshop')
    const runs=()=>send.mock.calls.filter(([input])=>input.op==='run').map(([input])=>input.arg)
    expect(runs()).toHaveLength(0)
    choose(button('Start discussion'))
    await screen.findByText('Round 1 of 3')
    expect(document.querySelector('.floor-layout .live-room .vista-sakura')).toBeTruthy()
    expect(document.querySelectorAll('.speaking-wave')).toHaveLength(2)
    expect(runs()).toHaveLength(2)
    choose(button('Hide room'))
    expect(document.querySelector('.floor-layout')).toBeNull()
    expect(screen.getByText('Round 1 · Opening views')).toBeTruthy()
    choose(button('Show room'))
    choose(button('Summarize now'))
    expect((button('Summarize now') as HTMLButtonElement).disabled).toBe(true)
    release()
    await screen.findByText('An actionable summary')
    expect(runs().map(r=>r.provider)).toEqual(['codex',api.id,api.id])
    expect(runs().every(r=>r.purpose==='discuss'&&!r.folder)).toBe(true)
    expect(screen.getByText('You requested a summary')).toBeTruthy()
    expect(screen.getByText('Final conclusion')).toBeTruthy()
    expect(document.querySelector('.vista')).toBeNull()
    choose(button('Assign execution'))
    expect((button('Approve & execute') as HTMLButtonElement).disabled).toBe(true)
    const executor=screen.getByLabelText('Executor')
    expect(within(executor).queryByRole('option',{name:'Qwen'})).toBeNull()
    moveInput(executor,'codex')
    moveInput(screen.getByLabelText('Reviewer'),api.id)
    moveInput(screen.getByLabelText('Supervisor'),'codex')
    expect((button('Approve & execute') as HTMLButtonElement).disabled).toBe(false)
    choose(button('Back'))
    expect(runs()).toHaveLength(3)
    choose(button('Reuse setup'))
    expect(screen.getByRole('switch',{name:'Free discussion'}).getAttribute('aria-checked')).toBe('true')
    expect((screen.getByLabelText('Summarizer') as HTMLSelectElement).value).toBe(api.id)
    expect(button('3 rounds').getAttribute('aria-pressed')).toBe('true')
  })
  it('works in Simplified Chinese and requires no client for two API participants',async()=>{
    const send=vi.fn(async(input:Input)=>{
      if(input.op==='bootstrap')return {providers:[api,{...api,id:'other',name:'Second API'}],state:{prefs:{...defaults,intro:false,language:'zh-Hans'}},build:'test'}
      if(input.op==='run')return ready(String(input.arg.prompt).includes('assignment is Decision')?'综合方案。':'讨论内容。\n[[READY]]')
      return native(input)
    })
    web(send)
    choose(await screen.findByRole('switch',{name:'自由讨论'}))
    choose(screen.getByRole('checkbox',{name:'Qwen'}))
    choose(screen.getByRole('checkbox',{name:'Second API'}))
    moveInput(document.querySelector('#agenda')!,'讨论一个活动策划方案')
    choose(button('开始讨论'))
    await screen.findByText('综合方案。')
    expect(screen.getByText('所有参会者都认为可以总结')).toBeTruthy()
    expect(screen.queryByText('安排执行')).toBeNull()
    expect(screen.getByText('最终结论')).toBeTruthy()
    expect(screen.getByText('2 轮 · 4 次发言')).toBeTruthy()
    choose(screen.getByText('第 2 轮'))
    expect(screen.getAllByText('可以总结')).toHaveLength(2)
    expect(document.body.textContent).not.toContain('[[READY]]')
    expect(send.mock.calls.filter(([m])=>m.op==='run')).toHaveLength(5)
  })
})

describe('Connections and advertised models',()=>{
  const client:Provider={id:'opencode',name:'OpenCode',agent:true,acp:true,files:true,installed:true,client:'opencode',models:['CLI default'],defaultModel:'local/qwen',icon:'opencode',wire:'cli'}
  const codex={...builtIns[0],models:['CLI default'],defaultModel:'qwen-test',route:'qwen.example'}
  const api:Provider={id:'saved-api',name:'Qwen API',icon:'qwen',models:['qwen-test'],wire:'chat'}
  const directory=[{name:'Kimi Code',id:'kimi',icon:'kimi',command:'kimi'},{name:'OpenCode',id:'opencode',icon:'opencode',command:'opencode'}]
  const setup=(providers:Provider[])=>({agentCatalog:directory,providers,state:{prefs:{...defaults,intro:false}},build:'test'})
  it('restores a known idle roster without starting or querying a client',async()=>{
    const resumeSeats=[{id:'codex',seat:7,model:'qwen-test',effort:'medium'},{id:api.id,seat:4,planner:true},{id:'unknown',seat:2},{id:'codex',seat:1}]
    const send=vi.fn(async(input:Input)=>input.op==='bootstrap'?{...setup([codex,api]),resumeSeats}:native(input))
    web(send)
    expect((await screen.findByRole('checkbox',{name:'Codex'})).getAttribute('aria-checked')).toBe('true')
    expect(screen.getByRole('checkbox',{name:'Qwen'}).getAttribute('aria-checked')).toBe('true')
    expect((screen.getByRole('combobox',{name:'Role planner'}) as HTMLSelectElement).value).toBe(api.id)
    expect((screen.getByLabelText('Meeting agenda') as HTMLTextAreaElement).value).toBe('')
    expect(send.mock.calls.filter(([m])=>['seat','run','modelMenu','signIn'].includes(m.op))).toEqual([])
  })
  it('places dragged participants at the same projected seat for larger meetings',()=>{
    const many=Array.from({length:25},(_,i)=>({...client,id:'p'+i,model:'demo',brief:'',specialty:''})) as Member[]
    for(const wide of [0,1]){
      const projection=framing(630,390,wide)
      for(let i=0;i<25;i++){
        const p=project((i+.5)*TAU/25,1.1,projection)
        expect(nearestSpot(many,'p4',p.x*6.3,p.y*3.9,630,390,wide)).toBe(i)
      }
    }
  })
  it('finds three independent Qwen routes without starting any of them',async()=>{
    const send=vi.fn(async(input:Input)=>input.op==='bootstrap'?setup([client,codex,api,builtIns[1]]):native(input))
    web(send)
    const search=await screen.findByLabelText('Search agents or models')
    moveInput(search,'Qwen')
    const rows=within(document.querySelector('.participant-panel') as HTMLElement)
    expect(rows.getAllByRole('checkbox')).toHaveLength(3)
    expect(screen.queryByRole('checkbox',{name:'Claude Code'})).toBeNull()
    expect(send.mock.calls.some(([m])=>['seat','run','modelMenu'].includes(m.op))).toBe(false)
    choose(button('Select all'))
    await waitFor(()=>expect(send.mock.calls.filter(([m])=>m.op==='seat').map(([m])=>m.arg.id)).toEqual(['opencode','codex']))
    expect(document.querySelectorAll('.agent-seat')).toHaveLength(2)
    expect(document.querySelectorAll('.model-seat')).toHaveLength(1)
    expect(rows.getByRole('checkbox',{name:'Qwen'}).getAttribute('aria-checked')).toBe('true')
    moveInput(search,'OpenCode')
    choose(within(document.querySelector('.section-title') as HTMLElement).getByRole('button',{name:'Clear'}))
    moveInput(search,'')
    expect(rows.getByRole('checkbox',{name:'Codex'}).getAttribute('aria-checked')).toBe('true')
    expect(rows.getByRole('checkbox',{name:'OpenCode'}).getAttribute('aria-checked')).toBe('false')
    expect(send.mock.calls.filter(([m])=>m.op==='run')).toHaveLength(0)
  })
  it('scopes model and effort options to a selected ACP agent and preserves the client default',async()=>{
    const send=vi.fn(async(input:Input)=>{
      if(input.op==='bootstrap')return setup([client,api])
      if(input.op==='modelMenu')return {models:['CLI default','next(openai)'],defaultModel:'local/qwen',modelSource:'Reported by client',
        efforts:input.arg.model==='next(openai)'?{'next(openai)':['low','high']}:{}}
      return native(input)
    })
    web(send)
    choose(await screen.findByRole('button',{name:'Model settings for OpenCode'}))
    await screen.findByText('Reported by client')
    expect(screen.queryByText('Enter model ID…')).toBeNull()
    moveInput(screen.getByLabelText('Model'),'next(openai)')
    moveInput(await screen.findByLabelText('Reasoning effort'),'high')
    choose(button('Apply & join'))
    await waitFor(()=>expect(send.mock.calls.find(([m])=>m.op==='seat')?.[0].arg).toMatchObject({id:'opencode',model:'next(openai)',effort:'high'}))
    expect(send.mock.calls.some(([m])=>['run','add','signIn'].includes(m.op))).toBe(false)
    expect(screen.getByRole('checkbox',{name:'Qwen'}).getAttribute('aria-checked')).toBe('false')
  })
  it('keeps missing agents in the directory and discovers an installed client on rescan',async()=>{
    const send=vi.fn(async(input:Input)=>{
      if(input.op==='bootstrap')return setup([api])
      if(input.op==='providers')return [api,client]
      if(input.op==='accountStatus')return 'missing'
      return native(input)
    })
    web(send)
    choose(await screen.findByRole('button',{name:'Settings'}))
    choose(button('Add provider'))
    choose(screen.getByText('Kimi Code'))
    await screen.findByText('Client not found')
    expect(screen.queryByText('Use local client')).toBeNull()
    choose(button('Cancel'))
    choose(button('Manage'))
    choose(button('Rescan agents'))
    await within(screen.getByRole('region',{name:'Manage providers'})).findByText('OpenCode')
    choose(button('New meeting'))
    expect(screen.getByRole('checkbox',{name:'OpenCode'})).toBeTruthy()
    expect(screen.queryByRole('checkbox',{name:'Kimi Code'})).toBeNull()
    expect(send.mock.calls.filter(([m])=>['run','seat','signIn','add'].includes(m.op))).toHaveLength(0)
  })
})


describe('Appearance preferences',()=>{
  it('keeps accent text and action labels readable for custom colors',()=>{
    for(const color of [...swatches.map(([,c])=>c),'#000000','#ffffff','#ffff00','#0000ff','#ff0055','#00ff00']){
      for(const day of [true,false]){
        const p=palette(color,day)
        expect(p['--seed']).toBe(color)
        for(const bg of [p['--primary'],p['--primary-end']])expect(contrast(bg,p['--on-primary'])).toBeGreaterThanOrEqual(4.5)
        expect(contrast(p['--accent'],day?'#e4e9f1':'#2c3041')).toBeGreaterThanOrEqual(4.5)
      }
    }
    expect(colorValue('url(file:///x)')).toBe(swatches[0][1])
    expect(finishValue('__proto__')).toBe('pearl')
    expect(modeValue('other')).toBe('dark')
  })
  it('persists the selected look while keeping the room, draft and providers intact',async()=>{
    const send=vi.fn(native)
    web(send)
    const question=await screen.findByLabelText('Meeting agenda')
    moveInput(question,'Check appearance')
    choose(button('Settings'))
    choose(button('Light'))
    expect(document.documentElement.dataset.theme).toBe('light')
    choose(button('Sea glass'))
    choose(button('Azure'))
    expect(document.documentElement.style.getPropertyValue('--seed')).toBe('#337bdc')
    const input=screen.getByLabelText('Hex color')
    moveInput(input,'#Ab2861')
    fireEvent.blur(input)
    expect(document.documentElement.style.getPropertyValue('--seed')).toBe('#ab2861')
    const prefs=send.mock.calls.filter(([m])=>m.op==='saveState').at(-1)?.[0].arg.prefs
    expect(prefs).toMatchObject({accent:'#ab2861',appearance:'light',finish:'mist',room:'oak'})
    choose(button('Resume draft'))
    expect((screen.getByLabelText('Meeting agenda') as HTMLTextAreaElement).value).toBe('Check appearance')
    choose(button('Settings'))
    choose(button('Reset appearance'))
    expect(document.documentElement.dataset.theme).toBe('dark')
    expect(button('Pearl').getAttribute('aria-pressed')).toBe('true')
    expect(send.mock.calls.some(([m])=>['seat','run','accountStatus','add'].includes(m.op))).toBe(false)
  })
  it('reacts to system changes only while following macOS',async()=>{
    let isDark=false
    const onChange=new Set<()=>void>()
    vi.stubGlobal('matchMedia',(q:string)=>({matches:q.includes('color-scheme')&&isDark,
      addEventListener:(_:string,fn:()=>void)=>{if(q.includes('color-scheme'))onChange.add(fn)},
      removeEventListener:(_:string,fn:()=>void)=>{onChange.delete(fn)}}))
    web(native)
    choose(await screen.findByRole('button',{name:'Settings'}))
    choose(button('System'))
    expect(document.documentElement.dataset.theme).toBe('light')
    isDark=true
    onChange.forEach(fn=>fn())
    await waitFor(()=>expect(document.documentElement.dataset.theme).toBe('dark'))
    choose(button('Light'))
    expect(document.documentElement.dataset.theme).toBe('light')
    isDark=false;onChange.forEach(fn=>fn())
    isDark=true;onChange.forEach(fn=>fn())
    expect(document.documentElement.dataset.theme).toBe('light')
  })
})

describe('Provider add flow',()=>{
  const client:Provider={id:'opencode',name:'OpenCode',agent:true,installed:true,client:'opencode',models:['CLI default'],defaultModel:'workspace/test',icon:'opencode',acp:true,wire:'cli',files:true}
  const direct:Provider={id:'api-1',name:'Qwen',icon:'qwen',wire:'chat',models:['qwen-direct-only']}
  const setup={providers:[client,direct],agentCatalog:[{id:'opencode',name:'OpenCode',command:'opencode',icon:'opencode'}],state:{prefs:{...defaults,intro:false}},build:'test'}
  it('selects the client model and effort before joining without transferring the API key',async()=>{
    const send=vi.fn(async(input:Input)=>{
      switch(input.op){
        case 'bootstrap':return setup
        case 'providers':return setup.providers
        case 'accountStatus':return 'installed'
        case 'modelMenu':return {models:['CLI default','workspace/selected'],defaultModel:'workspace/test',
          efforts:input.arg.model==='workspace/selected'?{'workspace/selected':['low','high']}:{}}
        default:return native(input)
      }
    })
    web(send)
    choose(await screen.findByRole('button',{name:'Settings'}))
    choose(button('Add provider'))
    choose(screen.getByRole('button',{name:/How do agents and models/}))
    expect(screen.getByText(/Suppose OpenCode/)).toBeTruthy()
    choose(screen.getByRole('button',{name:/How do agents and models/}))
    choose(within(screen.getByRole('dialog')).getByText('OpenCode'))
    await screen.findByText('Client installed')
    expect(send.mock.calls.some(([m])=>['modelMenu','signIn','run','seat'].includes(m.op))).toBe(false)
    choose(button('Load from client'))
    await screen.findByRole('option',{name:'workspace/selected'})
    const model=screen.getByLabelText('Model')
    expect(within(model).queryByText('qwen-direct-only')).toBeNull()
    moveInput(model,'workspace/selected')
    moveInput(await screen.findByLabelText('Reasoning effort'),'high')
    choose(button('Refresh status'))
    await waitFor(()=>expect(send.mock.calls.filter(([m])=>m.op==='accountStatus')).toHaveLength(2))
    await waitFor(()=>expect((button('Use local client') as HTMLButtonElement).disabled).toBe(false))
    expect((screen.getByLabelText('Model') as HTMLSelectElement).value).toBe('workspace/selected')
    expect((screen.getByLabelText('Reasoning effort') as HTMLSelectElement).value).toBe('high')
    choose(button('Use local client'))
    await waitFor(()=>expect(send.mock.calls.find(([m])=>m.op==='seat')?.[0].arg).toEqual({id:'opencode',model:'workspace/selected',effort:'high'}))
    expect(screen.getByRole('checkbox',{name:'Qwen'}).getAttribute('aria-checked')).toBe('false')
    expect(send.mock.calls.some(([m])=>['run','signIn','add','discover'].includes(m.op))).toBe(false)
  })
  it('makes every cloud preset and both local servers selectable and keeps keys separate',async()=>{
    const send=vi.fn(native)
    web(send)
    choose(await screen.findByRole('button',{name:'Settings'}))
    choose(button('Add provider'))
    expect(catalog).toHaveLength(25)
    expect(new Set(catalog.map(p=>p.icon)).size).toBe(25)
    for(const [name,rows] of [['API key',catalog],['Local server',localServers]] as const){
      choose(button(name))
      for(const p of rows){
        choose(within(screen.getByRole('dialog')).getByText(p.name))
        const base=screen.getByPlaceholderText('https://api.example.com/v1') as HTMLInputElement
        expect(base.value).toBe(initialBase(p,'en'))
        expect((screen.getByLabelText('API protocol') as HTMLSelectElement).value).toBe(p.wire)
        const key=screen.getByPlaceholderText('Enter API key') as HTMLInputElement
        expect(key.value).toBe('')
        moveInput(key,'temporary-credential')
        if(p.regions&&p.regions.length>1){
          const next=p.regions.find(r=>r.url!==base.value)!
          choose(button(next.name))
          expect(key.value).toBe('')
          expect(base.value).toBe(next.url)
        }
        choose(button('Back to providers'))
      }
    }
    expect(send.mock.calls.some(([m])=>['add','run','signIn','seat','discover','modelMenu'].includes(m.op))).toBe(false)
  },15000)
  it('can pick model 197, handles empty filters and rejects a duplicate connection before billing',async()=>{
    const send=vi.fn(async(input:Input)=>{
      if(input.op==='bootstrap')return setup
      if(input.op==='discover')return {models:Array.from({length:197},(_,i)=>'model-'+(i+1))}
      if(input.op==='add')return {...direct,id:'new-api',name:input.arg.name,models:input.arg.models}
      return native(input)
    })
    web(send)
    choose(await screen.findByRole('button',{name:'Settings'}))
    choose(button('Add provider'))
    choose(button('API key'))
    choose(within(screen.getByRole('dialog')).getByText('Qwen'))
    const key=screen.getByPlaceholderText('Enter API key')
    moveInput(key,'temporary-credential')
    choose(button('Fetch models'))
    await screen.findByText('model-1')
    const filter=screen.getByRole('searchbox')
    moveInput(filter,'nonexistent')
    expect(screen.getByText(/No matching models/)).toBeTruthy()
    moveInput(filter,'')
    for(let i=0;i<2;i++)choose(screen.getByText(/^Show more models/))
    choose(screen.getByText('model-197'))
    const name=screen.getByPlaceholderText('My provider')
    moveInput(name,'qwen')
    expect((button('Verify & add') as HTMLButtonElement).disabled).toBe(true)
    moveInput(name,'Second route')
    choose(button('Verify & add'))
    expect((await screen.findByRole('checkbox',{name:'Second route'})).getAttribute('aria-checked')).toBe('true')
    expect(send.mock.calls.find(([m])=>m.op==='add')?.[0].arg.models).toEqual(['model-197'])
    expect(send.mock.calls.some(([m])=>['seat','signIn','run','modelMenu'].includes(m.op))).toBe(false)
  })
})

describe('OpenCode and saved Chat Completions APIs',()=>{
  const client:Provider={id:'opencode',name:'OpenCode',agent:true,installed:true,acp:true,files:true,
    client:'opencode',icon:'opencode',wire:'cli',models:['CLI default'],defaultModel:'client/native'}
  const api:Provider={id:'q-store',name:'Qwen API',wire:'chat',icon:'qwen',base:'https://example.org/v1',models:['qwen-flash','qwen-plus'],hasSecret:true}
  const other:Provider={...api,id:'another',name:'Responses only',wire:'responses',models:['other-model']}
  const catalog=[client,api,other]
  const start=(custom:Record<string,unknown>={},resumeSeats:Record<string,unknown>[]=[] )=>{
    const send=vi.fn(async(input:Input)=>{
      if(input.op==='bootstrap')return {providers:catalog,agentCatalog:[{id:client.id,name:client.name,command:client.client,icon:client.icon}],
        state:{prefs:{...defaults,intro:false,...custom}},resumeSeats,build:'test'}
      if(input.op==='providers')return catalog
      if(input.op==='accountStatus')return 'installed'
      if(input.op==='seat')return 'onDemand'
      if(input.op==='run')return {text:'A complete answer.',input:2,output:4}
      return native(input)
    })
    web(send)
    return send
  }
  it('switches one OpenCode seat to a second Qwen model and uses exactly that route when discussing',async()=>{
    const send=start()
    choose(await screen.findByRole('button',{name:'Model settings for OpenCode'}))
    choose(button('Saved API'))
    const connection=screen.getByLabelText('Saved connection') as HTMLSelectElement
    expect(connection.value).toBe(api.id)
    expect(connection.options).toHaveLength(1)
    expect(connection.options[0].text).toBe('Qwen')
    moveInput(screen.getByLabelText('Model'),'qwen-plus')
    choose(button('Apply & join'))
    const selected=await screen.findByRole('checkbox',{name:'OpenCode'})
    expect(selected.getAttribute('aria-checked')).toBe('true')
    expect(screen.getByRole('checkbox',{name:'Qwen'}).getAttribute('aria-checked')).toBe('false')
    await waitFor(()=>expect(send.mock.calls.find(([m])=>m.op==='seat')?.[0].arg).toMatchObject({id:'opencode',model:'qwen-plus',apiId:api.id,apiBase:api.base}))
    expect(send.mock.calls.some(([m])=>['run','modelMenu','signIn','add','discover'].includes(m.op))).toBe(false)
    choose(screen.getByRole('switch',{name:'Free discussion'}))
    choose(screen.getByRole('checkbox',{name:other.name}))
    choose(button('Decrease limit'))
    moveInput(screen.getByLabelText('Round limit'),'1')
    moveInput(screen.getByLabelText('Meeting agenda'),'Test the linked model.')
    choose(button('Start discussion'))
    await screen.findByText('Final conclusion')
    const runs=send.mock.calls.filter(([m])=>m.op==='run').map(([m])=>m.arg)
    expect(runs).toHaveLength(3)
    const via=runs.filter(r=>r.provider==='opencode')
    expect(via).toHaveLength(2)
    for(const r of via)expect(r).toMatchObject({model:'qwen-plus',apiId:api.id,apiBase:api.base,purpose:'discuss'})
    expect(runs.find(r=>r.provider===other.id)?.apiId).toBeUndefined()
    expect(runs.some(r=>r.provider===api.id)).toBe(false)
    const writes=send.mock.calls.filter(([m])=>m.op==='saveState')
    expect(writes.some(([m])=>!!(m.arg.prefs as Record<string,unknown>).openCode)).toBe(false)
  })
  it('flags two seats sharing an API and unseats only the direct one without deleting the connection',async()=>{
    const send=start({},[{id:'opencode',apiId:api.id,model:'qwen-plus',seat:2},{id:api.id,seat:4},{id:other.id,seat:6}])
    await screen.findByText('Qwen · 2 seats')
    choose(button('Remove the separate Qwen seat'))
    expect(screen.queryByText('Qwen · 2 seats')).toBeNull()
    expect(screen.getByRole('checkbox',{name:'Qwen'}).getAttribute('aria-checked')).toBe('false')
    for(const name of [other.name,client.name])expect(screen.getByRole('checkbox',{name}).getAttribute('aria-checked')).toBe('true')
    choose(button('Model settings for OpenCode'))
    expect((screen.getByLabelText('Model') as HTMLSelectElement).value).toBe('qwen-plus')
    expect(send.mock.calls.some(([m])=>['run','seat','unseat','remove'].includes(m.op))).toBe(false)
  })
  it('remembers a connection only on opt-in from Add provider and leaves the standalone API unselected',async()=>{
    const send=start()
    choose(await screen.findByRole('button',{name:'Settings'}))
    choose(button('Add provider'))
    choose(within(screen.getByRole('dialog')).getByText('OpenCode'))
    choose(await screen.findByRole('button',{name:'Saved API'}))
    moveInput(screen.getByLabelText('Model'),'qwen-plus')
    choose(screen.getByRole('switch',{name:'Remember this API for new meetings'}))
    choose(button('Use this model'))
    await screen.findByRole('checkbox',{name:'OpenCode'})
    expect(screen.getByRole('checkbox',{name:'Qwen'}).getAttribute('aria-checked')).toBe('false')
    await waitFor(()=>{
      const state=send.mock.calls.filter(([m])=>m.op==='saveState').at(-1)?.[0].arg.prefs
      expect(state).toMatchObject({openCode:{apiId:'q-store',apiName:'Qwen',apiBase:api.base,model:'qwen-plus'}})
    })
    choose(screen.getByRole('checkbox',{name:'OpenCode'}))
    choose(button('Model settings for OpenCode'))
    expect((screen.getByLabelText('Model') as HTMLSelectElement).value).toBe('qwen-plus')
    choose(button('OpenCode settings'))
    expect((screen.getByLabelText('Model') as HTMLSelectElement).value).toBe('CLI default')
    choose(button('Apply & join'))
    await waitFor(()=>{
      const latest=send.mock.calls.filter(([m])=>m.op==='seat').at(-1)?.[0].arg
      expect(latest).toMatchObject({id:'opencode',model:'CLI default'})
      expect(latest?.apiId).toBeUndefined()
    })
    expect(send.mock.calls.some(([m])=>['run','signIn','add','discover','modelMenu'].includes(m.op))).toBe(false)
  })
  it('resumes routes by ID and never falls back to a client for a missing API',async()=>{
    const send=start({},[{id:'opencode',apiId:api.id,model:'qwen-plus',seat:2}])
    await screen.findByText(/Qwen · qwen-plus/)
    expect(send.mock.calls.some(([m])=>['run','seat','modelMenu'].includes(m.op))).toBe(false)
    cleanup()
    start({},[{id:'opencode',apiId:'deleted',model:'qwen-plus',seat:2}])
    expect((await screen.findByRole('checkbox',{name:'OpenCode'})).getAttribute('aria-checked')).toBe('false')
  })
  it('allows changing time and rounds independently, starts a visible timer and stops without a summary',async()=>{
    const send=vi.fn(async(input:Input)=>{
      if(input.op==='bootstrap')return {providers:[api,other],state:{prefs:{...defaults,intro:false}},build:'test'}
      if(input.op==='run')return new Promise(()=>{})
      return native(input)
    })
    web(send)
    choose(await screen.findByRole('switch',{name:'Free discussion'}))
    choose(button('Select all'))
    choose(button('8 rounds'))
    choose(button('Time'))
    choose(button('10 minutes'))
    moveInput(screen.getByLabelText('Minutes'),'13')
    choose(button('Increase limit'))
    choose(button('Rounds'))
    expect(button('8 rounds').getAttribute('aria-pressed')).toBe('true')
    choose(button('Time'))
    expect((screen.getByLabelText('Minutes') as HTMLInputElement).value).toBe('14')
    moveInput(screen.getByLabelText('Meeting agenda'),'What should we plan?')
    choose(button('Start discussion'))
    const timer=await screen.findByRole('timer',{name:'Time remaining'})
    expect(timer.textContent).toMatch(/14:00|13:59/)
    choose(button('Stop'))
    await waitFor(()=>expect(screen.queryByRole('timer',{name:'Time remaining'})).toBeNull())
    expect(send.mock.calls.filter(([m])=>m.op==='run')).toHaveLength(2)
    expect(send.mock.calls.find(([m])=>m.op==='cancel')?.[0].arg.ids).toHaveLength(2)
  })
})
