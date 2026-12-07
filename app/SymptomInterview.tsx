import {useEffect,useRef,useState} from 'react'
import {ArrowRight,Sparkles} from 'lucide-react'
import {isUrgent} from './emergency'
import {geminiRequest} from './gemini'
import {emptySymptoms,interviewPrompts,remainingFollowUps,type FollowUp,type SymptomField,type Symptoms,type VisitPlan} from './visitDraft'

type Props={ lang:string; onDraft:(answers:Symptoms,plan:VisitPlan,usedGemini:boolean)=>void; onRestart:()=>void }
type InterviewMode='gemini'|'local'
type InterviewReply={urgent:boolean;next:FollowUp|'done'}

export default function SymptomInterview({lang,onDraft,onRestart}:Props){
  const hi=lang==='Hinglish'
  const t=(en:string,hinglish:string)=>hi?hinglish:en
  const [answers,setAnswers]=useState<Symptoms>(emptySymptoms)
  const [asked,setAsked]=useState<SymptomField[]>([])
  const [question,setQuestion]=useState<SymptomField>('description')
  const [answer,setAnswer]=useState('')
  const [mode,setMode]=useState<InterviewMode|null>(null)
  const [busy,setBusy]=useState(false)
  const [finished,setFinished]=useState(false)
  const [urgent,setUrgent]=useState(false)
  const [error,setError]=useState('')
  const requestRef=useRef<AbortController|null>(null)
  const answerRef=useRef<HTMLTextAreaElement>(null)
  useEffect(()=>()=>requestRef.current?.abort(),[])
  useEffect(()=>{if(asked.length&&!finished&&!urgent&&!busy)answerRef.current?.focus()},[question,asked.length,finished,urgent,busy])

  function reset(){
    setAnswers(emptySymptoms)
    setAsked([])
    setQuestion('description')
    setAnswer('')
    setMode(null)
    setFinished(false)
    setUrgent(false)
    setError('')
    onRestart()
  }

  async function advance(nextMode:InterviewMode,finish=false){
    if(busy||urgent||finished||question==='description'&&!answer.trim())return
    const submitted={...answers,[question]:answer.trim()}
    const completed=[...asked,question]
    const remaining=remainingFollowUps(completed)
    setError('')
    if(Object.values(submitted).some(isUrgent)){
      setUrgent(true)
      return
    }
    setMode(nextMode)
    const controller=new AbortController()
    requestRef.current=controller
    setBusy(true)
    try{
      let next:FollowUp|'done'=remaining[0]??'done'
      if(!finish&&remaining.length&&nextMode==='gemini'){
        const reply=await geminiRequest<InterviewReply>('/api/visit-draft',JSON.stringify({
          mode:'interview',symptoms:submitted,asked:completed
        }),'application/json',controller.signal)
        if(controller.signal.aborted)return
        if(reply.urgent){setUrgent(true);return}
        next=remaining.includes(reply.next as FollowUp)?reply.next:'done'
      }
      if(finish||next==='done'){
        const plan=nextMode==='gemini'?await geminiRequest<VisitPlan>('/api/visit-draft',JSON.stringify({
          mode:'symptoms',symptoms:submitted
        }),'application/json',controller.signal):{question:'symptoms'}
        if(controller.signal.aborted)return
        if(plan.urgent){setUrgent(true);return}
        onDraft(submitted,plan,nextMode==='gemini')
        setFinished(true)
      }else setQuestion(next)
      setAnswers(submitted)
      setAsked(completed)
      setAnswer('')
    }catch(error){
      if(!controller.signal.aborted)setError(error instanceof Error?error.message:t('Gemini is unavailable.','Gemini abhi available nahi hai.'))
    }finally{
      if(!controller.signal.aborted)setBusy(false)
    }
  }
  const prompt=(field:SymptomField)=>interviewPrompts[field][hi?1:0]
  return <div className="symptom-interview">
    {!!asked.length&&<ol className="interview-answers" aria-label={t('Interview answers','Interview ke jawaab')}>
      {asked.filter(field=>answers[field]).map(field=><li key={field}><strong>{prompt(field)}</strong><p>{answers[field]}</p></li>)}
    </ol>}
    {urgent?<p role="alert">{t('Seek urgent local medical help now. Call your local emergency number or ask someone nearby to call.','Abhi local emergency number par call karein ya paas kisi ko call karne ko kahein.')}</p>:
      finished?<p role="status">{t('Interview complete. Review the draft before saving it for your doctor.','Interview poora hua. Doctor ke liye save karne se pehle draft check karein.')}</p>:
      <form className="interview-question" onSubmit={event=>{event.preventDefault();void advance(mode??'gemini')}}>
        <label>{prompt(question)}
          <textarea rows={3} maxLength={question==='description'?3000:1000} ref={answerRef} value={answer} disabled={busy}
            placeholder={!asked.length?t('Describe how you feel in your own words.','Apne shabdon mein bataayein.'):undefined} onChange={event=>setAnswer(event.target.value)}/>
        </label>
        {!asked.length&&<small>{t(
          'Gemini receives your interview answers to choose follow-up questions and draft your note. For this demo, use fictional or de-identified details.',
          'Gemini aapke jawaab se agla sawaal aur note draft karega. Demo mein kalpanik ya de-identified details use karein.'
        )}</small>}
        {error&&<p role="status">{error} {t('Your answer is still here.','Aapka jawaab yahin hai.')}</p>}
        {busy&&<p role="status">{t('Preparing the next step…','Agla step taiyaar ho raha hai…')}</p>}
        <div className="record-actions">
          <button type="submit" className="visit-draft-primary" disabled={busy||question==='description'&&!answer.trim()}>
            {mode==='local'?<ArrowRight size={16}/>:<Sparkles size={16}/>}
            {mode==='local'?t('Continue','Aage badhein'):t('Continue with Gemini','Gemini ke saath aage badhein')}
          </button>
          {mode!=='local'&&(!asked.length||error)&&<button type="button" disabled={busy||question==='description'&&!answer.trim()}
            onClick={()=>void advance('local')}>{t('Continue on this device','Isi device par jaari rakhein')}</button>}
          {asked.length>0&&<button type="button" disabled={busy} onClick={()=>void advance(mode??'gemini',true)}>
            {t('Finish and prepare summary','Interview poora karke summary banaayein')}
          </button>}
        </div>
        {asked.length>0&&<small>{t('Leave an answer blank and continue to skip it.','Sawaal chhodne ke liye jawaab khaali rakhkar aage badhein.')}</small>}
      </form>}
    {(finished||urgent)&&<button className="interview-restart" type="button" onClick={reset}>{t('Start a new interview','Naya interview shuru karein')}</button>}
  </div>
}
