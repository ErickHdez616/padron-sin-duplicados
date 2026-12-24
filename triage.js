/** Compress evidence for a triage exercise. Never transmit these flags. */
import {readFileSync} from 'node:fs'
import {candidates,normalize} from './docs/match.js'
const load=path=>JSON.parse(readFileSync(path,'utf8'))
const rows=load('docs/independent.json')
const records=new Map(rows.map(r=>[r.id,normalize(r)]))
const pairs=candidates(rows).pairs
const comparison=(a,b)=>!a||!b?'absent':a===b?'same':'different'
export function signals(pair,index){
 const [l,r]=pair.key.split('|').map(k=>records.get(k))
 const field=k=>comparison(l[k],r[k])
 const tokensA=l.name.split(' '), tokensB=r.name.split(' ')
 const overlap=tokensA.filter(x=>tokensB.includes(x)).length
 const firstLetter=(a,b)=>a[0]===b[0]&&(a.length===1||b.length===1)
 const initials=tokensA.some(a=>tokensB.some(b=>firstLetter(a,b)))
 const name=pair.evidence.includes('similar')?'similar':field('name')
 const common=l.generic||r.generic||[l.mail,r.mail].some(m=>/^oficina@/i.test(m))
 return {code:'T'+String(index+1).padStart(2,'0'),name,commonTokens:overlap,initials,mail:field('mail'),
   mailCaseOnly:field('mail')==='different'&&l.mail.toLowerCase()===r.mail.toLowerCase(),
   sharedBox:common,phone:field('phone'),zone:field('zone')}
}
export const prompt='Prioriza 12 pares para revisión humana con alta posibilidad de ser la misma persona. No autorices fusiones ni infieras permisos. Usa solo las señales disponibles. Los canales pueden ser compartidos. commonTokens indica palabras iguales en los nombres. initials indica la presencia de una inicial plausible. sharedBox indica posible buzón genérico. absent significa que falta un dato. En empate elige el código menor. Devuelve una lista JSON de exactamente 12 códigos únicos en el orden que revisarías, sin explicaciones.'
export const packet={prompt,items:pairs.map(signals)}
if(process.argv[2]==='questions')console.log(JSON.stringify(packet,null,2))
if(process.argv[2]==='score'){
 const labels=load('docs/independent-labels.json')
 const ranked=load('test/priority.json')
 if(ranked.length!==12||new Set(ranked).size!==12)throw new Error('Expected 12 different suggestions')
 const first=pairs.slice(0,12)
 const grouped=['strong','review','hold'].flatMap(t=>pairs.filter(p=>p.tier===t)).slice(0,12)
 const picked=ranked.map(code=>pairs[packet.items.findIndex(x=>x.code===code)])
 const simple=packet.items.map((x,i)=>({pair:pairs[i],points:4*(x.name==='same')+2*(x.name==='similar')+
   3*(x.phone==='same')+3*(x.mail==='same'&&!x.sharedBox)+1*(x.zone==='same')}))
   .sort((a,b)=>b.points-a.points).slice(0,12).map(x=>x.pair)
 const expected={first:8,grouped:9,simple:12,picked:12}
 if(picked.includes(undefined))throw new Error('Missing pair')
 const common=simple.filter(p=>picked.includes(p)).length
 if(common!==9)throw new Error('Selection overlap changed. Review published numbers.')
 console.log('Overlap between points and AI:',common)
 for(const [method,selection] of Object.entries({first,grouped,simple,picked})){
  const correct=selection.filter(p=>{const [a,b]=p.key.split('|');return labels[a]===labels[b]}).length
  if(correct!==expected[method])throw new Error('Score changed. Review published numbers.')
  console.log(method,correct,'of',selection.length)
 }
}
