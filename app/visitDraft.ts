import { comparisons, rowKey, status, type CaseData, type Report } from './model.ts'

export const symptomFields = ['description', 'details', 'onset', 'pattern', 'impact', 'tried'] as const
export type SymptomField = typeof symptomFields[number]
export type Symptoms = Record<SymptomField, string>
export const emptySymptoms: Symptoms = {description:'',details:'',onset:'',pattern:'',impact:'',tried:''}
export type FollowUp = Exclude<SymptomField,'description'>
export const interviewPrompts: Record<SymptomField,[string,string]> = {
  description:['How are you feeling today?','Aaj aap kaisa mehsoos kar rahe hain?'],
  details:['What symptoms have you noticed?','Aapne kaunse symptoms notice kiye hain?'],
  onset:['When did you first notice this?','Aapne yeh pehli baar kab notice kiya?'],
  pattern:['Has it changed since it started?','Shuru hone ke baad kya ismein kuch badla hai?'],
  impact:['How is it affecting your day?','Iska aapke roz ke kaam par kya asar hai?'],
  tried:['Have you tried anything for it so far?','Ab tak aapne iske liye kuch try kiya hai?']
}
export const interviewHeadings: Record<SymptomField,[string,string]> = {
  description:['Main concern','Mukhya takleef'],
  details:['Symptoms noticed','Jo symptoms notice kiye'],
  onset:['When it started','Kab shuru hua'],
  pattern:['Changes over time','Samay ke saath badlaav'],
  impact:['Impact on daily life','Roz ke kaam par asar'],
  tried:['What the patient tried','Patient ne kya try kiya']
}
export function remainingFollowUps(asked:SymptomField[]) {
  if(asked.filter(field=>field!=='description').length>=4)return []
  return symptomFields.filter((field):field is FollowUp=>field!=='description'&&!asked.includes(field))
}
export type VisitPlan = {
  urgent?: boolean
  results?: string[]
  notes?: string[]
  symptoms?: {section:SymptomField, quote:string}[]
  question?: string
}
export const questions: Record<string,[string,string]> = {
  results: ['Which of these results should we discuss today?', 'Aaj inmein se kin results par baat karein?'],
  changes: ['What do the changes between these two reports mean for my follow-up?', 'Dono reports mein jo fark hai, us par follow-up mein kya baat karein?'],
  symptoms: ['What information would help you understand these symptoms?', 'In symptoms ko samajhne ke liye aapko aur kya jaankari chahiye?'],
  followup: ['Does the earlier follow-up plan still apply?', 'Kya pehle waala follow-up plan ab bhi lagu hai?']
}

export function visitSources(data:CaseData, reports:Report[], noteIds:string[]) {
  return {
    reason:data.reason,
    results:reports.flatMap(report=>report.rows.filter(row=>row.confirmed).map(row=>({
      id:rowKey(report,row), date:report.date, test:row.name, value:row.value, unit:row.unit,
      range:row.range, rangeUnit:row.rangeUnit, flag:row.flag, status:status(row)
    }))),
    notes:data.items.filter(item=>noteIds.includes(item.id)).map(({id,type,text,date,source,reaction})=>({id,type,text,date,source,reaction}))
  }
}

export function checkVisitPlan(plan:VisitPlan, sources:ReturnType<typeof visitSources>) {
  const allowedResults=new Set(sources.results.map(row=>row.id))
  const allowedNotes=new Set(sources.notes.map(note=>note.id))
  const selectedResults=(plan.results??[]).filter(id=>allowedResults.has(id)).slice(0,12)
  // A model omission must never hide a lab's printed flag in the suggested selection.
  const flagged=sources.results.filter(row=>row.flag.trim()).map(row=>row.id)
  return {
    results:[...new Set([...flagged,...selectedResults])],
    notes:[...new Set((plan.notes??[]).filter(id=>allowedNotes.has(id)))],
    question:Object.hasOwn(questions,plan.question??'')?plan.question:''
  }
}

export function symptomSummary(input:Symptoms, plan:VisitPlan, labels:Record<SymptomField,string>) {
  const clauses=Object.values(input).flatMap(answer=>answer.trim().split(/(?<=[.!?;])\s+|\n+/)).map(line=>line.trim()).filter(Boolean)
  return symptomFields.flatMap(section=>{
    const entered=input[section].trim()
    if(entered)return [labels[section]+' · '+entered]
    // Keep full answers and only accept complete verbatim excerpts for extra sections.
    const quote=plan.symptoms?.find(part=>part.section===section&&clauses.includes(part.quote.trim()))?.quote.trim()
    return quote ? [labels[section]+' · '+quote] : []
  }).join('\n')
}

export function visitTrends(data:CaseData) {
  const [past,current]=data.visitComparison?.map(id=>data.reports.find(report=>report.id===id))??[]
  if(!past||!current||!past.date||!current.date||past.date>=current.date)return []
  const selected=new Set(data.selected)
  return comparisons(past,current).matches
    .filter(pair=>selected.has(rowKey(past,pair.last))&&selected.has(rowKey(current,pair.current)))
    .map(pair=>({...pair,pastDate:past.date,currentDate:current.date}))
}
