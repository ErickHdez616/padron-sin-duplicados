import assert from 'node:assert/strict'
import {candidates} from './docs/match.js'
import {record,review,undo} from './docs/ledger.js'

// Four identical contacts, six questions and three possible answers per question.
const rows=['A001','B002','C003','D004'].map(id=>({
 id,source:'shop',name:'Luz Prado',email:'luz@caso.invalid',phone:'',permission:'unknown',zone:'A'
}))
const batch=candidates(rows)
assert.equal(batch.pairs.length,6)
const keys=batch.pairs.map(p=>p.key)
const ids=rows.map(x=>x.id)
const index=id=>ids.indexOf(id)
let stopped=0, accepted=0, corrections=0
for(let n=0;n<3**keys.length;n++){
 let code=n,log=[]
 const votes=[]
 const joined=ids.map((_,i)=>ids.map((_,j)=>i===j))
 for(const key of keys){
  const [a,b]=key.split('|').map(index)
  const action=['reset','same','different'][code%3]
  code=Math.floor(code/3)
  votes.push({a,b,action})
  if(action==='same')joined[a][b]=joined[b][a]=true
  log=record(log,key,action)
 }

 // Independent matrix closure to find components, then check direct votes.
 for(let k=0;k<4;k++)for(let i=0;i<4;i++)for(let j=0;j<4;j++){
  if(joined[i][k]&&joined[k][j])joined[i][j]=true
 }
 const groups=[...new Set(joined.map(r=>r.indexOf(true)))]
 const ok=[],wait=[]
 for(const root of groups){
  const members=ids.filter((_,i)=>joined[root][i])
  if(members.length<2)continue
  const blocked=votes.some(({a,b,action})=>joined[root][a]&&joined[root][b]&&action!=='same')
  if(blocked)wait.push(members)
  else ok.push(members)
 }
 const actual=review(rows,batch,log)
 assert.deepEqual(actual.groups.map(g=>g.ids),ok)
 assert.deepEqual(actual.pending.map(g=>g.ids),wait)
 for(const {sourceId,reviewGroup} of actual.crosswalk){
  assert.equal(reviewGroup,ok.find(g=>g.includes(sourceId))?.[0]??sourceId)
 }
 if(wait.length)stopped++
 if(ok.length)accepted++
 const reverted=review(rows,batch,undo(log))
 const previous=review(rows,batch,log.slice(0,-1))
 assert.deepEqual(reverted.decisions,previous.decisions)
 assert.deepEqual(reverted.crosswalk,previous.crosswalk)
 assert.deepEqual(review(rows,batch,undo(undo(log))).decisions,actual.decisions)
 corrections+=2
}
console.log(JSON.stringify({patterns:3**keys.length,withApprovedGroup:accepted,withHeldGroup:stopped,corrections}))
