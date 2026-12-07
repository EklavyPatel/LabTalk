import test from 'node:test'
import assert from 'node:assert/strict'
import { createGeminiHandler, cleanScan } from '../guideServer.mjs'
import { explain } from '../app/glossary.ts'

async function call(handler, url, body, mime='application/json', origin='http://localhost') {
  const req = { url, method:'POST', headers:{ origin, host:'localhost', 'content-type':mime }, async *[Symbol.asyncIterator]() { yield body } }
  const res = { statusCode:200, setHeader(){}, end(content){ this.body=JSON.parse(content) } }
  await handler(req,res,()=>assert.fail('Missing middleware'))
  return res
}
function response(value) {
  return Response.json({candidates:[{finishReason:'STOP',content:{parts:[{text:JSON.stringify(value)}]}}]})
}

test('CBC glossary handles names and unsupported terms in both languages',()=>{
  assert.match(explain('Hemoglobin (Hb)','en'),/oxygen/)
  assert.match(explain('MCV','Hinglish'),/laal/)
  assert.match(explain('MCHC','en'),/unavailable/)
})

test('missing key and cross-origin requests cannot send data upstream',async()=>{
  let calls=0
  const fake=()=>{calls++; throw new Error('Unexpected upstream call')}
  assert.equal((await call(createGeminiHandler({},fake),'/api/guide','{}')).statusCode,503)
  assert.equal((await call(createGeminiHandler({GEMINI_API_KEY:'mock'},fake),'/api/guide','{}','application/json','https://elsewhere.example')).statusCode,403)
  assert.equal(calls,0)
})

test('Gemini chat forwards only the message and allowed context and returns a known action',async()=>{
  const handler=createGeminiHandler({GEMINI_API_KEY:'mock'},async (url,options)=>{
    assert.match(url,/gemini-3\.1-flash-lite:generateContent$/)
    assert.equal(options.headers['x-goog-api-key'],'mock')
    const body=JSON.parse(options.body)
    assert.deepEqual(JSON.parse(body.contents[0].parts[0].text),{message:'What does Hb measure?',previous:'explain',selectedTest:'Hemoglobin'})
    return response({ action:'explain', test:'Hemoglobin', arbitraryAnswer:'untrusted' })
  })
  const res=await call(handler,'/api/guide',JSON.stringify({message:'What does Hb measure?',previous:'explain',test:'Hemoglobin',history:'must not forward'}))
  assert.equal(res.statusCode,200)
  assert.deepEqual(res.body,{action:'explain',test:'Hemoglobin'})
})

test('Gemini receives original PDF or image bytes and preserves blank ranges and printed flags',async()=>{
  for(const mime of ['application/pdf','image/png','image/heic','image/webp']){
    const bytes=Buffer.from('synthetic test bytes')
    const handler=createGeminiHandler({GEMINI_API_KEY:'mock'},async (_,options)=>{
      const body=JSON.parse(options.body)
      assert.deepEqual(body.contents[0].parts[0].inlineData,{mimeType:mime,data:bytes.toString('base64')})
      return response({date:'2026-04-10',rows:[{name:'Hemoglobin',value:'11.80',flag:'LOW',page:2}]})
    })
    const res=await call(handler,'/api/scan',bytes,mime)
    assert.equal(res.statusCode,200)
    assert.deepEqual(res.body.rows[0],{name:'Hemoglobin',value:'11.80',unit:'',range:'',rangeUnit:'',flag:'LOW',source:'',page:2})
  }
  assert.deepEqual(cleanScan({date:'10/04/2026',rows:[null,{name:''}]}),{date:'',rows:[]})
})

test('audio is sent for transcription and trimmed before returning',async()=>{
  const handler=createGeminiHandler({GEMINI_API_KEY:'mock'},async (_,options)=>{
    const body=JSON.parse(options.body)
    assert.equal(body.contents[0].parts[0].inlineData.mimeType,'audio/webm')
    return response({transcript:'  Explain platelets.  '})
  })
  assert.deepEqual((await call(handler,'/api/transcribe','demo','audio/webm')).body,{transcript:'Explain platelets.'})
})

test('temporary DNS failure retries once and reports a DNS-specific error',async()=>{
  let calls=0
  const handler=createGeminiHandler({GEMINI_API_KEY:'mock'},async ()=>{
    calls++
    throw new TypeError('fetch failed',{cause:{code:'EAI_AGAIN'}})
  })
  const result=await call(handler,'/api/guide',JSON.stringify({message:'Hello'}))
  assert.equal(calls,2)
  assert.equal(result.statusCode,503)
  assert.match(result.body.error,/resolve.*hostname/)
})

test('an upstream timeout is distinguished from invalid credentials',async()=>{
  const input=JSON.stringify({message:'Hello'})
  const timeout=createGeminiHandler({GEMINI_API_KEY:'mock'},async ()=>{throw new DOMException('timed out','TimeoutError')})
  const denied=createGeminiHandler({GEMINI_API_KEY:'mock'},async ()=>Response.json({error:{details:[{reason:'API_KEY_INVALID'}]}},{status:400}))
  assert.equal((await call(timeout,'/api/guide',input)).statusCode,504)
  assert.match((await call(denied,'/api/guide',input)).body.error,/rejected.*credentials/)
})

test('visit draft passes symptom fields to Gemini without adding report history',async()=>{
  const handler=createGeminiHandler({GEMINI_API_KEY:'mock'},async (_,options)=>{
    const body=JSON.parse(options.body)
    const sent=JSON.parse(body.contents[0].parts[0].text)
    assert.equal(sent.mode,'symptoms')
    assert.equal(sent.symptoms.description,'I have felt tired for two days.')
    assert.equal(sent.results,undefined)
    assert.equal(sent.notes,undefined)
    return response({urgent:false,symptoms:[],results:[],notes:[],question:'symptoms'})
  })
  const res=await call(handler,'/api/visit-draft',JSON.stringify({mode:'symptoms',symptoms:{description:'I have felt tired for two days.'},notes:[{text:'private history'}]}))
  assert.equal(res.statusCode,200)
  assert.equal(res.body.question,'symptoms')
})

test('symptom interview sends previous answers and limits Gemini to new follow-up topics',async()=>{
  const handler=createGeminiHandler({GEMINI_API_KEY:'mock'},async (_,options)=>{
    const payload=JSON.parse(options.body)
    const sent=JSON.parse(payload.contents[0].parts[0].text)
    assert.equal(sent.mode,'interview')
    assert.equal(sent.symptoms.description,'I feel unwell.')
    assert.equal(sent.symptoms.details,'I have a dry cough.')
    assert.deepEqual(sent.available,['onset','pattern','tried'])
    assert.equal(sent.notes,undefined)
    return response({urgent:false,next:'impact'})
  })
  const result=await call(handler,'/api/visit-draft',JSON.stringify({
    mode:'interview',symptoms:{description:'I feel unwell.',details:'I have a dry cough.'},
    asked:['description','details','impact'],notes:['unrelated']
  }))
  assert.deepEqual(result.body,{urgent:false,next:'done'})
})
