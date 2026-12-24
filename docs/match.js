/** Deterministic contact matching. Suggestions never modify the source rows. */
const fields=['id','source','name','email','phone','zone','permission']
const sorted=a=>[...a].sort()
const fold=s=>s.trim().toLocaleLowerCase('es-MX').normalize('NFD')
   .replaceAll('n\u0303','ñ').replace(/[\u0300-\u036f]/gu,'').normalize('NFC')
   .replace(/[^\p{L}\p{N}]+/gu,' ').trim()

export function phoneKey(raw){
 const s=raw.trim().replace(/[\s.()-]/gu,'')
 if(/^\+52[0-9]{10}$/.test(s))return s.slice(3)
 if(/^[0-9]{10}$/.test(s))return s
 return ''
}

// Deliberately supports a narrow ASCII subset. Keep local-part case, dots and tags.
export function mailKey(raw){
 const m=raw.trim().match(/^([A-Za-z0-9_+'-]+(?:\.[A-Za-z0-9_+'-]+)*)@([A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+)$/)
 if(!m||m[1].length>64||m[2].split('.').some(part=>part.length>63||part.startsWith('-')||part.endsWith('-')))return ''
 return m[1]+'@'+m[2].toLowerCase()
}

export function nameKey(raw){
 return sorted(fold(raw).split(' ').filter(Boolean)).join(' ')
}

export function normalize(r){
 if(!r||Object.keys(r).length!==fields.length||
    !fields.every(k=>Object.hasOwn(r,k)&&typeof r[k]==='string'&&r[k].length<=160)||
    !/^[A-Z][0-9]{3,8}$/.test(r.id)||!['shop','form','event'].includes(r.source)||
    !['yes','no','unknown'].includes(r.permission)||!['A','B','C','D',''].includes(r.zone))
    throw new TypeError('Invalid row. Expected id, source, name, email, phone, zone and permission.')
 const name=nameKey(r.name),mail=mailKey(r.email),phone=phoneKey(r.phone)
 const generic=/^(info|admin|contacto|ventas|recepcion|pedidos|equipo|ayuda|compras|soporte|office|familia|contact|support)([+._-].*)?@/i.test(mail)
 const warnings=[]
 if(!name)warnings.push('name')
 if(r.email.trim()&&!mail)warnings.push('email')
 if(r.phone.trim()&&!phone)warnings.push('phone')
 return {id:r.id,name,mail,phone,zone:r.zone,permission:r.permission,generic,warnings}
}

function edits(a,b){
 const x=Array.from(a),y=Array.from(b)
 let prev=Array.from({length:y.length+1},(_,j)=>j)
 for(let i=0;i<x.length;i++){
  const cur=[i+1]
  for(let j=0;j<y.length;j++)cur.push(Math.min(cur[j]+1,prev[j+1]+1,prev[j]+Number(x[i]!==y[j])))
  prev=cur
 }
 return prev[y.length]
}

const same=(a,b)=>Boolean(a&&a===b)
const different=(a,b)=>Boolean(a&&b&&a!==b)
export const pairId=(a,b)=>sorted([a,b]).join('|')
function groupKeys(a){
 const keys=[]
 if(a.mail)keys.push('m:'+a.mail)
 if(a.phone)keys.push('p:'+a.phone)
 if(a.name)keys.push('n:'+a.name)
 if(a.zone&&a.name){
  for(const token of new Set(a.name.split(' '))){
   if(token.length>=4)keys.push('z:'+a.zone+':'+token)
  }
 }
 return keys
}

const digits=s=>(s.match(/[0-9]+/g)??[]).join('|')
function compare(a,b,shared,protectCodes){
 const evidence=[],risks=[]
 const p=same(a.phone,b.phone), m=same(a.mail,b.mail)
 const n=same(a.name,b.name), z=same(a.zone,b.zone)
 const close=Boolean(!n&&a.name&&b.name&&(!protectCodes||digits(a.name)===digits(b.name))&&Math.min(a.name.length,b.name.length)>=7&&
   edits(a.name,b.name)<=Math.min(2,Math.floor(Math.max(a.name.length,b.name.length)*.15)))
 if(!p&&!m&&!n&&!(z&&close))return null
 if(n)evidence.push('name')
 if(close)evidence.push('similar')
 if(m)evidence.push('mail')
 if(p)evidence.push('phone')
 if(z)evidence.push('zone')
 if(m&&(a.generic||b.generic))risks.push('generic')
 if((p&&shared.has('p:'+a.phone))||(m&&shared.has('m:'+a.mail)))risks.push('shared')
 if(!a.name||!b.name)risks.push('missing')
 else if(!n&&!close)risks.push('names')
 if(different(a.mail,b.mail))risks.push('mails')
 if(different(a.phone,b.phone))risks.push('phones')
 if(different(a.zone,b.zone))risks.push('zones')
 if(a.warnings.length||b.warnings.length)risks.push('format')
 if(a.permission!==b.permission)risks.push('permission')
 const tier=risks.length?'hold':n&&(m||p&&z)&&a.name.split(' ').length>=2?'strong':'review'
 return {key:pairId(a.id,b.id),tier,evidence,risks}
}

// One exact mail or phone block. Missing names do not create a second identity.
export function reusedChannel(normalizedNames){
 return normalizedNames.length>3||new Set(normalizedNames.filter(Boolean)).size>1
}

export function candidates(raw,{exhaustive=false,protectCodes=true}={}){
 if(!Array.isArray(raw)||raw.length>20000)throw new RangeError('Expected up to 20000 contacts')
 const by=new Map(), blocks=new Map()
 for(const item of raw){
  const a=normalize(item)
  if(by.has(a.id))throw new TypeError('Repeated source ID')
  by.set(a.id,a)
  for(const col of groupKeys(a)){
   if(!blocks.has(col))blocks.set(col,[])
   blocks.get(col).push(a.id)
  }
 }
 if(exhaustive&&by.size>500)throw new RangeError('At most 500 records in exhaustive tests')
 const shared=new Set(),large=[],potential=new Set()
 for(const [key,members] of blocks){
  if(members.length>1&&(key.startsWith('m:')||key.startsWith('p:'))){
   if(reusedChannel(members.map(id=>by.get(id).name)))shared.add(key)
  }
  if(members.length>80){
   large.push({field:key[0],ids:sorted(members)})
   continue
  }
  if(!exhaustive)for(let i=0;i<members.length;i++)for(let j=i+1;j<members.length;j++){
   potential.add(pairId(members[i],members[j]))
   if(potential.size>250000)throw new RangeError('Too many pairs for local review')
  }
 }
 if(exhaustive){
  const ids=sorted(by.keys())
  for(let i=0;i<ids.length;i++)for(let j=i+1;j<ids.length;j++)potential.add(pairId(ids[i],ids[j]))
 }
 const pairs=[]
 for(const key of sorted(potential)){
  const [a,b]=key.split('|').map(k=>by.get(k))
  const scored=compare(a,b,shared,protectCodes)
  if(scored)pairs.push(scored)
 }
 const flagged=sorted(by.keys()).filter(k=>by.get(k).warnings.length)
 return {contacts:by.size,all:by.size*(by.size-1)/2,compared:potential.size,pairs,flagged,large}
}

export function score(rows,truth,batch=candidates(rows)){
 const ids=new Set(rows.map(r=>r.id))
 if(!truth||Object.keys(truth).length!==ids.size||
    [...ids].some(k=>!Object.hasOwn(truth,k)||typeof truth[k]!=='string'||!truth[k].trim()))
    throw new TypeError('Missing labels')
 const groups=new Map()
 for(const id of ids)groups.set(truth[id],(groups.get(truth[id])??0)+1)
 const actual=[...groups.values()].reduce((n,x)=>n+x*(x-1)/2,0)
 const stats=filter=>{
  const proposed=batch.pairs.filter(filter)
  const correct=proposed.filter(({key})=>{const [a,b]=key.split('|');return truth[a]===truth[b]}).length
  return {proposed:proposed.length,correct,falseMatches:proposed.length-correct,missed:actual-correct,
    precision:proposed.length?correct/proposed.length:null,recall:actual?correct/actual:null}
 }
 return {actual,anyContact:stats(x=>x.evidence.some(k=>k==='phone'||k==='mail')),
  strong:stats(x=>x.tier==='strong'),allCandidates:stats(()=>true)}
}
