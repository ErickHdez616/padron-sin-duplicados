import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import {mailKey,phoneKey,nameKey,candidates,score,normalize,pairId} from '../docs/match.js'
import {review,record,undo} from '../docs/ledger.js'

const read=file=>JSON.parse(readFileSync(new URL(file,import.meta.url),'utf8'))
const rows=read('../docs/sample.json')
const other=read('../docs/independent.json')
const truth=read('../docs/sample-labels.json')
const second=read('../docs/independent-labels.json')
const batch=candidates(rows)
const sample=rows[0]
const pair=(a,b)=>candidates([{...sample,...a,id:'A001'},{...sample,...b,id:'A002'}]).pairs[0]
const empty={name:'',phone:'',email:'',zone:''}
const checked=log=>review(rows,batch,log)
const first=record([],'P001|P002','same')
const secondEdge=record(first,'P002|P003','same')
const final=record(secondEdge,'P001|P003','same')

test('national and international style',()=>assert.equal(phoneKey('(+52) 00-0000.0001'),'0000000001'))
test('no leading digits guessed',()=>{
 for(const value of ['520000000001','+5210000000001','+10000000001','123','0000000001 ext 4',''])assert.equal(phoneKey(value),'')
})
test('preserve mailbox case',()=>{
 assert.equal(mailKey(' A+b@HOST.invalid '),'A+b@host.invalid')
 assert.notEqual(mailKey('A@b.invalid'),mailKey('a@b.invalid'))
})
test('do not infer provider aliasing',()=>{
 assert.notEqual(mailKey('a.b@c.invalid'),mailKey('ab@c.invalid'))
 assert.notEqual(mailKey('a+b@c.invalid'),mailKey('a@c.invalid'))
})
test('invalid or unsupported address shape',()=>{
 for(const value of ['n @x.invalid','sample','x@y','a..b@c.invalid','@x.invalid',
   'x@-a.invalid','a@@b.invalid','á@x.invalid','x@b..invalid',''])assert.equal(mailKey(value),'')
})
test('name normalization uses full tokens',()=>{
 assert.equal(nameKey(' Morá, LÍA'),nameKey('Lia Mora'))
 assert.equal(nameKey('Lia Mo\u0301ra'),nameKey('Lía Mora'))
})
test('preserve ñ in canonical and decomposed text',()=>{
 assert.notEqual(nameKey('Peña'),nameKey('Pena'))
 assert.equal(nameKey('Pen\u0303a'),nameKey('PEÑA'))
})
test('initials do not become full names',()=>assert.notEqual(nameKey('L. Mora'),nameKey('Lia Mora')))
test('blank values cannot match each other',()=>assert.equal(pair(empty,empty),undefined))
test('empty name still sends a shared phone to review',()=>assert.ok(pair({name:''},{}).risks.includes('missing')))
test('one invalid field needs human review',()=>{
 const p=pair({phone:'000'},{})
 assert.equal(p.tier,'hold')
 assert.ok(p.risks.includes('format'))
})
test('two generic addresses cannot prove identity',()=>{
 const shared={email:'ventas@b.invalid'}
 assert.ok(pair(shared,shared).risks.includes('generic'))
})
test('same family phone, two different people',()=>{
 const p=pair({name:'Luz Trigo'},{name:'Luna Mirto'})
 assert.ok(p.risks.includes('shared'))
 assert.ok(p.risks.includes('names'))
})
test('a different zone is a risk',()=>assert.ok(pair({zone:'B'},{}).risks.includes('zones')))
test('permission discrepancy goes to hold',()=>assert.ok(pair({permission:'no'},{}).risks.includes('permission')))
test('strong is a suggestion, not an identity guarantee',()=>{
 const p=batch.pairs.find(x=>x.key==='P043|P044')
 assert.equal(p.tier,'strong')
 assert.notEqual(truth.P043,truth.P044)
})
test('similar spelling in one zone without identifiers',()=>{
 const a={...empty,zone:'D',name:'Alba Tovar'},b={...a,name:'Alva Tovar'}
 assert.deepEqual(pair(a,b).evidence,['similar','zone'])
})
test('same name alone is insufficient',()=>{
 const n={...empty,name:'Lia Mora'}
 assert.equal(pair(n,n).tier,'review')
})
test('a single word name is insufficient',()=>assert.equal(pair({name:'Lia'},{name:'Lia'}).tier,'review'))
test('exact name with both personal channels',()=>assert.equal(pair({},{}).tier,'strong'))
test('record shape contract',()=>{
 for(const p of [{id:''},{name:25},{zone:'ZZ'},{email:null},{extra:'x'},{source:'x'},
                 {permission:'maybe'},{name:'q'.repeat(161)}])assert.throws(()=>normalize({...sample,...p}))
})
test('duplicate source ID raises',()=>assert.throws(()=>candidates([sample,sample])))
test('batch limits',()=>{
 assert.throws(()=>candidates(new Array(20001)))
 assert.throws(()=>candidates(Array.from({length:501},(_,i)=>({...sample,id:'A'+(1000+i)})),{exhaustive:true}))
})
test('result does not depend on input order',()=>assert.deepEqual(candidates([...rows].reverse()),batch))
test('every unordered pair appears once',()=>assert.equal(new Set(batch.pairs.map(p=>p.key)).size,batch.pairs.length))
test('comparison with exhaustive search on both examples',()=>{
 for(const set of [rows,other])assert.deepEqual(candidates(set).pairs,candidates(set,{exhaustive:true}).pairs)
})
test('candidate blocking can miss a near spelling across multiple changed tokens',()=>{
 const a={...sample,id:'X001',email:'',phone:'',name:'Elena Corrales'}
 const b={...a,id:'X002',name:'Elina Corroles'}
 assert.equal(candidates([a,b]).pairs.length,0)
 assert.equal(candidates([a,b],{exhaustive:true}).pairs.length,1)
})
test('oversized keys are visible and not silently joined',()=>{
 const big=Array.from({length:81},(_,i)=>({...sample,id:'Z'+(100+i),email:'',name:'Alias'+i,zone:''}))
 assert.equal(candidates(big).large[0].ids.length,81)
 assert.equal(candidates(big).pairs.length,0)
})
test('initial sample metrics and errors',()=>{
 const m=score(rows,truth)
 assert.equal(m.actual,15)
 assert.deepEqual([m.strong.proposed,m.strong.falseMatches,m.allCandidates.correct],[8,1,14])
})
test('held-out pairs, false positives and missing pair',()=>{
 const m=score(other,second)
 assert.equal(m.actual,29)
 assert.deepEqual([m.strong.correct,m.allCandidates.falseMatches,m.allCandidates.missed],[3,14,1])
 assert.deepEqual([m.anyContact.correct,m.anyContact.missed],[26,3])
})
test('empty denominator is undefined',()=>{
 assert.equal(score([],{}).strong.precision,null)
 assert.equal(score([],{}).allCandidates.recall,null)
})
test('truth must cover every source ID',()=>assert.throws(()=>score(rows,{})))
test('no initial combination',()=>{
 const fresh=checked([])
 assert.equal(fresh.groups.length,0)
 assert.ok(fresh.crosswalk.every(x=>x.sourceId===x.reviewGroup))
})
test('a pair requires human action',()=>assert.equal(checked(first).groups.length,1))
test('two approved edges cannot imply the third',()=>{
 const x=checked(secondEdge)
 assert.equal(x.groups.length,0)
 assert.deepEqual(x.pending[0].missing,['P001|P003'])
})
test('explicit opposition inside a component',()=>{
 const x=checked(record(secondEdge,'P001|P003','different'))
 assert.deepEqual(x.pending[0].opposed,['P001|P003'])
})
test('all three approvals yield a crosswalk containing three original IDs',()=>{
 const x=checked(final)
 assert.deepEqual(x.groups[0].ids,['P001','P002','P003'])
 assert.equal(x.crosswalk.length,rows.length)
 assert.equal(x.crosswalk[2].reviewGroup,'P001')
})
test('reversible decisions preserve the previous log',()=>{
 const reverted=undo(final)
 assert.equal(reverted.length,4)
 assert.equal(final.length,3)
 assert.deepEqual(checked(reverted).crosswalk,checked(secondEdge).crosswalk)
 assert.deepEqual(checked(undo(reverted)).crosswalk,checked(final).crosswalk)
})
test('empty log can be left as is',()=>assert.deepEqual(undo([]),[]))
test('a prior different decision can be restored',()=>{
 const before=record([],'P001|P002','different')
 const after=undo(record(before,'P001|P002','same'))
 assert.deepEqual(checked(after).decisions,checked(before).decisions)
})
test('no contact information or consent attributes in the crosswalk',()=>{
 const out=checked(record([],'P004|P005','same'))
 for(const row of out.crosswalk)assert.deepEqual(Object.keys(row),['sourceId','reviewGroup'])
})
test('reject stale or malformed decisions',()=>{
 for(const p of [{step:0},{action:'merge'},{key:'P001|P009'},{extra:true}])assert.throws(()=>checked([{...first[0],...p}]))
})
test('record order and inputs are not mutated',()=>{
 const snapshot=JSON.stringify(rows)
 checked(final)
 assert.equal(JSON.stringify(rows),snapshot)
 assert.equal(pairId('Z001','A123'),'A123|Z001')
})

test('differing numeric identifiers do not become spelling errors',()=>{
 const a={...empty,zone:'D',name:'Alias101 Grupo80'},b={...a,name:'Alias102 Grupo80'}
 assert.equal(pair(a,b),undefined)
})
test('an independent exact contact can retain numeric conflicts for review',()=>{
 const a={name:'Alias101 Grupo80'},b={name:'Alias102 Grupo80'}
 const row=pair(a,b)
 assert.equal(row.tier,'hold')
 assert.ok(row.risks.includes('names'))
})

test('an alias and a reused channel are separate warnings',()=>{
 const label={...empty,name:'Registro Uno',email:'ventas@canal.invalid'}
 const alias=pair(label,label)
 assert.deepEqual(alias.risks,['generic'])
 const direct={...label,email:'dato@canal.invalid'}
 const shared=pair(direct,{...direct,name:'Registro Dos'})
 assert.equal(shared.risks.includes('generic'),false)
 assert.equal(shared.risks.includes('shared'),true)
})

test('a third name can flag a pair and a fourth record always flags a channel',()=>{
 const group=names=>candidates(names.map((name,i)=>({...sample,id:'Y00'+i,name,phone:'',
  email:'dato@canal.invalid'}))).pairs.find(p=>p.key==='Y000|Y001')
 const two=['Ficha Única','unica ficha']
 assert.equal(group([...two,'']).risks.includes('shared'),false)
 assert.equal(group([...two,'Otra ficha']).risks.includes('shared'),true)
 assert.equal(group([...two,...two]).risks.includes('shared'),true)
})

test('a phone can trigger the channel warning without any repeated mail',()=>{
 const a={...empty,name:'Origen Uno',phone:'0000000012',email:'a@canal.invalid'}
 const b={...a,name:'Origen Dos',email:'b@canal.invalid'}
 const result=pair(a,b)
 assert.deepEqual(result.evidence,['phone'])
 assert.ok(result.risks.includes('shared'))
})

const triage=command=>execFileSync(process.execPath,['triage.js',command],{
 cwd:new URL('../',import.meta.url),encoding:'utf8'
})

test('the saved exercise keeps the alias flag without adding batch or permission data',()=>{
 const {items}=JSON.parse(triage('questions'))
 assert.equal(items.length,42)
 assert.deepEqual(items.filter(x=>x.sharedBox).map(x=>x.code),['T04','T05','T13','T41'])
 for(const row of items)assert.deepEqual(Object.keys(row),[
  'code','name','commonTokens','initials','mail','mailCaseOnly','sharedBox','phone','zone'
 ])
 assert.equal(items.find(x=>x.code==='T13').mail,'different')
 assert.deepEqual(triage('score').trim().split(/\r?\n/),[
  'Overlap between points and AI: 9','first 8 of 12','grouped 9 of 12','simple 12 of 12','picked 12 of 12'
 ])
})

test('removing the extra mail bonus changes the queue but leaves alert checks in place',()=>{
 const result=JSON.parse(triage('contrast'))
 assert.deepEqual(result.additionalReusedMail,['T01','T08','T11','T31','T39'])
 assert.deepEqual(result.aliasOnly,{selected:12,correct:12,overlapWithAI:9,held:10,permissionConflicts:9})
 assert.deepEqual(result.aliasAndReuse,{...result.aliasOnly,overlapWithAI:8})
 assert.deepEqual(result.removed,['T01'])
 assert.deepEqual(result.added,['T37'])
})
