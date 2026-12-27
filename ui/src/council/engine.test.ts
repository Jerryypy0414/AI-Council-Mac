import {describe,it,expect} from 'vitest'
import {Calls} from './bridge'
import {assignmentPrompt,readAssignment,CouncilRun,meeting,notesFor} from './engine'
import {blankRoles,cleanMeeting,eligible,exportNotes,validateTeam} from './types'
import type {Agenda,Meeting,Member,Roles} from './types'
const person=(id:string,agent=false):Member=>({id,agent,name:id,icon:id,model:id+'-model',brief:'',specialty:''})
const [api,gpt,claude]=[person('Qwen API'),person('codex',true),person('claude',true)]
const agenda=(members=[api,gpt,claude]):Agenda=>({question:'Compare camera mounting options for robots',members,planner:api.id,match:'auto',critique:true})
const roles:Roles={chair:api.id,executor:claude.id,reviewer:gpt.id,supervisor:api.id}
class Recorder extends Calls{
  sent:{id:string;action:string;folder?:string;purpose?:'execute'|'discuss'}[]=[]
  fail=''
  override async ask(member:Member,prompt:string,folder?:string,purpose?:'execute'|'discuss'){
    const action=prompt.match(/assignment is ([^.]+)\./)?.[1]||''
    this.sent.push({id:member.id,action,folder,purpose})
    if(this.fail===member.id+'/'+action)throw new Error('Expected test failure')
    return {text:action+' reply',input:1,output:2}
  }
}
function job(data:Meeting=meeting(agenda(),roles,'')){
  const calls=new Recorder()
  const run=new CouncilRun(data,()=>{},()=>{},calls)
  return {run,calls}
}
describe('AI Council role selection',()=>{
  it('advertises only the available agents as executors',()=>{
    const prompt=assignmentPrompt(agenda([api,{...gpt,cost:'plan'}]))
    expect(prompt).toContain('Only these seats can execute: 2')
    expect(prompt).toContain('"costPreference": "plan"')
    expect(eligible([api,gpt,claude],'executor')).toEqual([gpt,claude])
    expect(eligible([api,claude],'chair')).toEqual([api,claude])
  })
  it('parses the selected planner output by seat, including code fences',()=>{
    const value=readAssignment('Here is my suggestion\n```json\n{"chair":1,"executor":3,"reviewer":2,"supervisor":1,"reason":"Project experience."}\n```',agenda().members)
    expect(value.team).toEqual(roles)
    expect(value.reason).toBe('Project experience.')
  })
  it('refuses an unknown seat, an API as executor or a participant outside the meeting',()=>{
    for(const id of [1,4,0,'missing']){
      expect(()=>readAssignment(JSON.stringify({chair:3,executor:id,reviewer:1,supervisor:2}),agenda().members)).toThrow()
    }
    expect(validateTeam([api,gpt],roles)).toBe(false)
    expect(()=>meeting(agenda(),{...roles,executor:api.id},'')).toThrow()
    expect(()=>meeting(agenda([api,api]),{...blankRoles(),chair:api.id},'')).toThrow()
  })
  it('lets either Codex or Claude perform the executor role',()=>{
    for(const m of [gpt,claude]){
      const team={chair:m.id,executor:m.id,reviewer:m.id,supervisor:m.id}
      expect(validateTeam([m],team)).toBe(true)
    }
  })
  it('accepts a chair-only team if every participant uses an API',()=>{
    const {team}=readAssignment('{"chair":1}',[api])
    expect(team).toEqual({...blankRoles(),chair:api.id})
    expect(validateTeam([api],{...team,executor:api.id})).toBe(false)
    expect(assignmentPrompt(agenda([api]))).toContain('Discussion only')
  })
})
describe('Meeting lifecycle',()=>{
  it('uses the selected participants and pauses after the decision',async()=>{
    const {run,calls}=job()
    await expect(run.start('execute')).rejects.toThrow()
    await run.start('discuss')
    expect(run.current.phase).toBe('decided')
    expect(calls.sent).toHaveLength(7)
    expect(calls.sent.every(x=>x.purpose==='discuss'&&!x.folder)).toBe(true)
    expect(calls.sent.at(-1)?.id).toBe(api.id)
    await run.start('execute',{path:'/tmp/test',folder:'user-grant'})
    expect(calls.sent.filter(x=>x.purpose==='execute')).toEqual([{id:claude.id,action:'Execution',folder:'user-grant',purpose:'execute'}])
    expect(calls.sent.filter(x=>x.folder)).toHaveLength(1)
    expect(calls.sent.slice(-2).map(x=>x.id)).toEqual([gpt.id,api.id])
    expect(run.current.phase).toBe('done')
    expect(exportNotes(run.current)).toContain('Project — /tmp/test')
    await expect(run.start('execute')).rejects.toThrow()
  })
  it('blocks execution on API-only sessions at every entry point',async()=>{
    const {run,calls}=job(meeting(agenda([api]),{...blankRoles(),chair:api.id},''))
    await run.start('discuss')
    expect(run.current.phase).toBe('discussionDone')
    expect(calls.sent.map(x=>x.action)).toEqual(['Proposal','Decision'])
    await expect(run.start('execute')).rejects.toThrow()
    run.update({phase:'decided'})
    await expect(run.start('execute')).rejects.toThrow()
    await expect(new Calls().ask(api,'test',undefined,'execute')).rejects.toThrow()
    await expect(new Calls().ask(api,'test','folder')).rejects.toThrow()
  })
  it('keeps all API-only members in proposal and peer review and stops there',async()=>{
    const {run,calls}=job(meeting(agenda([api,person('Grok API')]),{...blankRoles(),chair:api.id},''))
    await run.start('discuss')
    expect(calls.sent).toHaveLength(5)
    expect(run.current.phase).toBe('discussionDone')
    expect(notesFor(run.current,'Peer review')).toHaveLength(2)
  })
  it('retries only the missing participant and avoids provider substitution',async()=>{
    const {run,calls}=job()
    calls.fail='codex/Proposal'
    await run.start('discuss')
    expect(run.current.failedPhase).toBe('Proposal')
    calls.fail=''
    await run.start('retry')
    expect(run.current.phase).toBe('decided')
    expect(calls.sent.filter(x=>x.action==='Proposal').map(x=>x.id)).toEqual([api.id,gpt.id,claude.id,gpt.id])
  })
  it('does not redo project writes when retrying the reviewer',async()=>{
    const {run,calls}=job()
    await run.start('discuss')
    calls.fail='codex/Review'
    await run.start('execute',{folder:'user-grant',path:'/tmp/project'})
    expect(run.current.failedPhase).toBe('Review')
    calls.fail=''
    await run.start('retry')
    expect(run.current.phase).toBe('done')
    expect(calls.sent.filter(x=>x.action==='Execution')).toHaveLength(1)
  })
  it('refuses to repeat a failed project write',async()=>{
    const {run,calls}=job()
    await run.start('discuss')
    calls.fail='claude/Execution'
    await run.start('execute',{folder:'user-grant',path:'/tmp/project'})
    await expect(run.start('retry')).rejects.toThrow()
    expect(calls.sent.filter(x=>x.action==='Execution')).toHaveLength(1)
  })
  it('marks interrupted meetings as stopped without issuing new calls',async()=>{
    const {run,calls}=job()
    const p=run.start('discuss')
    expect(cleanMeeting(run.current).phase).toBe('stopped')
    run.cancel()
    await p
    expect(run.current.phase).toBe('stopped')
    expect(calls.sent.every(x=>x.action==='Proposal')).toBe(true)
  })
})
