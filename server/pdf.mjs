import {execFile} from 'node:child_process'
import {fileURLToPath} from 'node:url'
const renderer=fileURLToPath(new URL('./render-pdf.js',import.meta.url))
export function renderPdf(sections) {
  return new Promise((resolve,reject)=>{
    // A Linux pipe lets Cairo stream directly to stdout, without a temporary file.
    const child=execFile('bash',['-o','pipefail','-c','gjs "$1" | cat','pdf',renderer],
      {timeout:15000,maxBuffer:8*1024*1024,encoding:'buffer'},(err,bytes)=>{
        if(err || bytes.subarray(0,5).toString()!=='%PDF-')reject(new Error('PDF renderer unavailable',{cause:err ?? undefined}))
        else resolve(bytes)
      })
    child.stdin.on('error',()=>{})
    child.stdin.end(JSON.stringify(sections)+'\n')
  })
}
