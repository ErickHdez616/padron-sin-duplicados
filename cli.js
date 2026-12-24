import {readFileSync} from 'node:fs'
import {candidates,score} from './docs/match.js'
import {review} from './docs/ledger.js'

const json=path=>JSON.parse(readFileSync(path,'utf8').replace(/^\uFEFF/,''))
const [command='example',file,logPath]=process.argv.slice(2)
if(command==='score'){
 for(const id of ['sample','independent']){
  const rows=json('docs/'+id+'.json')
  const truth=json('docs/'+id+'-labels.json')
  const {all,compared,pairs,large,contacts,flagged}=candidates(rows)
  console.log(id,JSON.stringify({contacts,all,compared,pairs:pairs.length,large:large.length,
    flagged:flagged.length,metrics:score(rows,truth),
    missedByBlocking:score(rows,truth,{pairs:candidates(rows,{exhaustive:true}).pairs}).allCandidates.correct
      -score(rows,truth).allCandidates.correct},null,2))
 }
}else if(command==='example'||command==='inspect'){
 if(command==='inspect'&&!file)throw new TypeError('Expected a synthetic JSON array')
 const sample=command==='example'?'docs/sample.json':file
 const rows=json(sample)
 const batch=candidates(rows)
 const log=logPath?json(logPath):[]
 const state=review(rows,batch,log)
 console.log(JSON.stringify({batch,state},null,2))
}else throw new Error('Use example | score | inspect path.json [decisions.json]')
