'use client'
import { useEffect, useRef, useState } from 'react'
import { comparisons, rowKey, status, type Report, type Row } from './model'
import { explain, glossarySource } from './glossary'
import './guide.css'
import DoctorAvatar from './DoctorAvatar'
import {defaultAvatarName} from './avatarName'
import {isUrgent} from './emergency'
import {geminiRequest} from './gemini'
import {audioRecordingType,isSilentRecording,microphoneError,preferredRecordingFormat} from './microphone'
import {AudioLines,Mic,Square,Volume2,Sparkles,Pencil,Hand} from 'lucide-react'

type Props = { avatarName: string, onRenameAvatar: (name: string) => void, reports: Report[], lang: string, onNote: (text: string, type: 'Allergy' | 'Condition') => void, onQuestion: (text: string) => void, onDoctor: () => void, onSource: (report: Report, row: Row) => void }
type Draft = { kind: 'Allergy' | 'Condition' | 'Question', text: string }

function localVoice(hi: boolean) {
  return window.speechSynthesis?.getVoices().find(voice =>
    voice.localService && voice.lang.toLowerCase().split(/[-_]/)[0] === (hi ? 'hi' : 'en')
  )
}

export default function Guide({ avatarName, onRenameAvatar, reports, lang, onNote, onQuestion, onDoctor, onSource }: Props) {
  const hi = /^(hi|hinglish)/i.test(lang), t = (a: string, b: string) => hi ? b : a
  const entries = [...reports].reverse().flatMap(r => r.rows.filter(row => row.confirmed).map(row => ({ r, row })))
  const [id, setId] = useState(''), entry = entries.find(e => rowKey(e.r, e.row) === id) || entries[0]
  const [input, setInput] = useState(''), [messages, setMessages] = useState<{speaker:'user'|'avatar',text:string}[]>([]), [draft, setDraft] = useState<Draft | null>(null)
  const [reviewTranscript, setReviewTranscript] = useState(false)
  const [nameInput,setNameInput]=useState<string|null>(null)
  const [greetingWave,setGreetingWave]=useState(1)
  const greeting=t(
    `Hi, I’m ${avatarName}, your AI report guide. How can I help you today?`,
    `Hi, main ${avatarName} hoon, aapka AI report guide. Main aaj aapki kaise madad kar sakti hoon?`
  )
  const [readBack, setReadBack] = useState(false)
  const [speaking,setSpeaking]=useState(false)
  const [speechNotice,setSpeechNotice]=useState<'unavailable'|'failed'|null>(null)
  const [consent, setConsent] = useState(false)
  const [shareTest,setShareTest]=useState(false)
  const [connectionError,setConnectionError]=useState('')
  const [connectionChecked,setConnectionChecked]=useState(false)
  const [busy, setBusy] = useState(false)
  const [micNotice,setMicNotice]=useState('')
  const [mic,setMic]=useState<'idle'|'connecting'|'recording'|'transcribing'>('idle')
  const [emergency, setEmergency] = useState(false)
  const recorder=useRef<MediaRecorder|null>(null)
  const recordingStream=useRef<MediaStream|null>(null)
  const timer=useRef<ReturnType<typeof setTimeout>|undefined>(undefined)
  const capture=useRef(0)
  const voiceRequest=useRef<AbortController|null>(null)
  const chatRequest=useRef<AbortController|null>(null)
  const priorAction=useRef('')
  const transcript=useRef<HTMLDivElement>(null)
  const activeUtterance=useRef<SpeechSynthesisUtterance|null>(null)

  function say(message:string, speak=readBack){
    setMessages(previous=>[...previous,{speaker:'avatar',text:message}])
    if(speak)speakMessage(message)
  }

  function speakMessage(message:string){
    const synthesis=window.speechSynthesis
    const voice=localVoice(hi)
    stopSpeech()
    if(!synthesis||!voice||typeof SpeechSynthesisUtterance==='undefined'){
      setReadBack(false)
      setSpeechNotice('unavailable')
      return
    }
    setSpeechNotice(null)
    const utterance=new SpeechSynthesisUtterance(message)
    utterance.voice=voice
    utterance.lang=voice.lang
    utterance.rate=0.92
    utterance.onstart=()=>{if(activeUtterance.current===utterance)setSpeaking(true)}
    utterance.onend=()=>{
      if(activeUtterance.current!==utterance)return
      activeUtterance.current=null
      setSpeaking(false)
    }
    function playbackFailed(){
      if(activeUtterance.current!==utterance)return
      activeUtterance.current=null
      setSpeaking(false)
      setReadBack(false)
      setSpeechNotice('failed')
    }
    utterance.onerror=playbackFailed
    activeUtterance.current=utterance
    try{synthesis.speak(utterance)}catch{playbackFailed()}
  }
  function playGreeting(){
    setGreetingWave(count=>count+1)
    speakMessage(greeting)
  }
  function releaseMic(){
    clearTimeout(timer.current)
    recordingStream.current?.getTracks().forEach(track=>track.stop())
    recordingStream.current=null
  }
  function cancelVoice(){
    capture.current++
    voiceRequest.current?.abort()
    const audio=recorder.current
    recorder.current=null
    if(audio?.state==='recording')audio.stop()
    releaseMic()
  }
  useEffect(()=>{
    return ()=>{
      cancelVoice()
      chatRequest.current?.abort()
      activeUtterance.current=null
      window.speechSynthesis?.cancel()
    }
  },[])
  useEffect(()=>{
    const synthesis=window.speechSynthesis
    function refreshVoices(){
      if(typeof SpeechSynthesisUtterance!=='undefined'&&localVoice(hi)){
        setSpeechNotice(notice=>notice==='unavailable'?null:notice)
      }
    }
    synthesis?.addEventListener('voiceschanged',refreshVoices)
    refreshVoices()
    return ()=>synthesis?.removeEventListener('voiceschanged',refreshVoices)
  },[hi])
  useEffect(()=>{const log=transcript.current;if(log)log.scrollTop=log.scrollHeight},[messages,busy])
  function stop(){cancelVoice();setMic('idle')}
  function stopSpeech(){
    activeUtterance.current=null
    window.speechSynthesis?.cancel()
    setSpeaking(false)
  }
  function finishRecording(){
    const audio=recorder.current
    if(audio?.state!=='recording')return
    clearTimeout(timer.current)
    setMic('transcribing')
    // Wait for the recorder's final dataavailable event before releasing the microphone.
    audio.stop()
  }

  async function voice(){
    if(!consent||emergency||mic!=='idle'||busy)return
    setMicNotice('')
    if(!window.isSecureContext){
      setMicNotice(t(
        'Microphone access requires HTTPS or localhost. On the computer running LabTalk, open the localhost address printed by the server. On another device, use an HTTPS link.',
        'Microphone ke liye HTTPS ya localhost chahiye. App chalane waale computer par server ka localhost address kholein. Doosre device par HTTPS link use karein.'
      ))
      return
    }
    if(!navigator.mediaDevices?.getUserMedia||typeof MediaRecorder==='undefined'){
      setMicNotice(t('Audio recording is unavailable in this browser. Open the app directly in a browser that supports microphone recording, or type your message.','Is browser mein audio recording available nahi hai. App ko microphone support waale browser mein kholein ya message type karein.'))
      return
    }
    stopSpeech()
    const token=++capture.current
    setMic('connecting')
    try{
      const stream=await navigator.mediaDevices.getUserMedia({audio:true})
      if(token!==capture.current){
        stream.getTracks().forEach(track=>track.stop())
        return
      }
      recordingStream.current=stream
      const preferred=preferredRecordingFormat(format=>MediaRecorder.isTypeSupported?.(format)??false)
      let audio:MediaRecorder
      try{
        audio=new MediaRecorder(stream,{mimeType:preferred,audioBitsPerSecond:64000})
      }catch{
        audio=new MediaRecorder(stream)
      }
      recorder.current=audio
      const chunks:Blob[]=[]
      audio.ondataavailable=event=>{if(event.data.size)chunks.push(event.data)}
      audio.onstop=async()=>{
        if(token!==capture.current)return
        recorder.current=null
        releaseMic()
        if(!chunks.length){
          setMicNotice(t('No audio was captured. Try recording again.','Audio record nahi hua. Dobara try karein.'))
          setMic('idle')
          return
        }
        setMic('transcribing')
        const request=new AbortController()
        voiceRequest.current=request
        try{
          const mime=audioRecordingType(audio.mimeType)||audioRecordingType(chunks[0].type)
          if(!mime)throw new Error(t('This browser produced an unsupported audio format. Try another browser or type your message.','Is browser ka audio format support nahi hai. Doosra browser try karein ya message type karein.'))
          const clip=new Blob(chunks,{type:mime})
          const isSilent=await isSilentRecording(clip)
          if(token!==capture.current)return
          if(isSilent){
            setMicNotice(t('No sound was captured. Check that your microphone is unmuted and try again.','Koi awaaz record nahi hui. Microphone ka mute hataakar dobara try karein.'))
            return
          }
          const result=await geminiRequest<{transcript:string}>('/api/transcribe',clip,mime,request.signal)
          if(token!==capture.current)return
          if(isUrgent(result.transcript)){setMessages(previous=>[...previous,{speaker:'user',text:result.transcript}]);urgent(Boolean(localVoice(hi)));return}
          if(result.transcript){
            setInput(result.transcript)
            setReviewTranscript(true)
          }else setMicNotice(t('No clear speech was recognized. Try recording again or type your message.','Awaaz saaf nahi thi. Dobara record karein ya type karein.'))
        }catch(error){
          if(!request.signal.aborted)setMicNotice(error instanceof Error?error.message:t('Transcription failed. Try again or type your message.','Transcript nahi ban paaya. Dobara try karein ya type karein.'))
        }finally{
          if(token===capture.current){
            voiceRequest.current=null
            setMic('idle')
          }
        }
      }
      audio.onerror=()=>{
        if(token!==capture.current)return
        stop()
        setMicNotice(t('Recording stopped because of a browser error. Try again.','Browser error ke kaaran recording ruk gayi. Dobara try karein.'))
      }
      audio.start()
      if(localVoice(hi)&&typeof SpeechSynthesisUtterance!=='undefined')setReadBack(true)
      setMic('recording')
      timer.current=setTimeout(finishRecording,20000)
    }catch(error){
      if(token===capture.current){
        stop()
        setMicNotice(microphoneError(error,window.self!==window.top,hi))
      }
    }
  }
  const follow = 'Does the earlier follow-up plan still apply?', med = 'Do these results change my current medication plan?'
  function urgent(speak=readBack) { stop(); setDraft(null); setEmergency(true); say(t('Seek urgent local medical help now. Call your local emergency number or ask someone nearby to call.', 'Abhi local emergency number par call karein ya paas kisi ko call karne ko kahein.'),speak) }
  function recap(report:Report){
    const rows=report.rows.filter(row=>row.confirmed)
    const outside=rows.filter(row=>['Above printed range','Below printed range'].includes(status(row)))
    const unclear=rows.filter(row=>status(row)==='Unable to compare')
    const alerts=rows.filter(row=>row.flag)
    const counts=t(
      `${rows.length} confirmed results. ${outside.length} outside their printed ranges. ${unclear.length} could not be compared.`,
      `${rows.length} confirmed results hain. ${outside.length} printed range ke bahar hain. ${unclear.length} ko compare nahi kar sake.`
    )
    const printed=alerts.slice(0,4).map(row=>row.name+' · '+row.flag).join(' / ')
    say([report.date||t('Date unknown','Tareekh maloom nahi'),counts,printed&&t('Lab flags','Lab ke flags')+' · '+printed].filter(Boolean).join('. '))
  }
  function act(action: string, s: string, test='') {
    const requested=test.toLowerCase().trim()
    const entryForAction=(requested&&entries.find(item=>item.row.name.toLowerCase()===requested&&item.r.id===entry?.r.id))
      ||(requested&&entries.find(item=>item.row.name.toLowerCase()===requested))||entry
    if(action==='hello'||action==='thanks'){
      if(action==='hello'){
        setGreetingWave(count=>count+1)
        say(greeting)
      }else say(t('You’re welcome. We can save your next question for the visit.','Koi baat nahi. Visit ke liye agla sawaal save kar sakte hain.'))
      return
    }
    if(action==='prepare'){
      say(t('Start with what you want to ask. Then choose the report values and any allergy or past note you want to show. Doctor View puts those details together.','Pehle apna sawaal likhein. Phir results, allergy aur purane notes chunein. Doctor View mein sab ek jagah milega.'))
      return
    }
    if(action==='explain'&&test&&(!entryForAction||entryForAction.row.name.toLowerCase()!==requested)){
      say(test+' — '+explain(test,lang));return
    }
    if (action === 'urgent') { urgent(); return }
    if (action === 'medication') { say(t('A clinician can review your medication plan with you. Shall we save this question?', 'Dawa ka faisla apne doctor ke saath karein. Yeh sawaal save karein?')); setDraft({ kind: 'Question', text: med }); return }
    if (action === 'allergy' && /no (known )?allerg|koi allergy nahi|allergy nahi/i.test(s)) {
      say(t('Use the explicit “no known allergies” option in History to record that statement.', 'History mein “no known allergies” ka option chunein.')); return
    }
    if (action === 'allergy') { setDraft({ kind: 'Allergy', text: /naam yaad nahi|name unknown|unknown.medicine|forgot.*name|don.t remember.*name/i.test(s) ? 'Patient reports a medicine allergy. Medicine name unknown.' : s }); return }
    if (action === 'history') { setDraft({ kind: 'Condition', text: s }); return }
    if (action === 'question') { setDraft({ kind: 'Question', text: /follow.up|earlier plan/i.test(s) ? follow : s }); return }
    if (action === 'summary') { onDoctor(); return }
    if(action==='report'&&!test&&entryForAction){recap(entryForAction.r);return}
    if (entryForAction) {
      const { r, row } = entryForAction
      if(action==='report'){
        say([row.name+' · '+row.value+' '+row.unit,r.date||t('Date unknown','Tareekh maloom nahi'), t('Printed range','Printed range')+' · '+([row.range,row.rangeUnit].filter(Boolean).join(' ')||t('Unavailable','Nahi di gayi')),status(row),row.flag&&t('Lab flag','Lab ka flag')+' · '+row.flag].filter(Boolean).join('. '));return
      }
      if (action === 'source') { onSource(r, row); return }
      if (action === 'explain') { say(row.name + ' — ' + explain(row.name, lang)); return }
      if (action === 'compare') {
        const pairs = reports.filter(other => other.id !== r.id).flatMap(other => {
          const [first, last] = [r, other].sort((a, b) => a.date.localeCompare(b.date))
          return comparisons(first, last).matches
            .filter(match => (first === r ? match.last : match.current).id === row.id)
            .map(match => ({ first, last, match }))
        })
        if (pairs.length === 1) {
          const { first, last, match } = pairs[0]
          const describe = (report: Report, x: Row) => [report.date || t('Date unknown', 'Tareekh maloom nahi'), x.name, x.value, x.unit, t('printed range', 'printed range'), x.range || t('unavailable', 'nahi di gayi'), x.rangeUnit, x.flag].filter(Boolean).join(' · ')
          say(describe(first, match.last) + ' → ' + describe(last, match.current) + '. ' + t('Difference', 'Fark') + ' ' + (match.delta > 0 ? '+' : '') + match.delta + ' ' + row.unit + '.')
          return
        }
        say(t('Choose two clearly matching confirmed entries in the comparison view.', 'Comparison mein do matching confirmed entries chunein.')); return
      }
    }
    say(t('Choose a result to explain, draft a note, or prepare a question below.', 'Neeche result, note ya doctor ke liye sawaal chunein.'))
  }
  async function checkConnection(){
    if(busy||!consent)return
    setConnectionChecked(false)
    setConnectionError('')
    setBusy(true)
    const request=new AbortController()
    chatRequest.current=request
    try{
      await geminiRequest('/api/guide',JSON.stringify({message:'Hello'}),'application/json',request.signal)
      if(!request.signal.aborted)setConnectionChecked(true)
    }catch(error){
      if(!request.signal.aborted)setConnectionError(error instanceof Error?error.message:'Gemini is unavailable.')
    }finally{
      if(!request.signal.aborted)setBusy(false)
    }
  }

  async function send() {
    const s = input.trim(); if (!s || busy || emergency) return
    setInput(''); setReviewTranscript(false); setDraft(null); setMessages(m => [...m, {speaker:'user',text:s}])
    if (isUrgent(s)) { urgent(); return }
    const simpleGreeting=s.trim().toLowerCase().replace(/[!.?,]+$/,'').replace(/\s+/g,' ')
    const greetingTarget=simpleGreeting.replace(/^(?:hi|hello|hey|namaste)[, ]*/, '')
    const isGreeting=/^(?:hi|hello|hey|namaste)(?:[, ]|$)/i.test(simpleGreeting)&&['','doctor','doc','saathi',avatarName.toLowerCase()].includes(greetingTarget)
    let action = /tablet|dose|dosage|medicine should|treatment|diagnos|kaunsi dawa/i.test(s) ? 'medication' : /allerg/i.test(s) ? 'allergy' : /follow.up|question|sawaal/i.test(s) ? 'question' : /doctor told|history|doctor ne/i.test(s) ? 'history' : /source|where/i.test(s) ? 'source' : /compare|last time/i.test(s) ? 'compare' : /report|range|result|reading/i.test(s)&&!/explain|what is|matlab/i.test(s) ? 'report' : /summary/i.test(s) ? 'summary' : /explain|what is|matlab/i.test(s) ? 'explain' : isGreeting ? 'hello' : 'help'
    // Local safeguards and saving commands take priority over model routing.
    const localOnly=['urgent','medication','allergy','history','question','summary','hello'].includes(action)
    const explicitTest=entries.find(item=>s.toLowerCase().includes(item.row.name.toLowerCase()))?.row.name
    let test=explicitTest||''
    if(consent&&!localOnly){
      setBusy(true)
      const request=new AbortController()
      chatRequest.current=request
      try{
        const result=await geminiRequest<{action:string,test:string}>('/api/guide',JSON.stringify({
          message:s, previous:priorAction.current,test:shareTest?entry?.row.name:undefined
        }),'application/json',request.signal)
        if(request.signal.aborted)return
        setConnectionError('')
        setConnectionChecked(true)
        if(result.action!=='help'||action==='help')action=result.action
        test=explicitTest||result.test
      }catch(error){
        if(request.signal.aborted)return
        setConnectionError(error instanceof Error?error.message:'Gemini is unavailable.')
        setConnectionChecked(false)
      }finally{if(!request.signal.aborted)setBusy(false)}
    }
    priorAction.current=action
    act(action,s,test)
  }
  return <section className="guide-panel">
    <aside className="guide-stage">
      <div className="guide-identity">
        <div className="guide-name-row">
          <span className="guide-name">{avatarName}</span>
          <button type="button" className="rename-avatar" onClick={()=>setNameInput(avatarName)}><Pencil size={14}/> {t('Rename','Naam badlein')}</button>
        </div>
        <span>AI report guide</span>
      </div>
      {nameInput!==null&&<form className="avatar-name-form" onSubmit={event=>{
        event.preventDefault()
        onRenameAvatar(nameInput)
        setNameInput(null)
      }}>
        <label>{t('Assistant name','Assistant ka naam')}
          <input autoFocus maxLength={64} value={nameInput} onChange={event=>setNameInput(event.target.value)} placeholder={defaultAvatarName}/>
        </label>
        <div>
          <button type="submit">{t('Save name','Naam save karein')}</button>
          <button type="button" onClick={()=>{onRenameAvatar(defaultAvatarName);setNameInput(null)}}>{t('Reset','Reset karein')}</button>
          <button type="button" onClick={()=>setNameInput(null)}>{t('Cancel','Radd karein')}</button>
        </div>
      </form>}
      <DoctorAvatar wave={emergency?0:greetingWave} mood={speaking?'speaking':mic==='recording'?'listening':busy||mic==='transcribing'?'thinking':'idle'}/>
      <div className="voice-state" role="status"><AudioLines size={16}/> {speaking?t('Speaking','Bol raha hai'):mic==='recording'?t('Microphone active','Microphone chalu hai'):mic==='connecting'?t('Waiting for microphone permission','Microphone permission ka intezaar'):mic==='transcribing'?t('Transcribing','Transcript ban raha hai'):busy?t('Thinking','Soch raha hai'):t('Ready to chat','Chat ke liye taiyaar')}</div>
      <div className="voice-actions">
        {!emergency&&<button type="button" disabled={mic!=='idle'||busy} onClick={speaking?stopSpeech:playGreeting}>
          {speaking?<Square size={14}/>:<Hand size={17}/>} {speaking?t('Stop audio','Audio rokein'):t('Play greeting','Greeting sunein')}
        </button>}
        <button type="button" aria-pressed={readBack} onClick={()=>{setReadBack(!readBack);if(readBack)stopSpeech();else if(!emergency&&mic==='idle')playGreeting()}}>
          <Volume2 size={17}/> {readBack?t('Mute voice','Awaaz band karein'):t('Enable voice','Awaaz chalu karein')}
        </button>
        {!emergency&&consent&&mic==='idle'&&<button type="button" disabled={busy} onClick={()=>void voice()}>
          <Mic size={17}/> {micNotice?t('Retry microphone','Microphone dobara try karein'):t('Start microphone','Microphone shuru karein')}
        </button>}
        {mic==='recording'&&<button type="button" onClick={finishRecording}><Square size={14}/> {t('Stop and transcribe','Rokein aur transcript banaayein')}</button>}
        {mic!=='idle'&&<button type="button" onClick={stop}>{t('Cancel microphone','Microphone radd karein')}</button>}
      </div>
      {(speechNotice||(micNotice&&!emergency))&&<div className="guide-notices">
        {speechNotice&&<p className="guide-notice" role="status">{speechNotice==='unavailable'
          ?t('No on-device voice is available for this language. You can read replies in the chat.','Is bhasha ke liye device par voice nahi mili. Jawaab chat mein padhein.')
          :t('Voice playback failed. You can read replies in the chat.','Awaaz nahi chal paayi. Jawaab chat mein padhein.')}</p>}
        {micNotice&&!emergency&&<p className="guide-notice" role="status">{micNotice}</p>}
      </div>}
    </aside>
    <div className="guide-conversation">
    <header><div><h2>{t(`Talk to ${avatarName}`,`${avatarName} se baat karein`)}</h2><small>AI report guide · {consent&&!connectionError?'Gemini enabled':t('Guided mode','Guided mode')}</small></div><Sparkles size={20}/></header>
    {connectionError&&<p role="status" className="guide-connection">{connectionError} {t('You can continue in guided mode.','Aap guided mode mein baat jaari rakh sakte hain.')}</p>}
    <div className="guide-log" ref={transcript} role="log" aria-live="polite">
      <p>{greeting}</p>
      {messages.map((message,i)=><p key={i} className={message.speaker==='user'?'chat-user':''}>{(message.speaker==='user'?'You':avatarName)+' · '+message.text}</p>)}
      {busy&&<p role="status">{t(`${avatarName} is thinking…`,`${avatarName} soch raha hai…`)}</p>}
    </div>
    {emergency ? <strong role="alert">{t('Please contact urgent local medical help now.', 'Abhi emergency help lein.')}</strong> : <>
      {entries.length > 0 && <label>{t('Selected result', 'Result chunein')}<select value={rowKey(entry.r, entry.row)} onChange={e => setId(e.target.value)}>{entries.map(({ r, row }) =>
        <option key={r.id + row.id} value={rowKey(r, row)}>{row.name} · {r.date || 'Date unknown'} · {row.value} {row.unit}</option>)}</select>
      </label>}
      <div className="guide-options">{entry && <>
        <button onClick={() => recap(entry.r)}>{t('Review report', 'Report dekhein')}</button>
        <button onClick={() => act('explain', '')}>{t('Explain test', 'Test samjhein')}</button>
        <button onClick={() => act('source', '')}>{t('Show source', 'Source dekhein')}</button>
        <button onClick={() => act('compare', '')}>{t('Compare results', 'Results compare karein')}</button>
      </>}
        <button onClick={() => act('allergy', 'unknown medicine')}>{t('Unknown-medicine allergy', 'Dawa ki allergy, naam yaad nahi')}</button>
        <button onClick={() => act('history', input)}>{t('Draft history note', 'History note likhein')}</button>
        <button onClick={() => act('question', follow)}>{t('Ask about earlier follow-up', 'Pichhle follow-up ka sawaal')}</button>
        <button onClick={onDoctor}>Doctor View</button>
      </div>
      {draft && <div className="guide-draft">
        <label>{draft.kind} · {t('Review draft', 'Draft check karein')}<textarea value={draft.text} onChange={e => setDraft({ ...draft, text: e.target.value })} />
        </label>
        <button disabled={!draft.text.trim()} onClick={() => { if (draft.kind === 'Question') onQuestion(draft.text.trim()); else onNote(draft.text.trim(), draft.kind); setDraft(null); say(t('Saved for your visit.', 'Visit ke liye save ho gaya.')) }}>{t('Confirm and save', 'Confirm karke save karein')}</button> <button onClick={() => setDraft(null)}>{t('Discard', 'Hataayein')}</button>
      </div>}
      <form onSubmit={e => { e.preventDefault(); void send() }}>
        <label>{t('Your message', 'Aapka message')}<input maxLength={2000} value={input} aria-describedby={reviewTranscript?'guide-transcript-hint':undefined} onChange={e => {setInput(e.target.value);if(!e.target.value.trim())setReviewTranscript(false)}} placeholder={t(`Ask ${avatarName}…`, `${avatarName} se poochhein…`)} />
        </label>
        <button disabled={busy || !input.trim()}>{busy ? '…' : t('Send', 'Bhejein')}</button>
      </form>
      {reviewTranscript&&<small id="guide-transcript-hint" role="status">{t('Check your transcript, then press Send.','Transcript padhein, phir Bhejein dabayein.')}</small>}
      <details className="guide-consent" open>
        <summary>{t('Gemini chat and microphone','Gemini chat aur microphone')}</summary>
        <p>{t('Google Gemini receives your submitted message. Audio goes to Gemini when you tap Stop and transcribe or reach the 20-second limit. Cancel discards the recording. Use fictional or redacted details for this demo. Spoken replies use an available on-device voice.','Google Gemini ko bheja hua message milta hai. Stop karne par ya 20 second poore hone par audio Gemini ko jaata hai. Cancel karne par recording hata di jaati hai. Demo mein kalpanik ya redacted jaankari dein.')}</p>
        <label><input type="checkbox" checked={consent} onChange={e=>{setConsent(e.target.checked);setMicNotice('');setConnectionError('');setConnectionChecked(false);stop();if(!e.target.checked){chatRequest.current?.abort();setBusy(false)}}}/> {t('Allow Google Gemini for this conversation','Is chat mein Google Gemini allow karein')}</label>
        {consent&&<div className="guide-connection-controls">
          <button type="button" disabled={busy} onClick={()=>void checkConnection()}>{t('Check Gemini connection','Gemini connection check karein')}</button>
          {connectionChecked&&<span role="status">{t('Gemini connected','Gemini connect ho gaya')}</span>}
        </div>}
        {consent&&entry&&<label><input type="checkbox" checked={shareTest} onChange={e=>setShareTest(e.target.checked)}/> {t('Send the selected test name for context','Context ke liye chuna hua test naam bhejein')}</label>}
      </details>
    </>}
    <small>
      <a href={glossarySource} target="_blank" rel="noreferrer">CBC glossary · MedlinePlus ↗</a>
    </small>
    </div>
  </section>
}
