import {pairId} from './match.js'

/**
 * Decisions form a temporary crosswalk, never a destructive merge.
 * A connected component is held unless every internal edge was approved explicitly.
 */
export function review(rows,batch,log=[]){
 const ids=rows.map(r=>r.id).sort()
 const pairs=new Set(batch.pairs.map(r=>r.key))
 const decisions=new Map()
 const adj=new Map(ids.map(id=>[id,new Set()]))
 for(const [index,entry] of log.entries()){
  if(!entry||entry.step!==index+1||!pairs.has(entry.key)||
     !['same','different','reset'].includes(entry.action)||Object.keys(entry).length!==3)
     throw new TypeError('Unexpected decision')
  if(entry.action==='reset')decisions.delete(entry.key)
  else decisions.set(entry.key,entry.action)
 }
 for(const [key,action] of decisions)if(action==='same'){
  const [a,b]=key.split('|')
  adj.get(a).add(b)
  adj.get(b).add(a)
 }
 const done=new Set(),assign=new Map(),pending=[],groups=[]
 for(const start of ids){
  if(done.has(start))continue
  const queue=[start],component=[]
  done.add(start)
  for(const id of queue){
    component.push(id)
    for(const other of adj.get(id))if(!done.has(other)){
     done.add(other)
     queue.push(other)
    }
  }
  if(component.length<2)continue
  component.sort()
  const missing=[],opposed=[]
  if(component.length>80){
    pending.push({ids:component,missing:[],opposed:[],oversized:true})
    continue
  }
  for(let i=0;i<component.length;i++)for(let j=i+1;j<component.length;j++){
    const edge=pairId(component[i],component[j])
    const action=decisions.get(edge)
    if(action==='different')opposed.push(edge)
    else if(action!=='same')missing.push(edge)
  }
  if(missing.length||opposed.length)pending.push({ids:component,missing,opposed})
  else{
   const label=component[0]
   groups.push({key:label,ids:component})
   for(const id of component)assign.set(id,label)
  }
 }
 const crosswalk=ids.map(id=>({sourceId:id,reviewGroup:assign.get(id)??id}))
 return {decisions:Object.fromEntries(decisions),groups,pending,crosswalk,
  remaining:pairs.size-decisions.size,steps:log.length}
}

export function record(log,key,action){
 return [...log,{step:log.length+1,key,action}]
}

export function undo(log){
 if(log.length===0)return log
 const key=log.at(-1).key
 let previous='reset'
 for(let i=log.length-2;i>=0;i--)if(log[i].key===key){previous=log[i].action;break}
 return record(log,key,previous)
}
