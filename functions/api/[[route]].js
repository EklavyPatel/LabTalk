import {n8nAuthFailure} from '../../server/n8n-auth.mjs'
import {createGeminiHandler} from '../../server/gemini.mjs'
import {withVisitState} from '../../server/d1-visits.mjs'
import {pagesPdf} from '../../server/pages-pdf.mjs'

const integration = '/api/integrations/telegram/'
const guideRoutes = new Set(['/api/guide','/api/scan','/api/transcribe','/api/visit-draft'])
const headers = {'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}
const json = (value,status=200) => Response.json(value,{status,headers})

async function guide(request,url,env) {
  const output = new Headers(headers)
  let response
  const res = {
    setHeader: (key,value) => output.set(key,value),
    end: body => { response = new Response(body,{status:res.statusCode,headers:output}) }
  }
  const input = {
    url:url.pathname,method:request.method,
    headers:{...Object.fromEntries(request.headers),host:url.host},
    async *[Symbol.asyncIterator]() { if (request.body) yield* request.body }
  }
  async function checkLimit() {
    const now = Math.floor(Date.now() / 1000)
    const windowStart = now - now % 60
    const address = request.headers.get('CF-Connecting-IP') || 'unknown'
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(windowStart + '/' + address))
    const clientKey = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2,'0')).join('')
    const db = env.VISITS_DB
    const [,counter] = await db.batch([
      db.prepare('DELETE FROM gemini_rate_limits WHERE window_start < ?').bind(windowStart),
      db.prepare(`INSERT INTO gemini_rate_limits (window_start,client_key,requests) VALUES (?,?,1)
        ON CONFLICT(window_start,client_key) DO UPDATE SET requests = requests + 1 WHERE requests < 20`)
        .bind(windowStart,clientKey)
    ])
    return counter.meta.changes === 1 ? 0 : windowStart + 60 - now
  }
  await createGeminiHandler(env,fetch,checkLimit)(input,res,()=>{})
  return response
}

export async function onRequest({request,env,next}) {
  const url = new URL(request.url)
  const path = url.pathname
  if (guideRoutes.has(path)) return guide(request,url,env)
  const pair = path === '/api/telegram/pair'
  if (!pair && path!==integration+'event' && path!==integration+'pdf') return next()
  if (request.method !== 'POST') return json({error:'POST required'},405)
  const token = env.REPORT_SAATHI_N8N_TOKEN
  if (!pair) {
    const authorization = request.headers.get('authorization')
    const reason = n8nAuthFailure(authorization,token)
    if (reason) return json({error:'Unauthorized'},401)
  }
  if (!env.VISITS_DB || (pair && !token?.trim())) return json({error:'Visit service unavailable'},503)
  if (pair && request.headers.get('Origin') !== url.origin) return json({error:'Cross-site request'},403)
  if (request.headers.get('Content-Type')?.split(';')[0] !== 'application/json') return json({error:'JSON required'},415)
  let body
  try {
    const decoder = new TextDecoder()
    let size = 0, text = ''
    for await (const chunk of request.body ?? []) {
      size += chunk.byteLength
      if (size > (pair?128*1024:16000)) return json({error:'Selection too large'},413)
      text += decoder.decode(chunk,{stream:true})
    }
    body = JSON.parse(text+decoder.decode())
    if (!body || typeof body !== 'object') throw new Error()
  } catch { return json({error:'Invalid request'},400) }
  try {
    if (pair) {
      const address = request.headers.get('CF-Connecting-IP') ?? 'unknown'
      const status = await withVisitState(env.VISITS_DB,visits=>visits.pair(body.code,body.records,address))
      return json({ok:status===200},status)
    }
    if (path === integration+'event') return json(await withVisitState(env.VISITS_DB,visits=>visits.event(body)))
    const sections = await withVisitState(env.VISITS_DB,visits=>visits.pdf(body))
    if (!sections) return json({error:'Unavailable'},404)
    const pdf = await pagesPdf(sections,env)
    return new Response(pdf,{headers:{...headers,'Content-Type':'application/pdf'}})
  } catch { return json({error:'Visit service temporarily unavailable'},503) }
}
