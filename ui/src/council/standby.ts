import {useEffect,useRef,useState} from 'react'
import {call} from './bridge'
import {errorText} from './types'
import type {Member} from './types'

export type SeatStatus='starting'|'ready'|'onDemand'|'error'
export type Seats=Record<string,SeatStatus>
export function useStandby(members:Member[],live:string,report:(s:string)=>void){
  // Restoring an idle roster must never launch clients. Only a subsequent
  // seat or model change opts that client back into the normal warm-up path.
  const initial=useRef(members.filter(m=>m.agent)).current
  const [states,set]=useState<Seats>(()=>Object.fromEntries(initial.map(m=>[m.id,'onDemand'])))
  const pending=useRef(new Map<string,symbol>(initial.map(m=>[m.id,Symbol()])))
  const agents=JSON.stringify(members.filter(m=>m.agent).map(m=>[m.id,m.model,m.effort||'',m.apiId||'',m.apiBase||'']))
  const configs=useRef(new Map<string,string>(initial.map(m=>[m.id,m.model+'\n'+(m.effort||'')+'\n'+(m.apiId||'')+'\n'+(m.apiBase||'')])))
  const start=(id:string,model:string,effort:string,apiId:string,apiBase:string)=>{
    const token=Symbol()
    pending.current.set(id,token)
    set(s=>({...s,[id]:'starting'}))
    void call<SeatStatus>('seat',{id,model,effort,...(apiId?{apiId,apiBase}:{})}).then(status=>{
      if(pending.current.get(id)===token)set(s=>({...s,[id]:status}))
    }).catch(e=>{
      if(pending.current.get(id)===token){set(s=>({...s,[id]:'error'}));report(errorText(e))}
    })
  }
  useEffect(()=>{
    // Leave waiting participants in the pool while the first calls are dispatched.
    if(live)return
    const requests=JSON.parse(agents) as [string,string,string,string,string][]
    const desired=requests.map(a=>a[0])
    for(const id of pending.current.keys())if(!desired.includes(id)){
      pending.current.delete(id);configs.current.delete(id)
      void call('unseat',{id}).catch(()=>{})
      set(prev=>{const next={...prev};delete next[id];return next})
    }
    for(const [id,model,effort,apiId,apiBase] of requests){
      const fingerprint=model+'\n'+effort+'\n'+apiId+'\n'+apiBase
      if(configs.current.get(id)===fingerprint)continue
      configs.current.set(id,fingerprint)
      start(id,model,effort,apiId,apiBase)
    }
    if(!desired.length)return
    const timer=setInterval(()=>{
      void call<string[]>('standby').then(list=>{
        set(old=>{
          const lost=Object.keys(old).filter(id=>old[id]==='ready'&&!list.includes(id))
          if(!lost.length)return old
          const next={...old}
          for(const id of lost)next[id]='onDemand'
          return next
        })
      }).catch(()=>{})
    },6000)
    return ()=>clearInterval(timer)
  },[agents,live])
  return states
}
export const seatLabel=(state?:SeatStatus)=>state==='ready'?'Ready':state==='starting'?'Starting…':state==='error'?'Launch failed':'On demand'
