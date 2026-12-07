import {newId} from './model.ts'
import type {Row} from './model'
export interface SourceLine {text:string; page:number}
export function parseLines(lines:SourceLine[]) {
  const rows:Row[]=[]
  let date=''
  for(const {text,page} of lines){
    const dateMatch=text.match(/(?:report\s*date|date of report)\s*[:\-]?\s*(\d{4}-\d{2}-\d{2})\b/i)
    if(dateMatch){date=dateMatch[1];continue}
    if (/^\s*(?:test\s*\||test\s+result|date\b|sample\b|patient\b|report\b)/i.test(text))continue
    const parts=text.includes('|')?text.split('|').map(s=>s.trim()):[]
    let [name,value,unit,range,flag]=parts
    if(parts.length<2){
      const m=text.trim().match(/^([A-Za-z][\w ()./%-]*?)\s+([<>≤≥]?\s*[\d.,?]+)\s*(\S+)?(?:\s+(.+))?$/)
      if(!m)continue
      ;[,name,value,unit,range]=m
      const r=range?.match(/^((?:[<>≤≥]=?\s*[\d.]+|[\d.]+\s*[-–—]\s*[\d.]+))(?:\s+(.+))?$/)
      if(r&&(!r[2]||/^(?:H|L|HH|LL|high|low|critical|panic|alert|call|contact|notify)\b/i.test(r[2]))){range=r[1];flag=r[2]}
    }else flag=parts.slice(4).join(' | ')
    if(!name || !value)continue
    rows.push({id:newId(),name,value,unit:unit||'',range:range||'',flag:flag||'',source:text,page,confirmed:false})
  }
  return {rows,date}
}
interface Word {str:string;transform:number[]; width:number}
function orderedLines(items:Word[],page:number):SourceLine[]{
  const groups:{y:number;words:Word[]}[]=[]
  for(const item of items){
    if(!item.str?.trim())continue
    const y=item.transform[5],found=groups.find(line=>Math.abs(line.y-y)<2)
    if(found)found.words.push(item);else groups.push({y,words:[item]})
  }
  return groups.sort((a,b)=>b.y-a.y).map(({words})=>({page,text:words.sort((a,b)=>a.transform[4]-b.transform[4]).map(w=>w.str).join(' ')}))
}
interface WorkerOCR {recognize:(image:File|HTMLCanvasElement)=>Promise<{data:{text:string}}> ;terminate:()=>Promise<void>}
interface OCR {createWorker:(lang:string,mode:number,options:object)=>Promise<WorkerOCR>}
let ocrLoad:Promise<OCR>|undefined
function loadOCR(){
  if(!ocrLoad)ocrLoad=new Promise<OCR>((resolve,reject)=>{
    const script=document.createElement('script')
    script.src='/vendor/ocr/tesseract.min.js'
    script.crossOrigin='anonymous';script.referrerPolicy='no-referrer'
    script.onload=()=>{
      const engine=(window as Window & {Tesseract?:OCR}).Tesseract
      if(engine)resolve(engine);else{ocrLoad=undefined;reject(new Error('OCR could not start.'))}
    }
    script.onerror=()=>{ocrLoad=undefined;reject(new Error('Could not load local OCR assets. Retry or enter values manually.'))}
    document.head.append(script)
  })
  return ocrLoad
}
export async function extract(file:File,pdf:boolean,progress:(text:string)=>void,signal:AbortSignal){
  const lines:SourceLine[]=[]
  let worker:WorkerOCR|undefined
  async function recognize(image:File|HTMLCanvasElement,page:number){
    signal.throwIfAborted()
    if(!worker){
      progress('Loading English OCR…')
      const engine=await loadOCR()
      signal.throwIfAborted()
      worker=await engine.createWorker('eng',1,{
        workerPath:'/vendor/ocr/worker.min.js',
        corePath:'/vendor/ocr/tesseract-core-lstm.wasm.js',
        langPath:'/vendor/ocr',
        cacheMethod:'none',workerBlobURL:false,
        logger:(event:{status:string;progress:number})=>progress('Page '+page+' · '+event.status+' '+Math.round(event.progress*100)+'%')
      })
    }
    signal.throwIfAborted()
    const result=await worker.recognize(image)
    return result.data.text.split(/\r?\n/).filter(Boolean).map(text=>({page,text}))
  }
  try{
    if(!pdf){lines.push(...await recognize(file,1));return {...parseLines(lines),lines}}
    // Load the vendored file directly instead of Vite's source module endpoint.
    const path=new URL('/vendor/pdf/pdf.mjs',window.location.origin).href
    const library=await import(/* @vite-ignore */path)
    library.GlobalWorkerOptions.workerSrc='/vendor/pdf/pdf.worker.mjs'
    const task=library.getDocument({data:new Uint8Array(await file.arrayBuffer()),verbosity:0,isEvalSupported:false})
    const abort=()=>{void task.destroy()}
    signal.addEventListener('abort',abort,{once:true})
    try{
      const doc=await task.promise
      for(let i=1;i<=doc.numPages;i++){
        signal.throwIfAborted()
        progress('Reading page '+i+' of '+doc.numPages)
        const page=await doc.getPage(i)
        const content=await page.getTextContent()
        const text=orderedLines(content.items,i)
        if(text.length)lines.push(...text)
        else {
          const natural=page.getViewport({scale:1})
          const viewport=page.getViewport({scale:Math.min(2,2200/Math.max(natural.width,natural.height))})
          const canvas=document.createElement('canvas')
          canvas.width=viewport.width;canvas.height=viewport.height
          await page.render({canvas,viewport}).promise
          lines.push(...await recognize(canvas,i))
          canvas.width=0;canvas.height=0
        }
      }
      return {...parseLines(lines),lines}
    }finally{signal.removeEventListener('abort',abort);await task.destroy()}
  }finally{await worker?.terminate()}
}
