import {test} from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,writeFileSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {promisify} from 'node:util'
import {execFile} from 'node:child_process'
import {visitService} from '../server/telegram.mjs'
import {renderPdf} from '../server/pdf.mjs'
import {sampleCase,emptyCase} from '../app/model.ts'
import {sharedRecords} from '../app/doctorSelection.ts'

async function renderFictionalPdf(sections) {
  try { return await renderPdf(sections) }
  catch (error) { throw error.cause ?? error }
}

async function inspect(bytes, command) {
  const dir=mkdtempSync(join(tmpdir(),'saathi-fiction-'))
  try {
    const path=join(dir,'summary.pdf')
    writeFileSync(path,bytes)
    return (await promisify(execFile)(command,command==='pdftotext'?[path,'-']:[path],{encoding:'utf8',timeout:5000})).stdout
  } finally {rmSync(dir,{recursive:true,force:true})}
}
function session(){
  let now=0,id=0,last
  const service=visitService({now:()=>now})
  const base={chatId:'51',userId:'12',chatType:'private'}
  const send=(k,p={})=>{
    const result=service.event({...base,updateId:String(++id),kind:'message',text:k,...p})
    if(result.action==='reply'){
      assert.ok(result.text.length>0 && [...result.text].length<=4096)
      assert.ok(result.buttons.length<=2)
      for(const row of result.buttons){
        assert.ok(row.length>=1 && row.length<=2)
        for(const button of row)assert.ok(button.text && Buffer.byteLength(button.data)<=64)
      }
    }
    return result
  }
  const say=t=>last=send(t)
  const button=(name)=>{const b=last.buttons.flat().find(b=>b.text===name);assert.ok(b,name);return b.data}
  const click=name=>last=send('',{kind:'callback',callbackData:button(name)})
  return {service,base,send,say,click,button,advance:t=>now+=t}
}
test('fictional Doctor View, corrected answers, opaque single send and bound retry',async()=>{
  const s=session()
  s.say('Kal doctor ke paas jaana hai, meri summary bana do.')
  const stale=s.button('Fictional demo')
  s.click('Fictional demo')
  assert.equal(s.send('',{kind:'callback',callbackData:stale}).action,'ignore')
  s.say('first reason');s.say('Mujhe ek medicine se allergy hai, naam yaad nahi')
  let draft=s.say('Does the earlier plan still apply?')
  assert.match(draft.text,/Medicine name unknown/);assert.match(draft.text,/Clinician’s written note/)
  s.click('Edit answers');s.click('Edit reason');draft=s.say('Second opinion <&> डॉक्टर')
  assert.doesNotMatch(draft.text,/first reason/)
  const send=s.button('Send my PDF')
  const request={kind:'callback',callbackData:send,updateId:'confirm'}
  assert.equal(s.send('',{...request,userId:'other',updateId:'intruder'}).action,'ignore')
  const result=s.send('',request)
  assert.deepEqual(result,{action:'pdf',pdfId:result.pdfId})
  assert.ok(result.pdfId)
  assert.deepEqual(s.send('',request),result)
  assert.equal(s.send('',{...request,updateId:'another'}).action,'ignore')
  const access={...s.base,pdfId:result.pdfId}
  assert.equal(s.service.pdf({...access,chatId:'other'}),null)
  assert.equal(s.service.pdf({...access,userId:'other'}),null)
  const doc=s.service.pdf(access)
  const bytes=await renderFictionalPdf(doc)
  const txt=(await inspect(bytes,'pdftotext')).replace(/\s+/g,' ')
  for(const row of sharedRecords(sampleCase()).results)assert.ok(txt.includes(row),row)
  for(const phrase of ['Fictional demo','Medicine name unknown','2026-08-15','Does the earlier plan still apply?','Second opinion <&> डॉक्टर'])assert.ok(txt.includes(phrase),phrase)
  s.advance(60000);assert.deepEqual(s.service.pdf(access),doc)
  s.advance(5*60000);assert.equal(s.service.pdf(access),null)
})
test('no records, skip, back, duplicates, canceled, expired, unsupported and urgent',()=>{
  const s=session()
  assert.equal(s.send('/visit',{chatType:'group'}).action,'ignore')
  assert.equal(s.send('',{kind:'file'}).action,'ignore')
  s.say('hello');s.click('Start visit');s.click('Continue without records')
  const m={updateId:'fixed'}
  const original=s.send('Review visit',m)
  assert.match(original.text,/allergy/)
  assert.deepEqual(s.send('Review visit',m),original)
  s.say('Back');s.say('Review plan');s.click('Skip')
  const p=s.click('Skip')
  assert.match(p.text,/Allergies and reactions\nNot provided/);assert.doesNotMatch(p.text,/no known allergies/)
  const old=s.button('Send my PDF')
  s.say('/cancel')
  assert.equal(s.send('',{kind:'callback',callbackData:old}).action,'ignore')
  s.say('/visit');const expired=s.button('Fictional demo');s.advance(31*60000)
  assert.equal(s.send('',{kind:'callback',callbackData:expired}).action,'ignore')
  assert.match(s.say('I cannot breathe').text,/urgent local medical help/)
})
test('pairing only shares reviewed selection, single use, paginated preview and multi-page PDF',async()=>{
  const s=session()
  s.say('/visit');let msg=s.click('Use my web records')
  msg=s.click('Continue')
  const code=msg.text.match(/code ([A-F0-9]{10})/)[1]
  const c=sampleCase()
  c.selected=c.selected.slice(0,1);c.items[0].include=false
  const records=sharedRecords(c)
  records.history=Array.from({length:90},(_,i)=>'Patient recollection · Example '+i+' · Date unknown')
  assert.equal(s.service.pair(code,records,'local'),200)
  assert.equal(s.service.pair(code,records,'local'),410)
  s.click('Continue');s.click('Skip');s.click('Skip')
  const first=s.click('Skip');assert.ok(!first.buttons.flat().some(b=>b.text==='Send my PDF'))
  let p=first
  while(p.buttons.flat().some(b=>b.text==='Next page'))p=s.click('Next page')
  assert.match(p.text,/Hemoglobin/);assert.doesNotMatch(p.text,/White blood cells|Follow up after/)
  const res=s.click('Send my PDF')
  const bytes=await renderFictionalPdf(s.service.pdf({...s.base,pdfId:res.pdfId}))
  assert.match(await inspect(bytes,'pdfinfo'),/Pages:\s+[2-9]/)
})
test('pairing expiry, cancellation, guess limits and selected allergy state',()=>{
  const s=session(),data=sharedRecords({...emptyCase(),noAllergies:true})
  const start=()=>{s.say('/start');return s.click('Use my web records').text.match(/code ([A-F0-9]{10})/)[1]}
  let code=start();s.advance(11*60000);assert.equal(s.service.pair(code,data,'a'),410)
  code=start();s.say('/cancel');assert.equal(s.service.pair(code,data,'b'),410)
  code=start()
  for(let i=0;i<10;i++)assert.equal(s.service.pair('0000000000',data,'c'),410)
  assert.equal(s.service.pair(code,data,'c'),429)
  assert.equal(s.service.pair(code,data,'new'),200)
  s.click('Continue');s.click('Skip');s.click('Skip')
  assert.match(s.click('Skip').text,/explicitly reports no known allergies/)
})
