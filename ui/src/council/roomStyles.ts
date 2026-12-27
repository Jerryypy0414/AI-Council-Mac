import type {Finish} from './appearance'
import {createContext} from 'react'

export const interiors=[
  {id:'oak',name:'Oak Studio',description:'Honey oak · morning light',sky:'#fff8e9',ground:'#ac9b91',key:'#fff2d6',fill:'#e4ecff',seat:'#263846',trim:'#d9ac72'},
  {id:'sakura',name:'Sakura House',description:'Paper screens · cherry blossom',sky:'#fff4d7',ground:'#bdaa8e',key:'#ffe6bc',fill:'#ffdfd8',seat:'#415747',trim:'#a55d37'},
  {id:'riviera',name:'Riviera',description:'Limestone · open sea',sky:'#f1fcff',ground:'#dfab88',key:'#d2efff',fill:'#ffebc6',seat:'#21576a',trim:'#d4ad78'},
  {id:'alpine',name:'Alpine Lodge',description:'Cedar · a winter fire',sky:'#ffeddb',ground:'#bf9272',key:'#c6e6ff',fill:'#ffbf85',seat:'#493128',trim:'#b58149'},
  {id:'nocturne',name:'After Hours',description:'Mahogany · city lights',sky:'#cdc9fb',ground:'#97665d',key:'#ffddac',fill:'#a9b6ff',seat:'#421f30',trim:'#ecb364'},
  {id:'orbit',name:'Orbit',description:'Lunar view · blue light',sky:'#aedfff',ground:'#7b84b9',key:'#a5d6ff',fill:'#c0baff',seat:'#1a294a',trim:'#70dfff'}
] as const
export type Interior=typeof interiors[number]
export type RoomId=Interior['id']
export const getRoom=(id?:string)=>interiors.find(r=>r.id===id)??interiors[0]
export const RoomTheme=createContext<{room:Interior;finish?:Finish;choose:(id:RoomId)=>void}>({room:interiors[0],choose:()=>{}})
export const roomPhoto=(room:Interior)=>'./rooms/'+room.id+'.jpg'
