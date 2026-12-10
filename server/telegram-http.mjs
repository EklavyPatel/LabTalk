import {n8nAuthFailure,n8nToken} from './n8n-auth.mjs'
import {loadEnv} from 'vite'
import {visitService} from './telegram.mjs'
import {renderPdf} from './pdf.mjs'

const base='/api/integrations/telegram/'
export function telegramHandler(token,service=visitService()){
  return async(req,res,next)=>{
    const path=req.url?.split('?')[0]
    const pair=path==='/api/telegram/pair'
    if(!pair&&path!==base+'event'&&path!==base+'pdf')return next()
    function send(status,body){
      res.writeHead(status,{'Content-Type':Buffer.isBuffer(body)?'application/pdf':'application/json','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'})
      res.end(Buffer.isBuffer(body)?body:JSON.stringify(body))
    }
    if(req.method!=='POST')return send(405,{error:'POST required'})
    if(pair&&!token?.trim())return send(503,{error:'Visit service unavailable'})
    if(!pair){
      const authorization=req.headers.authorization
      const reason=n8nAuthFailure(authorization,token)
      if(reason)return send(401,{error:'Unauthorized'})
    }
    if(req.headers['content-type']?.split(';')[0]!=='application/json')return send(415,{error:'JSON required'})
    if(pair){
      const {origin,host} = req.headers
      const site = req.headers['sec-fetch-site']
      const sameHost = host && (origin === 'https://'+host || origin === 'http://'+host)
      if(!sameHost || (site && site !== 'same-origin'))return send(403,{error:'Cross-site request'})
    }
    let body
    try{
      const chunks=[]
      let size=0
      for await(const chunk of req){
        size+=chunk.length
        if(size>(pair?128*1024:16000))return send(413,{error:'Selection too large'})
        chunks.push(chunk)
      }
      body=JSON.parse(Buffer.concat(chunks).toString())
      if(!body || typeof body!=='object')throw new Error()
    }catch{return send(400,{error:'Invalid request'})}
    if(pair){
      const status=service.pair(body.code,body.records,req.socket.remoteAddress)
      return send(status,{ok:status===200})
    }
    if(path===base+'event')return send(200,service.event(body))
    const sections=service.pdf(body)
    if(!sections)return send(404,{error:'Unavailable'})
    try{return send(200,await renderPdf(sections))}
    catch{return send(503,{error:'PDF rendering unavailable'})}
  }
}
function setup(server){
  const token=n8nToken({...loadEnv(server.config.mode,server.config.root,['REPORT_SAATHI_N8N_', 'N8N_']),...process.env})
  const service=visitService()
  const timer=setInterval(service.sweep,30000).unref()
  server.httpServer?.once('close',()=>clearInterval(timer))
  server.middlewares.use(telegramHandler(token,service))
}
export default {name:'saathi-telegram',configureServer:setup,configurePreviewServer:setup}
