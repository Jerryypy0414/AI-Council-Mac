import {createContext,useContext} from 'react'
import {zh} from './zh-Hans'

export type Language='en'|'zh-Hans'
export type LanguagePreference=Language|'system'
export function preference(value?:string):LanguagePreference{
  return value==='system'||value==='zh-Hans'?value:'en'
}
export function resolveLanguage(value?:string,system?:string):Language{
  const choice=preference(value)
  if(choice!=='system')return choice
  return /^zh(?:[-_]|$)/i.test(system||'')?'zh-Hans':'en'
}
// Interpolate only trusted UI strings. Keep names, prompts, replies and IDs verbatim.
export type Translate=(key:string,values?:Record<string,string|number>)=>string
// Native errors include specific client names and HTTP codes. Translate only
// complete known messages, retaining the values exactly as the client sent them.
const diagnostics=Object.keys(zh).filter(key=>key.endsWith('.')&&/\{(name|code)\}/.test(key)).map(key=>{
  const pattern=key.split(/(\{name\}|\{code\})/).map(part=>{
    if(part==='{name}')return '(?<name>.{1,120})'
    if(part==='{code}')return '(?<code>-?[0-9]{1,12})'
    return part.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')
  }).join('')
  return {key,regex:new RegExp('^'+pattern+'$')}
})
export function localize(language:Language){
  const locale=language==='zh-Hans'?'zh-CN':'en-US'
  const t:Translate=(key,values)=>{
    const text=language==='zh-Hans'&&Object.hasOwn(zh,key)?zh[key]:key
    return values?text.replace(/\{(\w+)\}/g,(token,id:string)=>Object.hasOwn(values,id)?String(values[id]):token):text
  }
  const count=(n:number,singular:string,plural:string)=>t(n===1?singular:plural,{count:n})
  const effort=(level:string)=>t(level==='xhigh'?'Extra high':level.slice(0,1).toUpperCase()+level.slice(1))
  const message=(value:string)=>{
    if(language==='en'||Object.hasOwn(zh,value))return t(value)
    for(const {key,regex} of diagnostics){
      const match=regex.exec(value)
      if(match?.groups)return t(key,match.groups)
    }
    return value
  }
  return {language,locale,t,count,effort,message}
}
const languages={en:localize('en'),'zh-Hans':localize('zh-Hans')}
export const strings=(language:Language)=>languages[language]
export const LanguageContext=createContext(languages.en)
export function useI18n(){return useContext(LanguageContext)}
