import {newId} from './model.ts'
'use client'
import {useEffect,useRef,useState} from 'react'
import {status, numeric, type Row,type Report} from './model'
import {extract,type SourceLine} from './extraction'
import './review.css'
import {prepareUpload,scanWithGemini} from './gemini'
import {FileUp,Sparkles} from 'lucide-react'

const hinglish:Record<string,string>={
  'Back':'Wapas','Edit report':'Report badlein','Enter results manually':'Results khud bharein','Upload a report':'Report upload karein',
  'Fictional sample report':'Kalpanik sample report','Fictional source report':'Kalpanik original report','Original report':'Asli report',
  'Full extracted page text':'Page se padha hua poora text','Page':'Page','Source':'Source','Manually entered':'Khud darj kiya','Extracted · page':'Report se padha · page',
  'Choose a CBC report (PDF, PNG or JPEG)':'CBC report chunein (PDF, PNG ya JPEG)',
  'Extraction runs on this device. Scans use the bundled English OCR engine.':'Report isi device par padhi jaati hai. Scan ke liye app ka English OCR istemaal hota hai.',
  'Download fictional sample PDF':'Kalpanik sample PDF download karein','Report name':'Report ka naam',
  'Report date (leave blank if unknown)':'Report ki date (yaad nahi toh khaali chhodein)','Review rows':'Rows jaanchein',
  'Original':'Asli report','Review results':'Results jaanchein','Test as printed':'Test ka naam jaisa likha hai','Result':'Result',
  'Result unit':'Result ki unit','Printed range':'Report par likhi range','Range unit (if printed separately)':'Range ki unit (agar alag likhi hai)',
  'Lab flag or instructions (exact wording)':'Lab ka flag ya nirdesh (jaise likhe hain)','Show source':'Source dekhein','Remove row':'Row hataayein',
  'I checked this row against the report':'Maine yeh row report se mila li hai','Add manual row':'Khud ek row jodein','Save report':'Report save karein',
  'Opening report…':'Report khul rahi hai…','Loading English OCR…':'English OCR load ho raha hai…',
  'Is this a past report?':'Kya yeh purani report hai?',
  'Past doctor’s suggestion (optional)':'Doctor ki purani salah (optional)',
  'Suggestion date (if known)':'Salah ki tareekh (agar pata ho)',
  'Where did the suggestion come from?':'Yeh salah kahan se mili?',
  'Patient recollection':'Patient ki yaad se',
  'Clinician’s written note':'Clinician ke likhe note se',
  'Add what the doctor suggested at the time, if you remember or have a written note.':'Agar yaad hai ya likha hua note hai, tab doctor ki di hui salah likhein.',
  'I verified all rows':'Maine sabhi rows jaanch li hain',
  'I checked the results, units, ranges and flags against the original.':'Maine results, units, ranges aur flags asli report se mila liye hain.',
  'Fill in or remove any empty rows before confirming all.':'Sabhi rows confirm karne se pehle khaali rows bharein ya hataayein.',
  'Confirm every retained row before saving.':'Save karne se pehle har row ko jaanch kar confirm karein.',
  'Unsupported file. Choose a PDF, PNG or JPEG, or add a manual row.':'Yeh file nahi padh sakte. PDF, PNG ya JPEG chunein, ya khud ek row jodein.',
  'Check every row against the original, including decimals, units and lab instructions.':'Har row ko asli report se mila lein. Decimal, units aur lab ke nirdesh dhyan se jaanchein.',
  'No readable test rows. Check the preview and add a manual row, or try a clearer scan.':'Test ki rows nahi padh paaye. Report dekh kar khud bharein ya saaf scan chunein.',
  'Password-protected PDF. Export an unlocked copy or enter the values manually.':'PDF par password hai. Unlocked copy chunein ya values khud bharein.',
  'Could not read this report. Try a sharper scan or an unlocked PDF. You can also add a manual row.':'Report nahi padh paaye. Saaf scan ya unlocked PDF chunein. Ya khud row jodein.',
  'Enter the test name and printed result for every row, or remove the empty row.':'Har row ka naam aur result bharein ya khaali row hataayein.'
}
const translate=(lang:string)=>(label:string)=>lang==='Hinglish'?(hinglish[label]??label):label
async function isFixture(file:File){
  if(file.size!==919)return false
  const [sample,bytes]=await Promise.all([
    fetch('/fixtures/fictional-cbc.pdf').then(r=>r.arrayBuffer()),file.arrayBuffer()
  ])
  const reference=new Uint8Array(sample),candidate=new Uint8Array(bytes)
  return reference.length===candidate.length&&candidate.every((v,i)=>v===reference[i])
}
interface Preview {url:string;pdf:boolean;lines?:SourceLine[]}
function OriginalImage({url}:{url:string}){
  const [failed,setFailed]=useState(false)
  return failed?<a href={url} download>Open or download the original photo</a>:<img src={url} alt="Original uploaded report" onError={()=>setFailed(true)}/>
}
const previews=new Map<string,Preview>()
export function forgetPreview(id:string){
  const preview=previews.get(id)
  if(preview)URL.revokeObjectURL(preview.url)
  previews.delete(id)
}
export function clearPreviews(){for(const id of previews.keys())forgetPreview(id)}
export function Original({report,row,lang="English"}:{report:Report;row?:Row|null;lang?:string}){
  const t=translate(lang)
  const file=previews.get(report.id)
  return <section className="review-original"><h3>{t(report.demo?'Fictional source report':'Original report')}</h3>
    {row&&<><strong>{row.page?t('Page')+' '+row.page:t(row.source==='Manually entered'?'Manually entered':'Source')}</strong>
    <pre className="review-source-line">{row.source||'Only the page is known.'}</pre></>}
    {file?(file.pdf?<iframe title="Original PDF" key={row?.page} src={file.url+'#page='+(row?.page||1)}/>:<OriginalImage key={file.url} url={file.url}/>):<p>{report.demo?'Fictional CBC · '+report.date:row?.page?'The original upload was temporary. The confirmed source line appears above.':'Enter each value exactly as printed.'}</p>}
    {file?.lines?.length? <details><summary>{t('Full extracted page text')}</summary><pre className="review-source-line">{file.lines.filter(line=>!row?.page||line.page===row.page).map(line=>line.text).join('\n')}</pre></details>:null}</section>
}
const emptySuggestion={text:'',date:'',source:'Patient recollection'} as const
const completeRow=(row:Row)=>Boolean(row.name.trim()&&row.value.trim())
const blank=():Row=>({id:newId(),name:'',value:'',unit:'',range:'',flag:'',source:'Manually entered',confirmed:false})
const fields=[['name','Test as printed'],['value','Result'],['unit','Result unit'],['range','Printed range'],['rangeUnit','Range unit (if printed separately)'],['flag','Lab flag or instructions (exact wording)']] as const
export default function Review({manual,onSave,onCancel,initial,lang="English"}:{initial?:Report;lang?:string;manual:boolean;onSave:(report:Report)=>void;onCancel:()=>void}){
  const [report,setReport]=useState<Report>(()=>initial??({id:newId(),name:'CBC report',date:'',rows:manual?[blank()]:[]}))
  const [focus,setFocus]=useState(''),[pane,setPane]=useState<'source'|'rows'>('rows')
  const [message,setMessage]=useState(''),[busy,setBusy]=useState(false)
  const [useGemini,setUseGemini]=useState(false),[dragging,setDragging]=useState(false)
  const [pending,setPending]=useState<File|null>(null)
  const controller=useRef<AbortController|null>(null),keep=useRef(!!initial),id=report.id
  useEffect(()=>()=>{controller.current?.abort();if(!keep.current)forgetPreview(id)},[id])
  const t=translate(lang)
  const selected=report.rows.find(r=>r.id===focus)||report.rows[0]
  const confirmedCount=report.rows.filter(row=>row.confirmed).length
  const allConfirmed=report.rows.length>0&&confirmedCount===report.rows.length
  const allComplete=report.rows.every(completeRow)
  function confirmAll(confirmed:boolean){
    setReport(current=>({...current,rows:current.rows.map(row=>({...row,confirmed:confirmed&&completeRow(row)}))}))
    if(confirmed&&message==='Confirm every retained row before saving.')setMessage('')
  }
  function edit(key:string,changes:Partial<Row>){setReport(r=>({...r,rows:r.rows.map(x=>x.id===key?{...x,confirmed:false,...changes}:x)}))}
  function add(){controller.current?.abort();setBusy(false);const row=blank();setReport(r=>({...r,rows:[...r.rows,row]}));setFocus(row.id);setPane('rows')}
  async function upload(input:File, ai=useGemini){
    controller.current?.abort()
    const token=new AbortController()
    controller.current=token
    setBusy(true)
    setMessage('Opening report…')
    try{
      const file=await prepareUpload(input)
      const fixture=await isFixture(input)
      if(token.signal.aborted)return
      const pdf=file.type==='application/pdf'
      forgetPreview(id)
      previews.set(id,{url:URL.createObjectURL(file),pdf})
      setPending(input)
      setReport(r=>({...r,name:input.name,date:'',rows:[],demo:fixture||undefined}))
      if(ai&&file.size>12*1024*1024)throw new Error('Gemini scans support up to 12 MiB. Use a smaller copy or scan on this device.')
      setMessage(ai?'Gemini is reading your report…':'Reading your report on this device…')
      const result=ai?await scanWithGemini(file,token.signal):await extract(file,pdf,text=>{
        if(!token.signal.aborted)setMessage(text)
      },token.signal)
      if(token.signal.aborted)return
      const current=previews.get(id)
      if(current&&'lines' in result)current.lines=result.lines as SourceLine[]
      setReport(r=>({...r,date:result.date,rows:result.rows}))
      setPane('rows')
      setMessage(result.rows.length?'Check every row against the original, including decimals, units and lab instructions.':'No readable test rows. Check the preview and add a manual row, or try a clearer scan.')
    }catch(error){
      if(token.signal.aborted)return
      const detail=error instanceof Error?error.message:''
      if(error instanceof Error&&/password/i.test(error.name+' '+detail)){
        setMessage('Password-protected PDF. Export an unlocked copy or enter the values manually.')
      }else if(ai||/Unsupported file|photo could not/.test(detail)){
        setMessage(detail)
      }else{
        setMessage('Could not read this report. Try a sharper scan or an unlocked PDF. You can also add a manual row.')
      }
    }finally{
      if(!token.signal.aborted)setBusy(false)
    }
  }
  function save(){
    if(!report.rows.length||!allComplete){setMessage('Enter the test name and printed result for every row, or remove the empty row.');return}
    if(!allConfirmed){setMessage('Confirm every retained row before saving.');return}
    const suggestion=report.pastSuggestion
    const pastSuggestion=report.isPast&&suggestion?.text.trim()?{...suggestion,text:suggestion.text.trim()}:undefined
    keep.current=true
    onSave({...report,pastSuggestion})
  }
  return <section className="review-workspace"><button onClick={onCancel}>← {t('Back')}</button><h1>{t(initial?'Edit report':manual?'Enter results manually':'Upload a report')}</h1>
  {report.demo&&<p>{t('Fictional sample report')}</p>}
  {!initial&&!manual&&<section className="review-panel upload-panel">
    <div className="scan-mode">
      <label><input type="checkbox" checked={useGemini} disabled={busy} onChange={e=>setUseGemini(e.target.checked)}/>
        <Sparkles size={17}/> {lang==='Hinglish'?'Gemini se scan karein':'Scan with Gemini'}
      </label>
      <p>{lang==='Hinglish'?'Gemini scan poori file Google ko bhejta hai. Demo ke liye fictional ya redacted report use karein.':'Gemini scanning sends the entire selected file to Google. For the hackathon, use fictional or redacted reports. Leave this off to scan on your device.'}</p>
    </div>
    <label className={'dropzone '+(dragging?'dragging':'')} onDragOver={e=>{e.preventDefault();if(!busy&&!report.rows.length)setDragging(true)}} onDragLeave={()=>setDragging(false)} onDrop={e=>{e.preventDefault();setDragging(false);const file=e.dataTransfer.files[0];if(file&&!busy&&!report.rows.length)void upload(file)}}>
      <FileUp size={29}/>
      <strong>{lang==='Hinglish'?'Report chunein ya yahan drop karein':'Choose a report or drop it here'}</strong>
      <span>{lang==='Hinglish'?'PDF ya photo · Lab ka koi bhi layout':'PDF or photo · Any lab layout'}</span>
      <input type="file" aria-label="Choose a report" accept="application/pdf,image/*,.pdf,.heic,.heif,.avif,.webp,.bmp,.tif,.tiff" disabled={busy||report.rows.length>0} onChange={e=>{const file=e.target.files?.[0];if(file)void upload(file);e.target.value=''}}/>
    </label>
    {pending&&useGemini&&!busy&&!report.rows.length&&<button onClick={()=>{setUseGemini(false);void upload(pending,false)}}>Scan this file on my device</button>}
    <a href="/fixtures/fictional-cbc.pdf" download>{t('Download fictional sample PDF')}</a>
  </section>}
  <section className="review-fields"><label>{t('Report name')}<input value={report.name} onChange={e=>setReport({...report,name:e.target.value})}/></label><label>{t('Report date (leave blank if unknown)')}<input type="date" value={report.date} onChange={e=>setReport({...report,date:e.target.value})}/></label></section>
  {!busy&&(!!report.rows.length||!!pending)&&<fieldset className="review-past">
    <label className="review-past-check"><input type="checkbox" checked={!!report.isPast} onChange={e=>setReport({...report,isPast:e.target.checked})}/>
      {t('Is this a past report?')}
    </label>
    {report.isPast&&<>
      <label>{t('Past doctor’s suggestion (optional)')}
        <textarea rows={3} maxLength={2000} value={report.pastSuggestion?.text??''} onChange={e=>setReport({...report,pastSuggestion:{...emptySuggestion,...report.pastSuggestion,text:e.target.value}})}/>
      </label>
      <small>{t('Add what the doctor suggested at the time, if you remember or have a written note.')}</small>
      <div className="review-fields">
        <label>{t('Suggestion date (if known)')}
          <input type="date" value={report.pastSuggestion?.date??''} onChange={e=>setReport({...report,pastSuggestion:{...emptySuggestion,...report.pastSuggestion,date:e.target.value}})}/>
        </label>
        <label>{t('Where did the suggestion come from?')}
          <select value={report.pastSuggestion?.source??emptySuggestion.source} onChange={e=>setReport({...report,pastSuggestion:{...emptySuggestion,...report.pastSuggestion,source:e.target.value==='Clinician’s written note'?'Clinician’s written note':'Patient recollection'}})}>
            <option value="Patient recollection">{t('Patient recollection')}</option>
            <option value="Clinician’s written note">{t('Clinician’s written note')}</option>
          </select>
        </label>
      </div>
    </>}
  </fieldset>}
  <p role="status" aria-live="polite">{t(message)}</p>
  <nav className="review-switch" aria-label="Review panels"><button aria-pressed={pane==='rows'} onClick={()=>setPane('rows')}>{t('Review rows')}</button><button aria-pressed={pane==='source'} onClick={()=>setPane('source')}>{t('Original')}</button></nav>
  <div className="review-grid" data-pane={pane}><div className="review-panel review-original-wrap"><Original report={report} row={selected} lang={lang}/></div><section className="review-editor">
  <h2>{t('Review results')}</h2>
  {report.rows.length>0&&<p className="review-counts" aria-live="polite">{confirmedCount} {lang==='Hinglish'?'confirm kiye':'confirmed'} · {report.rows.length-confirmedCount} {lang==='Hinglish'?'review baaki':'unreviewed'}</p>}
  {report.rows.map((row,i)=><section className="review-row" aria-label={'Result '+(i+1)} key={row.id}>
    <strong>{row.source==='Manually entered'?t('Manually entered'):row.page?t('Extracted · page')+' '+row.page:'Extracted · verify against original'}</strong>
    <div className="review-fields">{fields.map(([key,label])=><label key={key}>{t(label)}<input value={row[key]||''} onChange={e=>edit(row.id,{[key]:e.target.value})}/></label>)}</div>
    {(!row.unit||!row.range||numeric(row.value)===null||status({...row,confirmed:true})==='Unable to compare')&&<p className="review-warning">{!row.unit?'Missing unit. ':''}{!row.range?'Missing printed range. ':''}{numeric(row.value)===null?'Check the decimal and row boundaries. ':''}{row.unit&&row.range&&numeric(row.value)!==null?'Check the range, its unit and row boundaries. ':''}Keep unclear fields as printed.</p>}
    <div className="review-actions"><button onClick={()=>{setFocus(row.id);setPane('source')}}>{t('Show source')}</button><button onClick={()=>setReport(r=>({...r,rows:r.rows.filter(x=>x.id!==row.id)}))}>{t('Remove row')}</button></div>
    <label style={{display:'flex'}}><input type="checkbox" checked={row.confirmed} disabled={!completeRow(row)} onChange={e=>edit(row.id,{confirmed:e.target.checked})}/> {t('I checked this row against the report')}</label>
  </section>)}
  {report.rows.length>0&&<div className="review-confirm-all">
    <label>
      <input type="checkbox" checked={allConfirmed} disabled={busy||!allComplete}
        ref={input=>{if(input)input.indeterminate=confirmedCount>0&&!allConfirmed}}
        aria-describedby="review-confirm-all-detail" onChange={e=>confirmAll(e.target.checked)}/>
      {t('I verified all rows')}
    </label>
    <small id="review-confirm-all-detail">{t(allComplete?'I checked the results, units, ranges and flags against the original.':'Fill in or remove any empty rows before confirming all.')}</small>
  </div>}
  <div className="review-actions"><button onClick={add}>{t('Add manual row')}</button><button disabled={busy||!report.rows.length} className="review-primary" onClick={save}>{t('Save report')}</button></div></section></div></section>
}
export {Review}
