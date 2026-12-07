import {NotebookPen} from 'lucide-react'
import type {Report} from './model'

export default function PastSuggestion({report,lang}:{report:Report;lang:string}){
  const note=report.pastSuggestion
  if(!report.isPast||!note?.text.trim())return null
  const t=(en:string,hinglish:string)=>lang==='Hinglish'?hinglish:en
  const attribution=note.source==='Clinician’s written note'?t('Clinician’s written note','Clinician ke likhe note se'):t('Patient recollection','Patient ki yaad se')
  return <aside className="past-suggestion">
    <h3><NotebookPen size={17}/> {t('Past doctor’s suggestion','Doctor ki purani salah')}</h3>
    <small>{t('Report','Report')} · {report.date||t('Date unknown','Tareekh maloom nahi')} · {report.name}</small>
    <p>{note.text}</p>
    <small>{attribution} · {t('Suggestion date','Salah ki tareekh')} · {note.date||t('Unknown','Maloom nahi')}</small>
  </aside>
}
