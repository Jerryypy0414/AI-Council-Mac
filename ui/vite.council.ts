import {defineConfig} from 'vite'
import react from '@vitejs/plugin-react'
import {resolve} from 'node:path'

export default defineConfig({
  plugins:[react()],
  base:'./',
  publicDir:false,
  define:{'process.env.NODE_ENV':JSON.stringify('production')},
  build:{
    target:'safari17',
    outDir:resolve('../desktop/council/.work/Site'),
    emptyOutDir:true,
    lib:{entry:resolve('src/council/main.tsx'),name:'Council',formats:['iife'],fileName:()=>'council.js',cssFileName:'council'},
    cssCodeSplit:false
  }
})
