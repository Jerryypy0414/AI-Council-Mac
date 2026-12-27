import {uid} from './types'
import type {Answer, Member} from './types'
declare global {
  interface Window {
    webkit?: {messageHandlers:{council:{postMessage:(v:unknown)=>Promise<unknown>}}}
  }
}
export async function call<T>(op:string,arg:unknown={},requestID:string=uid()):Promise<T> {
  const port=window.webkit?.messageHandlers.council
  if(!port) throw new Error('Open the installed AI Council app to use your local agents.')
  return await port.postMessage({op,arg,requestID}) as T
}
export class Calls {
  ids=new Set<string>()
  stopped=false
  async ask(member:Member,prompt:string,folder?:string,purpose:'execute'|'discuss'='discuss'):Promise<Answer>{
    if((folder||purpose==='execute')&&!member.agent)throw new Error('Only an agent can execute the decision.')
    if(this.stopped) throw new Error('Request cancelled.')
    const id=uid()
    this.ids.add(id)
    try{
      const result=await call<Answer>('run',{provider:member.id,model:member.model,...(member.apiId?{apiId:member.apiId,apiBase:member.apiBase}:{}),effort:member.effort||'',prompt,purpose,folder:folder||''},id)
      if(this.stopped) throw new Error('Request cancelled.')
      return result
    } finally {this.ids.delete(id)}
  }
  interruptTurns(){
    // Snapshot the current requests so a subsequent summary is never cancelled.
    const ids=Array.from(this.ids)
    if(ids.length)void call('cancel',{ids}).catch(()=>{})
  }
  stop(){
    this.stopped=true
    this.interruptTurns()
  }
}
