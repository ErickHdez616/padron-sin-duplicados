import {candidates,score} from './match.js'
import {review,record,undo} from './ledger.js'

const $=id=>document.getElementById(id)
const el=(type,txt='',cls='')=>{
 const element=document.createElement(type)
 if(txt!=='')element.textContent=txt
 if(cls)element.className=cls
 return element
}
const mark=(id,txt)=>{$(id).textContent=txt}
const fmt=n=>n.toLocaleString('es-MX')
const share=n=>n==null?'—':(100*n).toFixed(1)+' %'
const names={strong:'Más señales',review:'Pocos datos',hold:'Con alertas'}
const actions={same:'Misma persona',different:'Personas distintas',reset:'Pendiente'}
const sources={shop:'Tienda',form:'Formulario',event:'Evento'}
const signals={name:'nombre normalizado',similar:'escritura parecida',mail:'correo',phone:'teléfono',zone:'zona'}
const warnings={names:'nombres distintos',missing:'falta un nombre',generic:'alias de buzón genérico',
 shared:'canal reutilizado en el lote',format:'formato sin reconocer',permission:'permisos distintos',
 mails:'correos distintos',phones:'teléfonos distintos',zones:'zonas distintas'}
const answer={yes:'Sí',no:'No',unknown:'Sin dato'}
const pretty=key=>key.split('|').join(' · ')
const url=new URL(location.href)
const initial=url.searchParams.get('set')==='independent'?'independent':'sample'
const sets={}
let active
const current=()=>sets[active]

function person(r,p){
 const card=el('article','','person')
 const head=el('h3','','headCard')
 head.append(el('b',r.id),el('span',sources[r.source]))
 const value=(label,content,state='')=>{
   const group=el('div','','field '+state)
   const caption=el('span',label,'fieldName')
   if(state)caption.append(el('span',state==='match'?' coincide':' difiere','sr'))
   group.append(caption,el('b',content))
   return group
 }
 const mark=(field,risk)=>p.evidence.includes(field)?'match':p.risks.includes(risk)?'different':''
 const name=mark('name','names')||(p.evidence.includes('similar')?'different':'')
 const permission=p.risks.includes('permission')?'different':r.permission==='unknown'?'':'match'
 card.append(head,
   value('Nombre',r.name||'Sin nombre',name),
   value('Correo',r.email||'Sin correo',mark('mail','mails')),
   value('Teléfono',r.phone||'Sin teléfono',mark('phone','phones')),
   value('Zona',r.zone||'Sin dato',mark('zone','zones')),
   value('Permiso de contacto',answer[r.permission],permission))
 return card
}

function showAnswer(open){
 $('show').setAttribute('aria-expanded',String(open))
 mark('show',open?'Ocultar la clave':'Consultar la clave de referencia')
 $('answer').hidden=!open
 if(!open)return
 const {labels,selected}=current()
 const [a,b]=selected.split('|')
 const same=labels[a]===labels[b]
 const note=selected==='P043|P044'?' Los campos visibles coinciden. Hace falta otra fuente para distinguir a estas dos personas.':' La clave de referencia no cambia tu decisión.'
 mark('answer',(same?'La clave indica una sola persona.':'La clave indica dos personas distintas.')+note)
}

let displayed=null
function rosette(side){
 const group=$('rings'+side)
 const turns=side==='a'?44:38
 const petals=side==='a'?6:8
 const ns='http://www.w3.org/2000/svg'
 const dots=t=>[Math.sin(t),Math.cos(t)]
 for(let k=0;k<turns;k++){
  const f=k/turns
  const p=document.createElementNS(ns,'path')
  const points=[]
  for(let j=0;j<192;j++){
    const t=j/192*Math.PI*2
    const delta=Math.sin(t*petals+f*4.7)
    const radius=55+40*f+(5+10*f)*delta
    const [x,y]=dots(t)
    points.push((x*radius).toFixed(2)+' '+(y*radius).toFixed(2))
  }
  p.setAttribute('d','M'+points.join('L')+'Z')
  group.append(p)
 }
}
function flip(back){
 $('identity').classList.toggle('back',back)
 $('compareContacts').setAttribute('aria-pressed',String(back))
 mark('compareCopy',!displayed?'Mostrar todos':back?'Volver a los nombres':'Comparar fichas')
 $('openDesk').hidden=!back
 for(const card of $('faces').children){
  card.querySelector('.pass-front').setAttribute('aria-hidden',String(back))
  card.querySelector('.pass-back').setAttribute('aria-hidden',String(!back))
 }
}
function drawFaces(pair){
 if(displayed===pair?.key&&pair)return
 displayed=pair?.key||null
 $('faces').hidden=!pair
 mark('title',pair?'¿Es la misma persona?':'Sin pares en la lista')
 if(pair){
  const {records}=current()
  pair.key.split('|').forEach((id,index)=>{
   const r=records.get(id)
   const side=index?'b':'a'
   const person=r.name||'Sin nombre'
   const initials=r.name.trim().split(/\s+/).slice(0,2).map(s=>s.charAt(0)).join('').toLocaleUpperCase('es-MX')||'?'
   mark('initials'+side,initials)
   mark('contact'+side,person)
   mark('line'+side,person)
   mark('origin'+side,sources[r.source])
   mark('record'+side,r.id)
   const fields=[['Correo',r.email||'Sin dato','mails'],['Teléfono',r.phone||'Sin dato','phones'],
    ['Zona',r.zone||'Sin dato','zones'],['Permiso',answer[r.permission],'permission']]
   const dl=$('labels'+side)
   dl.replaceChildren()
   for(const [label,value,risk] of fields){
    const term=el('dt',label)
    const item=el('dd',value)
    if(pair.risks.includes(risk)){
      item.classList.add('differs')
      term.append(el('span',' · difiere'))
    }
    dl.append(term,item)
   }
  })
 }
 flip(false)
}
function compareDesk(){
 $('deskTitle').focus({preventScroll:true})
 $('deskTitle').scrollIntoView({block:'start'})
}

function pairView(p){
 drawFaces(p)
 $('details').replaceChildren()
 $('action').hidden=!p
 showAnswer(false)
 $('tag').hidden=!p
 $('key').hidden=!p
 if(!p){
  $('details').append(el('p','No hay pares con este filtro. Selecciona «Todos» para volver a la lista.'))
  return
 }
 const {records,decisions}=current()
 const left=decisions[p.key]
 $('tag').dataset.kind=p.tier
 mark('tag',names[p.tier])
 $('details').append(...p.key.split('|').map(id=>person(records.get(id),p)))
 $('signals').replaceChildren(el('p','Señales de coincidencia · '+p.evidence.map(k=>signals[k]).join(', ')))
 if(p.risks.length)$('signals').append(el('p','Diferencias y alertas · '+p.risks.map(k=>warnings[k]).join(', '),'caution'))
 else $('signals').append(el('p','Incluso las coincidencias exactas pueden pertenecer a personas distintas.'))
 $('signals').append(el('p','Decisión actual · '+(actions[left]||'Pendiente')))
 $('reset').disabled=!left
 for(const b of ['same','different'])$(b).setAttribute('aria-pressed',String(b===left))
}

const stabilize=()=>{
 const list=$('pairs')
 const b=list.querySelector('[aria-pressed=true]')
 if(!b||$('review').hidden)return
 const box=list.getBoundingClientRect(),rect=b.getBoundingClientRect()
 if(rect.top<box.top||rect.bottom>box.bottom)list.scrollTop+=rect.top-box.top-6
 if(rect.left<box.left||rect.right>box.right)list.scrollLeft+=rect.left-box.left-6
}

function fillQueue(focusPair){
 const d=current(),filter=$('filter').value
 const list=d.batch.pairs.filter(p=>filter==='all'||filter===p.tier||
     (filter==='done'&&d.decisions[p.key])||(filter==='left'&&!d.decisions[p.key]))
 const chosen=list.find(p=>p.key===d.selected)||list[0]
 d.selected=chosen?.key||null
 const container=$('pairs')
 const x=container.scrollLeft,y=container.scrollTop
 container.replaceChildren()
 mark('n',list.length+' de '+d.batch.pairs.length)
 let selectedButton
 for(const p of list){
  const b=el('button')
  b.type='button'
  const decided=d.decisions[p.key]
  b.append(el('strong',pretty(p.key)),el('span',decided?'✓ '+actions[decided]:names[p.tier]))
  b.setAttribute('aria-pressed',String(p===chosen))
  if(p===chosen)selectedButton=b
  b.onclick=()=>{
   d.selected=p.key
   mark('status','')
   fillQueue(true)
  }
  container.append(b)
 }
 container.scrollLeft=x
 container.scrollTop=y
 if(selectedButton){
  stabilize()
  if(focusPair)selectedButton.focus({preventScroll:true})
 }
 pairView(chosen)
}

function groupView(){
 const d=current()
 const out=$('groups')
 out.replaceChildren()
 for(const g of d.pending){
  const msg=g.oversized?'El grupo excede el máximo de revisión.':
   [g.missing.length?'Falta revisar '+g.missing.map(pretty).join(', '):'',
    g.opposed.length?'Hay decisiones contrarias en '+g.opposed.map(pretty).join(', '):''].filter(Boolean).join('. ')+'.'
  const absent=g.missing.some(k=>!d.batch.pairs.some(x=>x.key===k))
  out.append(el('p','Grupo detenido · '+g.ids.join(', ')+'. '+msg+
    (absent?' Un par quedó fuera de la lista. Investiga fuera de la herramienta o revisa la última decisión.':'')))
 }
 for(const g of d.groups)out.append(el('p','Registros asociados · '+g.ids.join(' + ')+'. Cada permiso se conserva en su registro de origen.'))
 const q=(n,s,p)=>n+' '+(n===1?s:p)
 mark('history',q(d.log.length,'movimiento','movimientos')+' · '+q(d.pending.length,'grupo detenido','grupos detenidos')+' · '+q(d.groups.length,'asociado','asociados'))
 $('undo').disabled=d.log.length===0
 mark('undo',d.reversed?'Rehacer último cambio':'Deshacer último cambio')
 $('export').disabled=d.log.length===0
}

function table(){
 const {batch,metrics:m,labels}=current()
 const whole=m.allCandidates
 const ratios=$('ratios')
 ratios.replaceChildren()
 for(const [title,num,den] of [['Precisión',whole.correct,whole.proposed],['Cobertura',whole.correct,m.actual]]){
   const part=el('section','','ratio')
   const label=el('h3',title)
   const count=el('strong',num+' de '+den)
   const rate=el('span',share(den?num/den:null))
   const heading=el('div','','flex')
   heading.append(count,rate)
   const gauge=el('div','','gauge')
   gauge.setAttribute('aria-hidden','true')
   for(let i=0;i<den;i++)gauge.append(el('i','',i<num?'hit':'miss'))
   part.append(label,heading,gauge)
   ratios.append(part)
 }
 mark('summary','De '+fmt(batch.all)+' pares posibles, el filtro inicial eligió '+batch.compared+
   ' para comparar. La clave contiene '+m.actual+' pares de la misma persona.')
 const root=$('resultsTable')
 root.replaceChildren()
 const headers=['Criterio','Propuestos','Aciertos','Falsos','Precisión','Cobertura']
 const row=(data,heading=false)=>{
  const div=el('div','','row')
  div.setAttribute('role','row')
  data.forEach((value,i)=>{
   const item=el('span')
   item.setAttribute('role',heading?'columnheader':i===0?'rowheader':'cell')
   if(!heading&&i>0)item.append(el('small',headers[i]))
   item.append(String(value))
   div.append(item)
  })
  root.append(div)
 }
 root.setAttribute('role','table')
 root.setAttribute('aria-label','Comparación de criterios de coincidencia')
 row(headers,true)
 for(const [k,label] of [['anyContact','Correo o teléfono'],['strong','Más señales'],['allCandidates','Lista completa']]){
  const x=m[k]
  row([label,x.proposed,x.correct,x.falseMatches,share(x.precision),share(x.recall)])
 }
 const keys=Object.keys(labels).sort(),lost=[]
 const suggested=new Set(batch.pairs.map(p=>p.key))
 for(const [i,a] of keys.entries())for(const b of keys.slice(i+1)){
  if(labels[a]===labels[b]&&!suggested.has(a+'|'+b))lost.push(a+' · '+b)
 }
 mark('lost',lost.length?'Fuera de la lista · '+lost.join(', ')+'. Una revisión limitada a las sugerencias perdería este vínculo.':'Todas las relaciones de la clave llegaron a revisión.')
 $('bars').replaceChildren()
 for(const [method,value] of [['Orden de registro',8],['Por nivel de alerta',9],['Regla de puntos',12],['Selección de IA',12]]){
  const bar=el('div','','bar'),track=el('i'),fill=el('em')
  fill.style.width=(100*value/12)+'%'
  track.append(fill)
  bar.append(el('span',method),track,el('b',value+' / 12'))
  $('bars').append(bar)
 }
}

function paint(message=''){
 const d=current()
 Object.assign(d,review(d.rows,d.batch,d.log))
 const result=location.hash==='#resultados'
 $('results').hidden=!result
 $('review').hidden=result
 $('exercise').hidden=active!=='sample'
 document.querySelectorAll('nav a').forEach(a=>{
  if((a.hash==='#resultados')===result)a.setAttribute('aria-current','page')
  else a.removeAttribute('aria-current')
 })
 $('identity').hidden=result
 $('titleResults').hidden=!result
 $('reviewTitle').hidden=result
 document.title='Padrón de contactos · '+(result?'Resultados':'Revisión')
 const stats=$('stats')
 stats.replaceChildren()
 for(const [label,value] of [['Registros',d.rows.length],['Pares sugeridos',d.batch.pairs.length],
   ...(result?[['Pares correctos',d.metrics.allCandidates.correct],['Falsos positivos',d.metrics.allCandidates.falseMatches]]:
    [['Faltan por revisar',d.remaining],['Grupos detenidos',d.pending.length]])]){
  const k=el('div')
  k.append(el('small',label),el('strong',fmt(value)))
  stats.append(k)
 }
 if(result)table()
 else{
  fillQueue(false)
  groupView()
  mark('status',message)
 }
}

function activate(key){
 active=key
 $('set').value=key
 $('filter').value='all'
 const link=new URL(location.href)
 if(key==='sample')link.searchParams.delete('set')
 else link.searchParams.set('set',key)
 history.replaceState(null,'',link)
 paint()
}

async function start(){
 const json=async path=>{
  const res=await fetch(path)
  if(!res.ok)throw Error('Missing sample')
  return res.json()
 }
 await Promise.all(['sample','independent'].map(async key=>{
  const [rows,labels]=await Promise.all([json(key+'.json'),json(key+'-labels.json')])
  const batch=candidates(rows)
  sets[key]={rows,labels,batch,records:new Map(rows.map(r=>[r.id,r])),metrics:score(rows,labels,batch),
    log:[],reversed:false,selected:key==='sample'?'P004|P005':'X001|X020'}
 }))
 rosette('a')
 rosette('b')
 $('compareContacts').onclick=()=>{
   if(!displayed){$('filter').value='all';paint();return}
   flip(!$('identity').classList.contains('back'))
 }
 $('openDesk').onclick=compareDesk
 document.querySelector('nav a[href="#revision"]').onclick=e=>{
   if(!$('review').hidden){
     e.preventDefault()
     compareDesk()
   }
 }
 $('set').onchange=()=>activate($('set').value)
 $('skip').onclick=()=>{if($('identity').hidden)$('work').focus();else compareDesk()}
 $('filter').onchange=()=>paint()
 for(const action of ['same','different','reset'])$(action).onclick=()=>{
  const d=current()
  if(!d.selected)return
  if((d.decisions[d.selected]||'reset')===action){
   mark('status','Esa decisión ya está registrada.')
   return
  }
  const key=d.selected
  d.log=record(d.log,key,action)
  d.reversed=false
  paint(pretty(key)+' · '+actions[action]+'. Las fuentes originales siguen intactas.')
 }
 $('undo').onclick=()=>{
  const d=current()
  if(!d.log.length)return
  d.selected=d.log.at(-1).key
  d.log=undo(d.log)
  d.reversed=!d.reversed
  $('filter').value='all'
  paint('Se registró la corrección para '+pretty(d.selected)+'.')
 }
 $('show').onclick=()=>showAnswer($('answer').hidden)
 $('export').onclick=()=>{
  const file=new Blob([JSON.stringify(current().log,null,2)+'\n'],{type:'application/json'})
  const anchor=el('a')
  anchor.href=URL.createObjectURL(file)
  anchor.download='revision-'+(active==='sample'?'mostrador':'segundo-lote')+'.json'
  anchor.click()
  setTimeout(()=>URL.revokeObjectURL(anchor.href),1500)
  mark('status','Archivo preparado. Incluye las decisiones por identificador, sin datos de contacto.')
 }
 for(const [button,key] of [['groupDemo','P001|P002'],['ambiguous','P043|P044']]){
  $(button).onclick=()=>{
   current().selected=key
   $('filter').value='all'
   paint()
   $('pairs').querySelector('[aria-pressed=true]')?.focus()
   document.querySelector('.desk')?.scrollIntoView({block:'start'})
  }
 }
 if(typeof ResizeObserver==='function')new ResizeObserver(stabilize).observe($('pairs'))
 window.addEventListener('hashchange',()=>{paint();window.scrollTo(0,0)})
 $('load').hidden=true
 $('app').hidden=false
 activate(initial)
}

start().catch(()=>{
 $('load').hidden=false
 $('app').hidden=true
 mark('load','No se pudo cargar el padrón. Vuelve a cargar la página y revisa la conexión.')
})
