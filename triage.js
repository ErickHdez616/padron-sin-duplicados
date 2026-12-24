/** Compress evidence for a triage exercise. Never transmit these flags. */
import {readFileSync} from 'node:fs'
import {candidates,normalize,reusedChannel,score} from './docs/match.js'
const load=path=>JSON.parse(readFileSync(new URL(path,import.meta.url),'utf8'))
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
 // The frozen packet flags an alias in either record, including the extra local term oficina.
 const genericAlias=l.generic||r.generic||[l.mail,r.mail].some(m=>/^oficina@/i.test(m))
 return {code:'T'+String(index+1).padStart(2,'0'),name,commonTokens:overlap,initials,mail:field('mail'),
   mailCaseOnly:field('mail')==='different'&&l.mail.toLowerCase()===r.mail.toLowerCase(),
   sharedBox:genericAlias,phone:field('phone'),zone:field('zone')}
}
export const prompt='Prioriza 12 pares para revisión humana con alta posibilidad de ser la misma persona. No autorices fusiones ni infieras permisos. Usa solo las señales disponibles. Los canales pueden ser compartidos. commonTokens indica palabras iguales en los nombres. initials indica la presencia de una inicial plausible. sharedBox indica posible buzón genérico. absent significa que falta un dato. En empate elige el código menor. Devuelve una lista JSON de exactamente 12 códigos únicos en el orden que revisarías, sin explicaciones.'
export const packet={prompt,items:pairs.map(signals)}

// Never add this batch-level information to the original blind exercise.
function reusedMailCodes(){
 const byMail=new Map()
 for(const {name,mail} of records.values()){
  if(!mail)continue
  if(!byMail.has(mail))byMail.set(mail,[])
  byMail.get(mail).push(name)
 }
 return packet.items.filter((item,i)=>{
  if(item.mail!=='same'||item.sharedBox)return false
  const [id]=pairs[i].key.split('|')
  return reusedChannel(byMail.get(records.get(id).mail))
 }).map(item=>item.code)
}

function byPoints(noMailBonus=new Set()){
 return packet.items.map((x,i)=>{
  const eligible=x.mail==='same'&&!x.sharedBox&&!noMailBonus.has(x.code)
  const points=4*(x.name==='same')+2*(x.name==='similar')+3*(x.phone==='same')+
    3*eligible+1*(x.zone==='same')
  return {i,points}
 }).sort((a,b)=>b.points-a.points||a.i-b.i).slice(0,12).map(x=>pairs[x.i])
}

const command=process.argv[2]
if(command==='questions')console.log(JSON.stringify(packet,null,2))
if(command==='score'||command==='contrast'){
 const ranked=load('test/priority.json')
 if(ranked.length!==12||new Set(ranked).size!==12)throw new Error('Expected 12 different suggestions')
 const picked=ranked.map(code=>pairs[packet.items.findIndex(x=>x.code===code)])
 if(picked.includes(undefined))throw new Error('Missing pair')
 const simple=byPoints()
 const labels=load('docs/independent-labels.json')
 const correct=selection=>score(rows,labels,{pairs:selection}).allCandidates.correct
 const overlap=selection=>selection.filter(p=>picked.includes(p)).length
 if(command==='score'){
  const first=pairs.slice(0,12)
  const grouped=['strong','review','hold'].flatMap(t=>pairs.filter(p=>p.tier===t)).slice(0,12)
  const expected={first:8,grouped:9,simple:12,picked:12}
  const common=overlap(simple)
  if(common!==9)throw new Error('Selection overlap changed. Review published numbers.')
  console.log('Overlap between points and AI:',common)
  for(const [method,selection] of Object.entries({first,grouped,simple,picked})){
   const count=correct(selection)
   if(count!==expected[method])throw new Error('Score changed. Review published numbers.')
   console.log(method,count,'of',selection.length)
  }
 }else{
  const additional=reusedMailCodes()
  const strict=byPoints(new Set(additional))
  const report=selection=>({
   selected:selection.length,correct:correct(selection),overlapWithAI:overlap(selection),
   held:selection.filter(p=>p.tier==='hold').length,
   permissionConflicts:selection.filter(p=>p.risks.includes('permission')).length
  })
  const difference=(a,b)=>a.filter(p=>!b.includes(p)).map(p=>packet.items[pairs.indexOf(p)].code)
  console.log(JSON.stringify({
   aliasFlags:packet.items.filter(x=>x.sharedBox).map(x=>x.code),
   additionalReusedMail:additional,aliasOnly:report(simple),aliasAndReuse:report(strict),
   removed:difference(simple,strict),added:difference(strict,simple)
  },null,2))
 }
}
