import type {Wire} from './types'
import type {Language} from './i18n'

// Keep one identity per vendor. A different region, plan or API format is
// another way to connect the same provider, never a second directory entry.
export type Region={name:string;url:string}
export type Preset={
  icon:string
  name:string
  hint:string
  aliases:string
  wire:Wire
  base:string
  regions?:Region[]
  examples?:string[]
  manual?:boolean
  note?:string
}

function regional(global:string,mainland:string){
  return {base:global,regions:[{name:'Mainland China',url:mainland},{name:'Global',url:global}]}
}

export const modelProviders:Preset[]=[
  {icon:'mimo',name:'Xiaomi MiMo',hint:'MiMo Platform',aliases:'小米 小米大模型 xiaomi mimo mino mi-mo 米莫',
    wire:'chat',base:'https://api.xiaomimimo.com/v1',examples:['mimo-v2.5-pro'],
    note:'Use a MiMo Platform API key. AI Council sets the api-key header for you.'},
  {icon:'zhipu',name:'Zhipu GLM',hint:'BigModel · Z.AI',aliases:'智谱 智普 智谱清言 清言 智谱AI ChatGLM zhipuai z.ai zai GLM',
    wire:'chat',...regional('https://api.z.ai/api/paas/v4','https://open.bigmodel.cn/api/paas/v4'),
    examples:['glm-5.3-flash','glm-5.4'],note:'Use your general API key from BigModel (China) or Z.AI (global).'},
  // Existing Moonshot connections retain their stored IDs, names and keys.
  {icon:'moonshot',name:'Kimi',hint:'Moonshot AI',aliases:'月之暗面 月之暗面大模型 kimi moonshotai',
    wire:'chat',...regional('https://api.moonshot.ai/v1','https://api.moonshot.cn/v1'),
    examples:['kimi-k3.1-pro'],note:'Choose the region where you created your Moonshot API key.'},
  {icon:'minimax',name:'MiniMax',hint:'API key or M Plan key',aliases:'稀宇科技 海螺 mini max minimaxi',
    wire:'chat',...regional('https://api.minimax.io/v1','https://api.minimax.cn/v1'),examples:['MiniMax-M4']},
  {icon:'openai',name:'OpenAI',hint:'GPT · Responses',aliases:'ChatGPT GPT Codex Chat Completions',
    wire:'responses',base:'https://api.openai.com/v1'},
  {icon:'anthropic',name:'Anthropic',hint:'Claude · Messages',aliases:'Claude Opus Sonnet Haiku 克劳德',
    wire:'anthropic',base:'https://api.anthropic.com/v1'},
  {icon:'gemini',name:'Google Gemini',hint:'Google AI Studio',aliases:'谷歌 双子座 Gemini Gemma',
    wire:'gemini',base:'https://generativelanguage.googleapis.com/v1beta'},
  {icon:'grok',name:'Grok',hint:'xAI',aliases:'x.ai xai grok',
    wire:'chat',base:'https://api.grok.com/v1',regions:[{name:'Grok',url:'https://api.grok.com/v1'},{name:'xAI',url:'https://api.x.ai/v1'}]},
  {icon:'qwen',name:'Qwen',hint:'Alibaba Cloud Model Studio · DashScope',aliases:'阿里巴巴 阿里云 阿里 百炼 通义千问 通义 千问 千文 qianwen Alibaba',
    wire:'chat',base:'https://dashscope.aliyuncs.com/compatible-mode/v1',
    regions:[{name:'Beijing',url:'https://dashscope.aliyuncs.com/compatible-mode/v1'},{name:'Singapore',url:'https://dashscope-intl.aliyuncs.com/compatible-mode/v1'}],
    note:'Use a key for the selected region. For a dedicated workspace, paste its OpenAI-compatible base URL from Model Studio.'},
  {icon:'deepseek',name:'DeepSeek',hint:'DeepSeek Platform',aliases:'深度求索 深度搜索 deep seek',
    wire:'chat',base:'https://api.deepseek.com'},
  {icon:'doubao',name:'Doubao',hint:'Volcengine Ark',aliases:'火山引擎 火山方舟 字节跳动 豆包 doubao bytedance volcengine seed',
    wire:'chat',base:'https://ark.cn-beijing.volces.com/api/v3',
    note:'Choose a chat model from Ark or enter your inference endpoint ID (ep-…).'},
  {icon:'stepfun',name:'StepFun',hint:'Step models',aliases:'阶跃星辰 阶跃 stepfun step',
    wire:'chat',base:'https://api.stepfun.com/v1',examples:['step-5']},
  {icon:'hunyuan',name:'Tencent Hunyuan',hint:'Tencent Cloud · TokenHub',aliases:'腾讯云 腾讯混元 混元 hunyuan tencent hy3 tokenhub',
    wire:'chat',base:'https://tokenhub.tencentmaas.com/v1',examples:['hy3'],
    regions:[{name:'TokenHub',url:'https://tokenhub.tencentmaas.com/v1'},{name:'Hunyuan',url:'https://api.hunyuan.cloud.tencent.com/v1'}]},
  {icon:'qianfan',name:'Baidu Qianfan',hint:'ERNIE · Baidu AI Cloud',aliases:'百度千帆 文心一言 百度智能云 ERNIE wenxin',
    wire:'chat',base:'https://qianfan.baidubce.com/v2',manual:true,
    note:'Enter your Qianfan API key and the model ID shown in the Qianfan console.'},
  {icon:'mistral',name:'Mistral',hint:'La Plateforme',aliases:'mistral le chat codestral 法国',
    wire:'chat',base:'https://api.mistral.ai/v1'},
  {icon:'perplexity',name:'Perplexity',hint:'Sonar',aliases:'pplx sonar 搜索',
    wire:'chat',base:'https://api.perplexity.ai',manual:true,examples:['sonar','sonar-pro']}
]

export const platforms:Preset[]=[
  {icon:'siliconflow',name:'SiliconFlow',hint:'SiliconCloud',aliases:'硅基流动 硅基云 siliconcloud',
    wire:'chat',...regional('https://api.siliconflow.com/v1','https://api.siliconflow.cn/v1')},
  {icon:'router',name:'OpenRouter',hint:'Multi-model API gateway',aliases:'open router 模型路由',
    wire:'chat',base:'https://openrouter.ai/api/v1'},
  {icon:'groq',name:'Groq',hint:'GroqCloud',aliases:'groq cloud llama',
    wire:'chat',base:'https://api.groq.com/openai/v1'},
  {icon:'nvidia',name:'NVIDIA NIM',hint:'NVIDIA API Catalog',aliases:'英伟达 英伟達 辉达 輝達 nvidia nim nemotron',
    wire:'chat',base:'https://integrate.api.nvidia.com/v1'},
  {icon:'together',name:'Together AI',hint:'Together Inference',aliases:'togetherai',
    wire:'chat',base:'https://api.together.ai/v1'},
  {icon:'fireworks',name:'Fireworks AI',hint:'Fireworks Inference',aliases:'fireworksai',
    wire:'chat',base:'https://api.fireworks.ai/inference/v1'},
  {icon:'huggingface',name:'Hugging Face',hint:'Inference Providers',aliases:'huggingface HF hf.co 抱抱脸',
    wire:'chat',base:'https://router.huggingface.co/v1'},
  {icon:'cerebras',name:'Cerebras',hint:'Cerebras Inference',aliases:'cerebras cloud',
    wire:'chat',base:'https://api.cerebras.ai/v1'},
  {icon:'sambanova',name:'SambaNova',hint:'SambaNova Cloud',aliases:'samba nova',
    wire:'chat',base:'https://api.sambanova.ai/v1'}
]
export const catalog=[...modelProviders,...platforms]
export const localServers:Preset[]=[
  {icon:'ollama',name:'Ollama',hint:'Models running on your machine',aliases:'本地 localhost ollama',
    wire:'ollama',base:'http://127.0.0.1:11434/api'},
  {icon:'local',name:'LM Studio',hint:'Local OpenAI-compatible server',aliases:'本地 localhost lmstudio',
    wire:'chat',base:'http://127.0.0.1:1234/v1'}
]
export const custom:Preset={icon:'custom',name:'',base:'',aliases:'',hint:'Any compatible endpoint, including local servers',wire:'chat'}
const presets=new Map([...catalog,...localServers,custom].map(p=>[p.icon,p]))
export const presetFor=(icon:string)=>presets.get(icon)
export function initialBase(p:Preset,language:Language){
  return (language==='zh-Hans'&&p.regions?.find(region=>region.name==='Mainland China')?.url)||p.base
}
export function atPreset(p:Preset,base:string,wire:Wire){
  const url=base.trim().replace(/\/+$/,'')
  return p.icon!=='custom'&&wire===p.wire&&(url===p.base||p.regions?.some(r=>r.url===url)===true)
}
export function searchable(value:string){
  return value.normalize('NFKC').toLowerCase().replace(/[\s._-]+/gu,'')
}
export function matchesProvider(icon:string,query:string,...fields:string[]){
  const p=presetFor(icon)
  if(p)fields.push(p.name,p.aliases,p.hint,p.base,...(p.regions??[]).map(r=>r.url))
  return fields.some(field=>searchable(field).includes(query))
}
