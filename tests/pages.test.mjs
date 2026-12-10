import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {DatabaseSync} from 'node:sqlite'
import {onRequest} from '../functions/api/[[route]].js'
import {n8nAuthFailure} from '../server/n8n-auth.mjs'
import {documentHtml,pagesPdf} from '../server/pages-pdf.mjs'

test('Pages routes persist a visit in SQLite and replay a concurrent duplicate',async t=>{
  const db = new DatabaseSync(':memory:')
  db.exec(readFileSync(new URL('../migrations/0001_visit_state.sql',import.meta.url),'utf8'))
  const env = {
    REPORT_SAATHI_N8N_TOKEN:'  test-service-token\n',
    VISITS_DB:{prepare(sql){
      const statement=db.prepare(sql)
      return {
        first: async()=>statement.get(),
        bind(...params){return {run:async()=>({meta:statement.run(...params)})}}
      }
    }}
  }
  const send = (route,body,token=env.REPORT_SAATHI_N8N_TOKEN.trim()) => onRequest({env,request:new Request('https://labtalk.example/api/integrations/telegram/'+route,{
    method:'POST',headers:{'Content-Type':'application/json',aUtHoRiZaTiOn:'bEaReR   '+token},body:JSON.stringify(body)
  })})
  const identity={chatId:'1',userId:'2',chatType:'private'}
  const start={...identity,updateId:'1',kind:'message',text:'Kal doctor ke paas jaana hai',callbackData:''}
  const group=await send('event',{...start,chatType:'group'})
  assert.equal(group.status,200)
  assert.deepEqual(await group.json(),{action:'ignore'})
  const responses=await Promise.all([send('event',start),send('event',start)])
  assert.ok(responses.every(res=>res.status===200))
  const [reply,replay]=await Promise.all(responses.map(res=>res.json()))
  assert.equal(reply.action,'reply')
  assert.deepEqual(replay,reply)
  let update=1
  const text=async value=>(await send('event',{...identity,updateId:String(++update),kind:'message',text:value,callbackData:''})).json()
  const press=async (prompt,label)=>{
    const callbackData=prompt.buttons.flat().find(b=>b.text===label).data
    return (await send('event',{...identity,updateId:String(++update),kind:'callback',text:'',callbackData})).json()
  }
  assert.match((await press(reply,'Fictional demo')).text,/What brings you to the doctor/)
  await text('Review my two reports')
  await text('No allergy history to add')
  const draft=await text('Questions about follow-up')
  const edits=await press(draft,'Edit answers')
  await press(edits,'Edit question')
  const preview=await text('Does my previous follow-up plan still apply?')
  assert.match(preview.text,/Does my previous follow-up plan still apply/)
  const result=await press(preview,'Send my PDF')
  assert.deepEqual(result,{action:'pdf',pdfId:result.pdfId})
  assert.ok(result.pdfId)
  for (const field of ['chatId','userId','pdfId']) {
    const forbidden=await send('pdf',{...identity,pdfId:result.pdfId,[field]:'different'})
    assert.equal(forbidden.status,404)
    assert.deepEqual(await forbidden.json(),{error:'Unavailable'})
  }
  const render = t.mock.fn(async(action,options)=>{
    assert.equal(action,'pdf')
    assert.match(options.html,/Does my previous follow-up plan still apply/)
    return new Response('%PDF-1.7\n',{headers:{'Content-Type':'application/pdf'}})
  })
  env.BROWSER={quickAction:render}
  const pdf=await send('pdf',{...identity,pdfId:result.pdfId})
  assert.equal(pdf.status,200)
  assert.equal(pdf.headers.get('Content-Type'),'application/pdf')
  assert.equal(await pdf.text(),'%PDF-1.7\n')
  assert.equal(render.mock.callCount(),1)
  assert.equal((await text('/visit')).action,'reply')
  db.close()
})

test('cloud PDF markup escapes patient text and preserves printed characters',()=>{
  const html=documentHtml([{heading:'<Visit>',lines:['<script> रोग 10³/µL & "'] }])
  assert.ok(html.includes('&lt;Visit&gt;'))
  assert.ok(html.includes('&lt;script&gt; रोग 10³/µL &amp; &quot;'))
})

test('both Pages endpoints reject invalid credentials without exposing authentication details',async t=>{
  const log=t.mock.method(console,'log',()=>{})
  const cases=[
    {header:'Bearer example',token:undefined},
    {header:'Bearer example',token:'  \n'},
    {header:null,token:'example'},
    {header:'Basic example',token:'example'},
    {header:'Bearer   different',token:' example '}
  ]
  for(const route of ['event','pdf']){
    for(const {header,token} of cases){
      const request=new Request('https://labtalk.example/api/integrations/telegram/'+route,{
        method:'POST',headers:header===null?{}:{authorization:header}
      })
      const denied=await onRequest({request,env:{REPORT_SAATHI_N8N_TOKEN:token}})
      assert.equal(denied.status,401)
      assert.deepEqual(await denied.json(),{error:'Unauthorized'})
    }
  }
  assert.equal(log.mock.callCount(),0)
  assert.equal(n8nAuthFailure('bEaReR   example \n','\n example '),null)
})

test('Pages limits Gemini across routes and allows a new minute',async t=>{
  const db = new DatabaseSync(':memory:')
  t.after(()=>db.close())
  db.exec(readFileSync(new URL('../migrations/0002_gemini_rate_limits.sql',import.meta.url),'utf8'))
  const env = {
    GEMINI_API_KEY:'fictional',
    VISITS_DB:{
      prepare(sql){return {bind(...params){return ()=>({meta:db.prepare(sql).run(...params)})}}},
      batch(statements){return statements.map(run=>run())}
    }
  }
  t.mock.method(Date,'now',()=>120000)
  const upstream=t.mock.method(globalThis,'fetch',async()=>Response.json({
    candidates:[{content:{parts:[{text:'{"action":"hello","test":""}'}]}}]
  }))
  function send(route='guide',address='192.0.2.1'){
    return onRequest({env,request:new Request('https://labtalk.example/api/'+route,{
      method:'POST',headers:{Origin:'https://labtalk.example','CF-Connecting-IP':address,'Content-Type':'application/json'},
      body:'{"message":"Hello"}'
    })})
  }
  for(let count=0;count<20;count++) assert.equal((await send()).status,200)
  for(const route of ['guide','scan','transcribe','visit-draft']){
    const denied=await send(route)
    assert.equal(denied.status,429)
    assert.equal(denied.headers.get('Retry-After'),'60')
  }
  assert.equal(upstream.mock.callCount(),20)
  assert.equal((await send('guide','192.0.2.2')).status,200)
  Date.now.mock.mockImplementation(()=>180000)
  assert.equal((await send()).status,200)
  assert.equal(db.prepare('SELECT COUNT(*) AS total FROM gemini_rate_limits').get().total,1)
  delete env.VISITS_DB
  assert.equal((await send()).status,503)
  assert.equal(upstream.mock.callCount(),22)
})

test('PDF export rejects an upstream error page and an unsuccessful PDF response',async()=>{
  for(const [status,type] of [[200,'text/html'],[503,'application/pdf']]){
    const env={BROWSER:{quickAction:async()=>new Response('Unavailable',{status,headers:{'Content-Type':type}})}}
    await assert.rejects(pagesPdf([],env),/PDF rendering unavailable/)
  }
})

test('PDF REST fallback requires credentials and returns printable bytes',async()=>{
  await assert.rejects(pagesPdf([],{}),/PDF rendering unavailable/)
  const env={CF_ACCOUNT_ID:'example',CF_BROWSER_RENDERING_TOKEN:'fictional'}
  const bytes=await pagesPdf([{heading:'Visit',lines:['Example']}],env,async(url,options)=>{
    assert.equal(new URL(url).pathname,'/client/v4/accounts/example/browser-rendering/pdf')
    assert.equal(options.headers.Authorization,'Bearer fictional')
    assert.match(JSON.parse(options.body).html,/<h2>Visit<\/h2>/)
    return new Response('%PDF-1.7',{headers:{'Content-Type':'application/pdf'}})
  })
  assert.equal(new TextDecoder().decode(bytes),'%PDF-1.7')
})
