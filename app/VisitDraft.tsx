import {useEffect,useRef,useState} from 'react'
import {ClipboardList,FileText,Sparkles} from 'lucide-react'
import SymptomInterview from './SymptomInterview'
import {geminiRequest} from './gemini'
import {comparisons,newId,rowKey,saveItem,saveQuestion,type CaseData,type Item} from './model'
import {checkVisitPlan,interviewHeadings,questions,symptomFields,symptomSummary,visitSources,type SymptomField,type Symptoms,type VisitPlan} from './visitDraft'

type Props = {data:CaseData,onChange:(value:CaseData)=>void,lang:string,initialMode?:Mode}
type Draft = {results:string[],notes:string[],symptoms:string,question:string,usedGemini:boolean}
type Mode = 'reports'|'symptoms'

export default function VisitDraft({data,onChange,lang,initialMode}:Props){
  const hi=lang==='Hinglish'
  const t=(en:string,hinglish:string)=>hi?hinglish:en
  const reportOptions=data.reports.filter(report=>report.rows.some(row=>row.confirmed))
    .sort((a,b)=>b.date.localeCompare(a.date))
  const [mode,setMode]=useState<Mode|null>(initialMode??null)
  const [current,setCurrent]=useState(reportOptions[0]?.id??'')
  const [previous,setPrevious]=useState(reportOptions[1]?.id??'')
  const [noteIds,setNoteIds]=useState(data.items.filter(item=>item.include&&item.type!=='Question').map(item=>item.id))
  const [draft,setDraft]=useState<Draft|null>(null)
  const [busy,setBusy]=useState(false)
  const [notice,setNotice]=useState('')
  const [symptomSaved,setSymptomSaved]=useState(false)
  const controller=useRef<AbortController|null>(null)
  useEffect(()=>()=>controller.current?.abort(),[])
  const selectedReports=reportOptions.filter(report=>[current,previous].includes(report.id))
  const history=data.items.filter(item=>item.type!=='Question')
  const sources=visitSources(data,selectedReports,noteIds)
  const blocked=!sources.results.length
  const questionText=(key:string)=>questions[key]?.[hi?1:0]??''

  function open(next:Mode){
    setMode(next)
    setDraft(null)
    setNotice('')
    setSymptomSaved(false)
  }

  function createReportDraft(plan:VisitPlan,usedGemini:boolean){
    const checked=checkVisitPlan(plan,sources)
    const [latest,earlier]=selectedReports
    const results=new Set(checked.results)
    if(earlier&&earlier.date&&latest.date>earlier.date){
      for(const match of comparisons(earlier,latest).matches){
        const earlierKey=rowKey(earlier,match.last)
        const latestKey=rowKey(latest,match.current)
        if(results.has(earlierKey)||results.has(latestKey)){
          results.add(earlierKey)
          results.add(latestKey)
        }
      }
    }
    setDraft({
      results:[...results],
      notes:checked.notes,
      symptoms:'',
      question:questionText(checked.question??''),
      usedGemini
    })
  }

  function createSymptomDraft(answers:Symptoms,plan:VisitPlan,usedGemini:boolean){
    const headings=Object.fromEntries(symptomFields.map(field=>[field,interviewHeadings[field][hi?1:0]])) as Record<SymptomField,string>
    setSymptomSaved(false)
    setDraft({
      results:[],notes:[],symptoms:symptomSummary(answers,plan,headings),
      question:questionText('symptoms'),usedGemini
    })
  }

  function createLocalReportDraft(){
    createReportDraft({
      results:sources.results.map(result=>result.id),
      notes:sources.notes.map(note=>note.id),
      question:selectedReports.length===2?'changes':'results'
    },false)
  }

  async function generateReports(useGemini:boolean){
    if(blocked||busy)return
    setDraft(null)
    setNotice('')
    if(!useGemini){
      createLocalReportDraft()
      return
    }

    const request=new AbortController()
    controller.current=request
    setBusy(true)
    try{
      const payload={mode:'reports',...sources}
      const signal=AbortSignal.any([request.signal,AbortSignal.timeout(10000)])
      const plan=await geminiRequest<VisitPlan>('/api/visit-draft',JSON.stringify(payload),'application/json',signal)
      signal.throwIfAborted()
      createReportDraft(plan,true)
    }catch{
      if(request.signal.aborted)return
      createLocalReportDraft()
      setNotice(t(
        'Gemini could not prepare a draft. An on-device draft is ready for your review.',
        'Gemini draft nahi bana saka. Aapke device par bana draft review ke liye taiyaar hai.'
      ))
    }finally{
      if(!request.signal.aborted)setBusy(false)
    }
  }

  function applyDraft(){
    if(!draft)return
    let next=data
    if(mode==='reports'){
      const [latest,earlier]=selectedReports
      const reviewedRows=new Set(sources.results.map(row=>row.id))
      const reviewedNotes=new Set(sources.notes.map(note=>note.id))
      next={
        ...data,
        selected:[...new Set([...data.selected.filter(id=>!reviewedRows.has(id)),...draft.results])],
        items:data.items.map(item=>reviewedNotes.has(item.id)?{...item,include:draft.notes.includes(item.id)}:item),
        visitComparison:earlier&&earlier.date&&latest.date>earlier.date?[earlier.id,latest.id]:undefined
      }
    }else if(draft.symptoms.trim()){
      const item:Item={
        id:newId(),type:'Symptoms',text:draft.symptoms,source:'Patient recollection',date:'',include:true
      }
      next=saveItem(data,item)
    }
    if(draft.question.trim()&&!next.items.some(item=>item.type==='Question'&&item.text===draft.question.trim())){
      next=saveQuestion(next,draft.question)
    }
    onChange(next)
    setSymptomSaved(mode==='symptoms')
    setDraft(null)
    setNotice(t('Draft added to Doctor View. Review the summary below before printing.','Draft Doctor View mein jud gaya. Print karne se pehle neeche ki summary check karein.'))
  }

  function toggleDraft(field:'results'|'notes',id:string){
    setDraft(value=>value?{...value,[field]:value[field].includes(id)?value[field].filter(key=>key!==id):[...value[field],id]}:value)
  }

  return <div className="visit-draft no-record-print">
    <h3><Sparkles size={19}/> {t('Prepare a visit brief','Visit brief taiyaar karein')}</h3>
    <div className="visit-draft-modes">
      <button type="button" aria-pressed={mode==='reports'} disabled={busy} onClick={()=>open('reports')}>
        <FileText size={19}/> {t('From lab reports and history','Lab reports aur history')}
      </button>
      <button type="button" aria-pressed={mode==='symptoms'} disabled={busy} onClick={()=>open('symptoms')}>
        <ClipboardList size={19}/> {t('Describe symptoms without a report','Bina report symptoms batayein')}
      </button>
    </div>
    {mode==='reports'&&<fieldset className="visit-draft-fields" disabled={busy}>
        <div className="record-grid">
          <label>{t('Current report','Abhi ki report')}<select value={current} onChange={e=>{setCurrent(e.target.value);if(e.target.value===previous)setPrevious('');setDraft(null)}}>
            <option value="">{t('Choose a report','Report chunein')}</option>
            {reportOptions.map(report=><option key={report.id} value={report.id}>{report.date||t('Date unknown','Tareekh maloom nahi')} · {report.name}</option>)}
          </select></label>
          <label>{t('Past report (optional)','Purani report (optional)')}<select value={previous} onChange={e=>{setPrevious(e.target.value);setDraft(null)}}>
            <option value="">{t('No past report','Purani report nahi')}</option>
            {reportOptions.filter(report=>report.id!==current).map(report=><option key={report.id} value={report.id}>{report.date||t('Date unknown','Tareekh maloom nahi')} · {report.name}</option>)}
          </select></label>
        </div>
        {history.length>0&&<details className="visit-history-picker">
          <summary>{t('Choose history to include','History items chunein')} · {sources.notes.length}</summary>
          {history.map(item=><label key={item.id} className="record-check">
            <input type="checkbox" checked={noteIds.includes(item.id)} onChange={()=>{setNoteIds(ids=>ids.includes(item.id)?ids.filter(id=>id!==item.id):[...ids,item.id]);setDraft(null)}}/>
            <span>{item.text}<small>{item.source} · {item.date||t('Date unknown','Tareekh maloom nahi')}</small></span>
          </label>)}
        </details>}
        <small>{t(
          `Gemini receives ${sources.results.length} confirmed results from the chosen reports, ${sources.notes.length} selected history entries, and your visit reason. Use fictional or de-identified records for this demo.`,
          `Gemini ko chuni reports ke ${sources.results.length} confirmed results, ${sources.notes.length} history entries aur visit ki wajah bheji jaayegi. Demo mein kalpanik ya de-identified records use karein.`
        )}</small>
      <div className="record-actions">
        <button type="button" className="visit-draft-primary" disabled={blocked} onClick={()=>void generateReports(true)}><Sparkles size={16}/> {t('Draft with Gemini','Gemini se draft banaayein')}</button>
        <button type="button" disabled={blocked} onClick={()=>void generateReports(false)}>{t('Draft on this device','Isi device par draft banaayein')}</button>
      </div>
    </fieldset>}
    {mode==='symptoms'&&<SymptomInterview lang={lang} onDraft={createSymptomDraft} onRestart={()=>{setDraft(null);setNotice('');setSymptomSaved(false)}}/>}
    {busy&&<p role="status">{t('Gemini is organizing the selected details…','Gemini chuni jaankari ko tarteeb de raha hai…')}</p>}
    {notice&&<p role="status">{notice}</p>}
    {symptomSaved&&<button type="button" onClick={()=>window.print()}>{t('Save symptom summary as PDF','Symptom summary PDF mein save karein')}</button>}
    {draft&&<div className="visit-draft-preview">
      <h4>{draft.usedGemini?t('Review Gemini’s draft','Gemini ka draft check karein'):t('Review your draft','Apna draft check karein')}</h4>
      {mode==='reports'?<>
        {sources.results.map(row=><label className="record-check" key={row.id}>
          <input type="checkbox" checked={draft.results.includes(row.id)} onChange={()=>toggleDraft('results',row.id)}/>
          <span>{row.test} · {row.value} {row.unit} · {row.date||t('Date unknown','Tareekh maloom nahi')}<small>{t('Printed range','Printed range')} · {[row.range,row.rangeUnit].filter(Boolean).join(' ')||'—'}{row.flag&&' · '+t('Lab flag','Lab ka flag')+' · '+row.flag}</small></span>
        </label>)}
        {sources.notes.map(note=><label className="record-check" key={note.id}>
          <input type="checkbox" checked={draft.notes.includes(note.id)} onChange={()=>toggleDraft('notes',note.id)}/>
          <span>{note.text}</span>
        </label>)}
      </>:<label>{t('Patient-reported symptom note','Patient ka symptom note')}
        <textarea value={draft.symptoms} onChange={e=>setDraft({...draft,symptoms:e.target.value})}/>
      </label>}
      <label>{t('Question for the doctor (optional)','Doctor ke liye sawaal (optional)')}
        <input value={draft.question} onChange={e=>setDraft({...draft,question:e.target.value})}/>
      </label>
      <div className="record-actions">
        <button type="button" className="visit-draft-primary" onClick={applyDraft} disabled={mode==='symptoms'&&!draft.symptoms.trim()}>
          {t('Add to Doctor View','Doctor View mein jodein')}
        </button>
        <button type="button" onClick={()=>setDraft(null)}>{t('Discard draft','Draft hataayein')}</button>
      </div>
    </div>}
  </div>
}
