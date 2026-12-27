import {describe,it,expect,vi} from 'vitest'
import {Calls} from './bridge'
import {CouncilRun,meeting,notesFor} from './engine'
import {clockText,discussionRoles,discussionTranscript,readTurn,roundLimit,timeLimit,summarySeat,turns} from './discussion'
import {blankRoles,cleanMeeting,exportNotes} from './types'
import type {Agenda,Member,Answer} from './types'
import {strings} from './i18n'
import {framing,nearestSpot,project,TAU} from './projection'
import {gardenSeason} from './outdoors/garden'

const api=(id:string):Member=>({id,name:id,model:'model-'+id,icon:'custom',agent:false,brief:'',specialty:''})
const A=api('A'), B={...api('B'),brief:'Private brief for B only',effort:'high'}
const C={...api('C'),agent:true,files:true}
const agenda=(members=[A,B,C],limit=5):Agenda=>({
  mode:'free',members,question:'Discuss the testing plan.',match:'auto',critique:true,
  roundLimit:limit,planner:'A',summarizer:'B'
})
const create=(a=agenda())=>meeting(a,discussionRoles(a),'')
type Request={id:string;purpose:string;model:string;effort?:string;folder?:string;action:string;prompt:string;round:number}
const reply=({id,round,action}:Request)=>round?id+' round '+round+'\n[[READY]]':action+' by '+id
class TestTransport extends Calls{
  sent:Request[]=[]
  serve:(r:Request)=>string|Promise<string>=reply
  override async ask(m:Member,prompt:string,folder?:string,purpose:'execute'|'discuss'='discuss'):Promise<Answer>{
    const action=/assignment is ([^.]+)\./.exec(prompt)?.[1]||''
    const round=Number(/Round (\d+) of (?:at most|a timed)/.exec(prompt)?.[1]||0)
    const request={id:m.id,model:m.model,effort:m.effort,round,action,prompt,purpose,folder}
    this.sent.push(request)
    const text=await this.serve(request)
    return {text,input:14,output:9,receipt:{type:m.agent?'agent':'api',model:m.model,client:m.name}}
  }
}
function prepare(m=create()){
  const transport=new TestTransport()
  const record=vi.fn()
  const run=new CouncilRun(m,()=>{},record,transport)
  return {run,transport,record}
}
function hold(){
  let release!:(s:string)=>void
  const wait=new Promise<string>(ok=>{release=ok})
  return {wait,release}
}
describe('Free discussion',()=>{
  it('requires two distinct seats and a real chair, with no executor assigned',()=>{
    expect(()=>create(agenda([A]))).toThrow('at least two')
    expect(()=>create(agenda([A,A]))).toThrow('distinct')
    expect(()=>meeting(agenda(),{...blankRoles(),chair:'X'},'')).toThrow()
    expect(()=>meeting(agenda(),{...blankRoles(),chair:'B',executor:'C'},'')).toThrow()
    expect(summarySeat(agenda([A,C]))).toBe(A)
    expect(roundLimit(agenda([A,B],99))).toBe(5)
    expect(roundLimit(agenda([A,B],8))).toBe(8)
    const single={...agenda([A]),mode:'structured' as const}
    expect(meeting(single,{...blankRoles(),chair:'A'},'').phase).toBe('discussing')
  })
  it('opens independently, passes real replies to the next speaker and concludes only after everyone signals readiness',async()=>{
    const {run,transport,record}=prepare()
    const work=run.start('discuss')
    expect(transport.sent.map(r=>r.id)).toEqual(['A','B','C'])
    expect(run.current.notes.every(n=>n.status==='pending')).toBe(true)
    await work
    expect(transport.sent.map(r=>r.id)).toEqual(['A','B','C','B','C','A','B'])
    expect(transport.sent.every(r=>r.purpose==='discuss'&&!r.folder)).toBe(true)
    expect(transport.sent.filter(r=>r.id==='B').every(r=>r.effort==='high'&&r.model==='model-B')).toBe(true)
    for(const r of transport.sent){
      expect(r.prompt.includes('Private brief for B only')).toEqual(r.id==='B')
      expect(r.prompt.includes('Conversation (quoted JSON)')).toBe(r.round!==1)
    }
    expect(transport.sent[3].prompt).toContain('C round 1')
    expect(transport.sent[4].prompt).toContain('B round 2')
    expect(transport.sent[3].prompt).not.toContain('B round 2')
    expect(transport.sent.at(-1)?.prompt).toContain('A round 2')
    expect(transport.sent.at(-1)?.action).toBe('Decision')
    expect(run.current).toMatchObject({phase:'discussionDone',discussionEnd:'ready'})
    expect(turns(run.current,1).every(n=>n.ready===undefined)).toEqual(true)
    expect(turns(run.current,2).every(n=>n.ready===true)).toEqual(true)
    expect(run.current.notes.every(n=>n.ended&&n.receipt&&n.output===9)).toBe(true)
    expect(record).toHaveBeenCalledTimes(7)
    const exported=exportNotes(run.current,strings('zh-Hans').t)
    expect(exported).toContain('第 2 轮')
    expect(exported).toContain('总结人 — B')
    expect(exported).toContain('最终结论 · B')
    expect(exported).not.toMatch(/\[\[READY\]\]|undefined|执行人/)
    await expect(run.start('execute')).rejects.toThrow()
  })
  it('keeps a dialogue alternating and allows a genuine disagreement to move it into another round',async()=>{
    const {run,transport}=prepare(create(agenda([A,B])))
    transport.serve=r=>r.round===2&&r.id==='A'?'Can we test the exception?\n[[CONTINUE]]':reply(r)
    await run.start('discuss')
    expect(turns(run.current).map(n=>n.who).join('')).toBe('ABABAB')
    expect(turns(run.current,2)[0].ready).toBe(false)
    expect(transport.sent[4].prompt).toContain('Can we test the exception?')
    expect(run.current.discussionEnd).toBe('ready')
    expect(notesFor(run.current,'Decision')).toHaveLength(1)
  })
  it('treats malformed, quoted or absent markers as undecided and respects the budget',async()=>{
    expect(readTurn('A quoted [[READY]]',2).ready).toBeUndefined()
    expect(readTurn('Quote\n[[READY]]\nMore work',2).ready).toBeUndefined()
    expect(readTurn('Statement\r\n**[[ready]]**',2)).toEqual({text:'Statement',ready:true})
    expect(()=>readTurn('[[CONTINUE]]',2)).toThrow()
    const {run,transport}=prepare(create(agenda([A,B],3)))
    transport.serve=r=>r.round?r.id+' argument '+r.round:reply(r)
    await run.start('discuss')
    expect(transport.sent).toHaveLength(7)
    expect(run.current.discussionEnd).toBe('limit')
    expect(transport.sent.at(-1)?.prompt).toContain('may still disagree')
  })
  it('stops repeated arguments without recording agreement',async()=>{
    const {run,transport}=prepare()
    transport.serve=r=>r.round?'Same position '+r.id+'\n[[CONTINUE]]':reply(r)
    await run.start('discuss')
    expect(run.current.discussionEnd).toBe('repeated')
    expect(turns(run.current)).toHaveLength(9)
    expect(notesFor(run.current,'Decision')).toHaveLength(1)
  })
  it('finishes the opening round when asked to summarize, even with more than four seats',async()=>{
    const {run,transport}=prepare(create(agenda([A,B,C,api('D'),api('E')])))
    const gate=hold()
    transport.serve=r=>r.id==='C'?gate.wait:reply(r)
    const work=run.start('discuss')
    expect(transport.sent).toHaveLength(4)
    run.summarize();run.summarize()
    gate.release('C opening')
    await work
    expect(turns(run.current)).toHaveLength(5)
    expect(transport.sent).toHaveLength(6)
    expect(transport.sent.at(-1)?.prompt).toContain('E round 1')
    expect(run.current.discussionEnd).toBe('requested')
  })
  it('wraps after the current speaker and includes their reply in the conclusion',async()=>{
    const {run,transport}=prepare()
    const gate=hold()
    transport.serve=r=>r.round===2?gate.wait:reply(r)
    const work=run.start('discuss')
    await vi.waitFor(()=>expect(transport.sent.at(-1)?.round).toBe(2))
    run.summarize()
    gate.release('Do not omit this last point.\n[[CONTINUE]]')
    await work
    expect(transport.sent).toHaveLength(5)
    expect(transport.sent.at(-1)?.prompt).toContain('Do not omit this last point.')
    expect(run.current.discussionEnd).toBe('requested')
  })
  it('honors stop while requests are outstanding and discards late replies',async()=>{
    const {run,transport,record}=prepare()
    const gate=hold()
    transport.serve=()=>gate.wait
    const work=run.start('discuss')
    run.cancel();run.summarize()
    gate.release('Too late');await work
    expect(run.current.phase).toBe('stopped')
    expect(run.current.notes.every(n=>n.status==='stopped')).toBe(true)
    expect(transport.sent).toHaveLength(3)
    expect(record).not.toHaveBeenCalled()
  })
  it.each([1,2,0])('retries only missing work after a failure in round %i (0 = final synthesis)',async round=>{
    const {run,transport}=prepare()
    transport.serve=r=>{
      if(r.round!==round||r.id!=='B')return reply(r)
      if(round===1)throw new Error('Simulated connection failure')
      return '[[READY]]'
    }
    await run.start('discuss')
    expect(run.current.phase).toBe('failed')
    const done=run.current.notes.filter(n=>n.status==='complete')
    const saved=cleanMeeting(JSON.parse(JSON.stringify(run.current)))
    const next=prepare(saved)
    await next.run.start('retry')
    expect(next.run.current.phase).toBe('discussionDone')
    expect(done.length+next.transport.sent.length).toBe(7)
    expect(next.transport.sent[0]).toMatchObject({id:'B',round})
    expect(next.run.current.notes.filter(n=>n.status==='failed')).toHaveLength(1)
    expect(notesFor(next.run.current,'Decision')).toHaveLength(1)
    expect(turns(next.run.current)).toHaveLength(6)
    if(!round)expect(next.transport.sent).toHaveLength(1)
  })
  it('keeps history bounded with attribution and without private metadata',async()=>{
    const {run,transport}=prepare(create(agenda([A,B,C],8)))
    transport.serve=r=>r.round?'Point '+r.id+r.round+'🦋'.repeat(3000)+' ending '+r.round:reply(r)
    await run.start('discuss')
    const items=discussionTranscript(run.current)
    expect(items).toHaveLength(24)
    expect(items.reduce((n,v)=>n+v.message.length,0)).toBeLessThanOrEqual(24000)
    expect(items.every(n=>n.seat&&n.message.includes('ending')&&!/[\uD800-\uDFFF]/u.test(n.message))).toBe(true)
    expect(JSON.stringify(items)).not.toContain('Private brief')
    expect(JSON.stringify(items)).not.toContain('receipt')
    expect(items.at(-1)!.message.length).toBeGreaterThan(items[0].message.length)
  })
  it('only sends an execution request to a capable agent after a separate explicit assignment',async()=>{
    const {run}=prepare()
    await run.start('discuss')
    const team={chair:'B',executor:'C',reviewer:'B',supervisor:'A'}
    const bad=prepare({...run.current,roles:{...team,executor:'A'}})
    await expect(bad.run.start('execute')).rejects.toThrow()
    expect(bad.transport.sent).toEqual([])
    const next=prepare({...run.current,roles:team})
    await next.run.start('execute',{path:'/fixture',folder:'selected-grant'})
    expect(next.transport.sent.map(r=>r.action)).toEqual(['Execution','Review','Supervision'])
    expect(next.transport.sent.map(r=>r.folder)).toEqual(['selected-grant',undefined,undefined])
    expect(next.transport.sent[0]).toMatchObject({id:'C',purpose:'execute'})
    expect(next.transport.sent[0].prompt).toContain('Decision by B')
    expect(next.run.current.phase).toBe('done')
  })
})
describe('Panorama',()=>{
  it('cycles all four seasons with continuous handoffs',()=>{
    expect([0,8,16,24,32].map(t=>gardenSeason(t).from)).toEqual([0,1,2,3,0])
    expect(gardenSeason(31.999).blend).toBeCloseTo(1)
    expect(gardenSeason(32).blend).toBe(0)
  })
  it('keeps all drag targets aligned with the camera during the transition',()=>{
    for(const [width,height] of [[530,402],[735,470],[912,370],[880,558]]){
      for(const wide of [0,.3,.72,1]){
        const frame=framing(width,height,wide)
        for(let seat=0;seat<8;seat++){
          const at=project(seat*TAU/8,1.1,frame)
          expect(nearestSpot([],'A',at.x*width/100,at.y*height/100,width,height,wide)).toBe(seat)
        }
      }
    }
  })
})

const timed=(minutes=1)=>create({...agenda(),limitMode:'time',durationMinutes:minutes})
describe('Discussion limits',()=>{
  it('accepts custom round and minute budgets, including partial last seconds',()=>{
    expect(roundLimit(agenda([A,B],12))).toBe(12)
    expect(roundLimit(agenda([A,B],0))).toBe(5)
    expect(timeLimit(timed(120).agenda)).toBe(120)
    for(const n of [-2,0,4.2,121,NaN,Infinity])expect(timeLimit(timed(n).agenda)).toBe(5)
    expect([1,-3,60000,60001,7200000].map(clockText)).toEqual(['00:01','00:00','01:00','01:01','120:00'])
  })
  it('can stop after one complete opening round with a single summary',async()=>{
    const {run,transport}=prepare(create(agenda([A,B,C],1)))
    await run.start('discuss')
    expect(transport.sent.map(r=>r.round)).toEqual([1,1,1,0])
    expect(run.current.discussionEnd).toBe('limit')
  })
  it('cancels just the active turns at the deadline and never incorporates late replies',async()=>{
    vi.useFakeTimers()
    try{
      const {run,transport,record}=prepare(timed())
      const interrupt=vi.spyOn(transport,'interruptTurns')
      const gate=hold(),final=hold()
      transport.serve=r=>r.action==='Decision'?final.wait:r.id==='A'?'Original position':gate.wait
      const work=run.start('discuss')
      expect(run.current.discussionDeadline).toBe(Date.now()+60000)
      await vi.advanceTimersByTimeAsync(59999)
      expect(transport.sent).toHaveLength(3)
      await vi.advanceTimersByTimeAsync(1)
      expect(interrupt).toHaveBeenCalledTimes(1)
      expect(transport.sent).toHaveLength(4)
      expect(transport.sent[3]).toMatchObject({id:'B',action:'Decision'})
      expect(transport.sent[3].prompt).toContain('Original position')
      expect(transport.sent[3].prompt).toContain('timer has expired')
      expect(run.current.discussionEnd).toBe('time')
      expect(run.current.discussionDeadline).toBeUndefined()
      gate.release('Late reply')
      await vi.advanceTimersByTimeAsync(90000)
      expect(run.current.phase).toBe('discussing')
      final.release('A limited conclusion')
      await work
      expect(run.current.notes.filter(n=>n.status==='stopped')).toHaveLength(2)
      expect(turns(run.current)).toHaveLength(1)
      expect(run.current.discussionElapsed).toBe(60000)
      expect(record).toHaveBeenCalledTimes(2)
      expect(notesFor(run.current,'Decision')).toHaveLength(1)
      expect(exportNotes(run.current)).not.toContain('Late reply')
      expect(exportNotes(run.current,strings('zh-Hans').t)).toContain('限时 1 分钟')
      expect(vi.getTimerCount()).toBe(0)
    }finally{vi.useRealTimers()}
  })
  it('requires a deliberate retry if no one replies before the time limit',async()=>{
    vi.useFakeTimers()
    try{
      const {run,transport}=prepare(timed())
      const gate=hold()
      transport.serve=()=>gate.wait
      const work=run.start('discuss')
      await vi.advanceTimersByTimeAsync(60000)
      await work
      expect(run.current).toMatchObject({phase:'failed',failedPhase:'Discussion',discussionElapsed:0})
      expect(transport.sent).toHaveLength(3)
      const retry=prepare(run.current)
      await retry.run.start('retry')
      gate.release('Late')
      expect(retry.run.current.discussionEnd).toBe('ready')
      expect(turns(retry.run.current)).toHaveLength(6)
      expect(vi.getTimerCount()).toBe(0)
    }finally{vi.useRealTimers()}
  })
  it('does not apply the default five rounds to a timed meeting or restart a failed summary',async()=>{
    vi.useFakeTimers()
    try{
      const {run,transport}=prepare(timed())
      const gate=hold()
      transport.serve=r=>{
        if(!r.round)throw new Error('summary offline')
        return r.round===8?gate.wait:r.id+' changed '+r.round+'\n[[CONTINUE]]'
      }
      const work=run.start('discuss')
      await vi.advanceTimersByTimeAsync(60000)
      await work
      expect(turns(run.current)).toHaveLength(21)
      expect(run.current.failedPhase).toBe('Decision')
      const retry=prepare(run.current)
      await retry.run.start('retry')
      expect(retry.transport.sent.map(t=>t.action)).toEqual(['Decision'])
      expect(retry.run.current.discussionEnd).toBe('time')
      gate.release('Late')
      expect(vi.getTimerCount()).toBe(0)
    }finally{vi.useRealTimers()}
  })
  it('keeps remaining time on retry, excluding downtime and completed turns',async()=>{
    vi.useFakeTimers()
    try{
      const {run,transport}=prepare(timed())
      const gate=hold()
      transport.serve=async r=>{if(r.id==='A'){await gate.wait;throw Error('offline')}return reply(r)}
      const work=run.start('discuss')
      await vi.advanceTimersByTimeAsync(15000)
      gate.release('Go')
      await work
      expect(run.current.discussionElapsed).toBe(15000)
      await vi.advanceTimersByTimeAsync(120000)
      const next=prepare(run.current)
      const retry=next.run.start('retry')
      expect(next.run.current.discussionDeadline).toBe(Date.now()+45000)
      await retry
      expect(next.transport.sent.filter(r=>r.round===1).map(r=>r.id)).toEqual(['A'])
      expect(next.run.current.discussionEnd).toBe('ready')
      expect(vi.getTimerCount()).toBe(0)
    }finally{vi.useRealTimers()}
  })
  it('user stop wins and does not wait for a hung client or start a summary',async()=>{
    vi.useFakeTimers()
    try{
      const {run,transport}=prepare(timed())
      const gate=hold()
      transport.serve=()=>gate.wait
      const work=run.start('discuss')
      run.cancel()
      await work
      await vi.advanceTimersByTimeAsync(65000)
      gate.release('late')
      expect(transport.sent).toHaveLength(3)
      expect(run.current.phase).toBe('stopped')
      expect(run.current.discussionDeadline).toBeUndefined()
      expect(vi.getTimerCount()).toBe(0)
    }finally{vi.useRealTimers()}
  })
})
