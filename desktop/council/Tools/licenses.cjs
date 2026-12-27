const fs=require('node:fs')
const path=require('node:path')
const root=path.resolve(__dirname,'../../../ui')
const lock=JSON.parse(fs.readFileSync(path.join(root,'package-lock.json'),'utf8'))
const full=fs.readFileSync(path.resolve(__dirname,'../../../LICENSE'),'utf8')
console.log('AI Council · Third-party notices\n')
console.log('Consilium\n'+full)
const seen=new Set()
for (const [file,ref] of Object.entries(lock.packages)) {
 if(!file||ref.dev||ref.optional)continue
 const dir=path.join(root,file)
 if(!fs.existsSync(dir))continue
 const pkg=JSON.parse(fs.readFileSync(path.join(dir,'package.json'),'utf8'))
 if(pkg.name.startsWith('@types/')||seen.has(pkg.name))continue
 seen.add(pkg.name)
 const notice=fs.readdirSync(dir).find(n=>/^licen[sc]e(\..+)?$/i.test(n))
 const text=notice?fs.readFileSync(path.join(dir,notice),'utf8'):pkg.name==='@lobehub/icons-static-svg'?full.replace(/Copyright.*/,'Copyright © 2023 LobeHub'):pkg.license
 console.log('\n'+pkg.name+' '+pkg.version+'\n'+text+'\n')
}
console.log('Provider marks identify their respective owners. Client software is separately licensed by its respective provider. The public application uses clients installed on this Mac.')
