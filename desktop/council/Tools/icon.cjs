// Original 'assembly' mark. Four folded light ribbons surround one open seat.
const {Resvg}=require('../../../ui/node_modules/@resvg/resvg-js')
const fs=require('node:fs')
const shades=[
  ['#f6f9ff','#a6e7ff','#5d9cff','#3958d9','#5465ec'],
  ['#b3fbff','#76d9ff','#6799ff','#5b58eb','#3f33aa'],
  ['#c6ccff','#9485ff','#7163ff','#4d3bb4','#613ada'],
  ['#f6e7ff','#cfb4ff','#9781ff','#6650e9','#5033c0']
]
const defs=shades.map(([a,b,c,d,e],i)=>`
<linearGradient id="wing${i}" gradientUnits="userSpaceOnUse" x1="312" y1="354" x2="680" y2="184">
<stop stop-color="${d}"/><stop offset=".25" stop-color="${c}"/><stop offset=".62" stop-color="${b}"/><stop offset="1" stop-color="${a}"/>
</linearGradient>
<linearGradient id="fold${i}" gradientUnits="userSpaceOnUse" x1="320" y1="452" x2="497" y2="202">
<stop stop-color="${e}"/><stop offset=".36" stop-color="${c}"/><stop offset="1" stop-color="${b}"/>
</linearGradient>`).join('')
const wings=shades.map((_,i)=>`<g transform="rotate(${i*90} 512 512)">
<path d="M278 429C292 322 339 218 454 201C521 192 595 204 654 219C664 222 665 235 656 240L466 349Q411 381 390 444L363 529Z" fill="url(#wing${i})"/>
<path d="M278 429C296 322 339 218 454 201C398 217 381 270 377 330L363 529Z" fill="url(#fold${i})"/>
<path d="M278 429C292 322 339 218 454 201C521 192 595 204 654 219" fill="none" stroke="#fff" stroke-opacity=".6" stroke-width="2.5"/>
<path d="M363 526L378 327Q382 264 411 232" fill="none" stroke="#fff" stroke-opacity=".42" stroke-width="1.6"/>
</g>`).join('')
const box='M512 89C703 89 788 90 856 158C924 226 935 308 935 512C935 716 924 798 856 866C788 934 703 935 512 935C321 935 236 934 168 866C100 798 89 716 89 512C89 308 100 226 168 158C236 90 321 89 512 89Z'
const bg=`<defs>
<linearGradient id="base" x1="0" y1="0" x2=".36" y2="1">
<stop stop-color="#3d4769"/><stop offset=".3" stop-color="#1c203a"/><stop offset=".7" stop-color="#0e1123"/><stop offset="1" stop-color="#08091b"/>
</linearGradient>
<linearGradient id="edge" x2="0" y2="1"><stop stop-color="#bacde8" stop-opacity=".72"/><stop offset=".44" stop-color="#7a85ab" stop-opacity=".34"/><stop offset="1" stop-color="#888abc" stop-opacity=".52"/></linearGradient>
<filter id="shadow" x="-40%" y="-40%" width="180%" height="180%"><feGaussianBlur stdDeviation="20"/></filter>
<filter id="glow" x="-40%" y="-40%" width="180%" height="180%"><feGaussianBlur stdDeviation="44"/></filter></defs>
<path d="${box}" transform="translate(0,15)" fill="#030518" fill-opacity=".41" filter="url(#shadow)"/>
<path d="${box}" fill="url(#base)" stroke="#13132d" stroke-width="8"/>
<path d="${box}" fill="none" stroke="url(#edge)" stroke-width="6"/>
<g transform="translate(0 9)" opacity=".42" filter="url(#glow)">${wings}</g>
<g transform="translate(0 18)" opacity=".75" filter="url(#shadow)" fill="#080715">${wings.replace(/fill="url\(#\w+\)"/g,'fill="#080715"')}</g>`
const make=(mark)=>`<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="${mark?'176 176 672 672':'0 0 1024 1024'}"><defs>${defs}</defs>${mark?'':bg}${wings}</svg>`
const svg=make(false)
fs.mkdirSync('.work/Council.iconset',{recursive:true})
fs.writeFileSync('Resources/Icon.svg',svg)
fs.writeFileSync('../../ui/src/council/mark.svg',make(true))
for(const n of [16,32,128,256,512]) for(const scale of [1,2]){
 const img=new Resvg(svg,{fitTo:{mode:'width',value:n*scale}}).render().asPng()
 fs.writeFileSync(`.work/Council.iconset/icon_${n}x${n}${scale===1?'':'@2x'}.png`,img)
}
