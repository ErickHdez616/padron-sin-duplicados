import assert from 'node:assert/strict'
import {candidates,score} from './docs/match.js'

// Reproducible engineering checks with synthetic tokens, not a customer estimate.
const repeat=(n,factory)=>Array.from({length:n},(_,i)=>factory(i))
function make(n){
 const labels={},rows=[]
 for(const i of repeat(n,x=>x)){
  const root='T'+String(i).padStart(4,'0')
  const person={name:'Alias'+i+' Grupo'+(i%80),email:'alias'+i+'@ejemplo.invalid',
   phone:String(40000+i).padStart(10,'0'),zone:'ABCD'[i%4],source:'shop',permission:'unknown'}
  rows.push({...person,id:root})
  labels[root]=root
  if(i%4!==0)continue
  const second='U'+root.slice(1)
  rows.push({...person,id:second,source:'form',name:person.name.toUpperCase(),
    phone:'+52 '+person.phone,permission:i%8===0?'no':'unknown'})
  labels[second]=root
 }
 return {labels,rows}
}

const {labels,rows}=make(2400)
const firstTry=candidates(rows,{protectCodes:false})
const before=score(rows,labels,firstTry)
console.log('Original queue',firstTry.pairs.length,'False matches',before.allCandidates.falseMatches)
const batch=candidates(rows)
const stats=score(rows,labels,batch)
assert.equal(batch.contacts,3000)
assert.equal(batch.all,4498500)
assert.equal(stats.actual,600)
assert.equal(stats.allCandidates.missed,0)
assert.equal(batch.large.length,0)
assert.equal(stats.allCandidates.falseMatches,0)
assert.equal(before.allCandidates.falseMatches,36792)
console.log(JSON.stringify({rows:rows.length,possible:batch.all,examined:batch.compared,
  queued:batch.pairs.length,matched:stats.allCandidates.correct,errors:stats.allCandidates.falseMatches}))
const sameDesk=rows.map(x=>({...x,phone:'0000000001'}))
const shared=candidates(sameDesk)
assert.deepEqual(shared.large.map(e=>[e.field,e.ids.length]),[['p',3000]])
assert.equal(shared.pairs.filter(p=>p.tier==='strong').length,0)
console.log('A phone shared by 3000 records has been isolated for separate review.')
