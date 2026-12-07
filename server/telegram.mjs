import {sampleCase,emptyCase} from '../app/model.ts'
import {sharedRecords} from '../app/doctorSelection.ts'
import {isUrgent} from '../app/emergency.ts'

const minute=60000
const randomHex=size=>Array.from(crypto.getRandomValues(new Uint8Array(size)), n=>n.toString(16).padStart(2,'0')).join('')
const opaque=()=>randomHex(12)
const ignore={action:'ignore'}
const reply=(text,buttons=[])=>({action:'reply',text,buttons})
const prompts=[
  'What brings you to the doctor? / Doctor se kyun milna hai?',
  'Any allergy or past history to include? / Koi allergy ya purani baat batani hai?',
  'What would you like to ask the clinician? / Doctor se kya poochna hai?'
]
const edits=['Edit reason','Edit history or allergy','Edit question']
const absent='Not provided'
const validId=s=>typeof s==='string' && s.length>0 && s.length<=128
const initiation=/^\/(start|visit)(?:@\w+)?(?:\s|$)|doctor visit|prepare my summary|doctor ke paas jaana hai/i

function sections(v) {
  const [reason,detail,question]=v.answers
  const {history,allergies,questions,results,symptoms,noAllergies}=v.records
  const isAllergy=/allerg/i.test(detail)
  const patient=s=>s+' · Patient recollection · Date unknown'
  const unknownMedicine=/^mujhe ek (?:medicine|dawai) se allergy hai[, .]*naam yaad nahi[.! ]*$/i.test(detail)
  const added=detail?[patient(unknownMedicine?'Patient reports a medicine allergy. Medicine name unknown. Reaction not provided.':detail)]:[]
  const block=(heading,lines)=>({heading,lines:lines.length?lines:[absent]})
  return [
    block(v.demo?'Doctor View · Fictional demo':'Doctor View',['Patient-reviewed visit preparation']),
    block('Reason for today’s visit',[reason || (v.demo?sampleCase().reason:absent),...symptoms]),
    block('Allergies and reactions',[...allergies,...(isAllergy?added:noAllergies?['Patient explicitly reports no known allergies']:[])]),
    block('Past conditions and dated notes',[...history,...(!isAllergy?added:[])]),
    block('Selected report values',results),block('Questions for the clinician',[...questions,...(question?[patient(question)]:[])]),
    block('About this summary',['Discuss abnormal or concerning results with a qualified healthcare professional.'])
  ]
}
function pages(v) {
  const lines=sections(v).map(b=>b.heading+'\n'+b.lines.join('\n')).join('\n\n')
  const parts=['']
  for(const paragraph of lines.split('\n')){
    for(const char of paragraph+'\n'){
      if(parts.at(-1).length+char.length>2950)parts.push('')
      parts[parts.length-1]+=char
    }
  }
  return parts
}
function screen(v,message,rows) {
  v.buttons=new Map()
  const text = Array.from(message).slice(0,4096).join('')
  if(rows.length>2 || rows.some(row=>row.length<1||row.length>2))return reply(text)
  return reply(text,rows.map(row=>row.map(([text,action])=>{
    const data=opaque()
    v.buttons.set(data,action)
    return {text,data}
  })))
}
const cancel=['Cancel','cancel']
function choose(v) {
  v.stage='choose'
  delete v.code
  v.records=sharedRecords(emptyCase())
  v.answers??=['','','']
  v.demo=false
  v.edit=false
  return screen(v,'Which records would you like to use?',[
    [['Fictional demo','demo'],['Use my web records','pair']],
    [['Continue without records','empty'],cancel]])
}
function ask(v,index) {
  v.stage='ask'
  v.index=index
  const current=v.answers[index]
  return screen(v,(index===0?'Saathi · AI report guide\n':'')+prompts[index]+(v.demo?'\nFictional demo':'')+'\nAnswer in English or Hinglish.'+(current?'\nCurrent answer: '+current:''),
    [[['Skip','skip'],['Back','back']],[cancel]])
}
function preview(v,page=0) {
  v.stage='preview'
  const all=pages(v)
  v.page=page
  const nav=[]
  if(page>0)nav.push(['Previous page','prev'])
  if(page+1<all.length)nav.push(['Next page','next'])
  const edit=['Edit answers','edit-menu']
  const rows=page<all.length-1
    ? [nav,[edit,cancel]]
    : [[...nav,edit],[cancel,['Send my PDF','send']]]
  return screen(v,'Review '+(page+1)+'/'+all.length+' · Check your details before sending.\n\n'+all[page],rows)
}
function validRecords(r) {
  return r && typeof r.noAllergies==='boolean' && ['allergies','history','questions','results','symptoms'].every(k=>
    Array.isArray(r[k]) && r[k].length<=500 && r[k].every(s=>typeof s==='string' && s.length>0 && s.length<=10000)) &&
    !(r.noAllergies && r.allergies.length)
}

export function visitService({now=Date.now,state={}}={}) {
  const visits=new Map(state.visits?.map(([key,v])=>[key,{...v,buttons:new Map(v.buttons)}]))
  const seen=new Map(state.seen),pdfs=new Map(state.pdfs),attempts=new Map(state.attempts)
  function snapshot(){
    return {
      visits:[...visits].map(([key,v])=>[key,{...v,buttons:[...v.buttons]}]),
      seen:[...seen],pdfs:[...pdfs],attempts:[...attempts]
    }
  }
  function sweep(){
    for(const map of [visits,seen,pdfs,attempts])for(const [k,v] of map)if(v.until<=now())map.delete(k)
    for(const v of visits.values())if(v.codeUntil<=now())delete v.code
  }
  function pairMessage(v) {
    v.stage='pair'
    return screen(v,'Open LabTalk in the browser holding your records. In Doctor View, open “Share records with Telegram”. Enter code '+v.code+' (10 minutes), check the preview and confirm. Then tap Continue here.',[[['Continue','check'],['Back','choose']],[cancel]])
  }
  function pair(code,records,address) {
    sweep()
    for(const [key,limit] of [['global',200],['ip:'+address,10]]){
      const a=attempts.get(key)??{count:0,until:now()+10*minute}
      if(++a.count>limit)return 429
      attempts.set(key,a)
    }
    if(typeof code!=='string'|| !/^[A-F0-9]{10}$/i.test(code)||!validRecords(records))return 400
    const v=[...visits.values()].find(v=>v.stage==='pair'&&v.code===code.toUpperCase())
    if(!v)return 410
    delete v.code
    v.paired=true
    v.records=Object.fromEntries(Object.entries(records).filter(([k])=>Object.hasOwn(sharedRecords(emptyCase()),k)))
    return 200
  }
  function event(e){
    sweep()
    if(!e||e.chatType!=='private'||![e.chatId,e.userId,e.updateId].every(validId)||!['message','callback'].includes(e.kind))return ignore
    const message=e.kind==='message'
    const text=message&&typeof e.text==='string'?e.text.trim():''
    if(message&&!text || !message&&!validId(e.callbackData))return ignore
    const key=JSON.stringify([e.chatId,e.userId])
    const previous=seen.get(e.updateId)
    if(previous)return previous.key===key?previous.response:ignore
    const response=advance(e,key,message,text)
    seen.set(e.updateId,{until:now()+24*60*minute,key,response})
    return response
  }
  function advance(e,key,message,text){
    let v=visits.get(key)
    let action=message?'':v?.buttons.get(e.callbackData)
    if(message&&v?.stage==='ask'&&/^(skip|back)$/i.test(text))action=text.toLowerCase()
    if(!message&&!action)return ignore
    if(action==='cancel'||/^\/?cancel(?:@\w+)?$/i.test(text)){
      visits.delete(key)
      for(const [id,p] of pdfs)if(p.key===key)pdfs.delete(id)
      return reply('Draft discarded. A PDF already delivered stays in Telegram. /visit starts again.')
    }
    if(isUrgent(text)){
      visits.delete(key)
      return reply('Seek urgent local medical help now. Call your local emergency number or ask someone nearby to call. Abhi local emergency help lein.')
    }
    if(!v || action==='start' || /^\/(start|visit)(?:@\w+)?(?:\s|$)/i.test(text) || (v.stage!=='ask'&&initiation.test(text))){
      v={until:now()+30*minute,buttons:new Map(),stage:'start'}
      visits.set(key,v)
      if(action==='start'||initiation.test(text))return choose(v)
      return screen(v,'I’m Saathi, your AI report guide. Prepare a private visit summary?',[[['Start visit','start']]])
    }
    if(v.stage==='start')return screen(v,'Prepare a visit summary in English or Hinglish?',[[['Start visit','start']]])
    if(action==='choose')return choose(v)
    if(action==='demo'||action==='empty'){
      v.demo=action==='demo'
      v.records=sharedRecords(v.demo?sampleCase():emptyCase())
      return ask(v,0)
    }
    if(action==='pair'){
      v.code=randomHex(5).toUpperCase()
      v.codeUntil=now()+10*minute
      v.paired=false
      return pairMessage(v)
    }
    if(action==='check'){
      if(v.paired)return ask(v,0)
      if(v.code)return pairMessage(v)
      return choose(v)
    }
    if(action==='edit-menu')return screen(v,'Which answer would you like to edit?',[
      edits.slice(0,2).map((label,index)=>[label,'edit'+index]),
      [[edits[2],'edit2'],['Back to preview','review']]
    ])
    if(action==='review')return preview(v,v.page)
    if(action?.startsWith('edit')){v.edit=true;return ask(v,Number(action.slice(4)))}
    if(action==='next'||action==='prev')return preview(v,v.page+(action==='next'?1:-1))
    if(action==='send'){
      const pdfId=opaque()
      pdfs.set(pdfId,{key,sections:sections(v),until:now()+5*minute})
      visits.delete(key)
      return {action:'pdf',pdfId}
    }
    if(v.stage==='ask'){
      if(action==='back')return v.edit?preview(v):v.index?ask(v,v.index-1):choose(v)
      if(text.length>1800)return screen(v,'Please shorten this answer to 1,800 characters.',[[['Skip','skip'],['Back','back']],[cancel]])
      v.answers[v.index]=action==='skip'?'':text
      return v.edit||v.index===2?preview(v):ask(v,v.index+1)
    }
    if(v.stage==='preview')return preview(v,v.page)
    if(v.stage==='pair')return v.paired?ask(v,0):v.code?pairMessage(v):choose(v)
    return choose(v)
  }
  function pdf({pdfId,chatId,userId}){
    sweep()
    const p=pdfs.get(pdfId)
    return p?.key===JSON.stringify([chatId,userId])?p.sections:null
  }
  return {event,pair,pdf,sweep,snapshot}
}
