import {useState} from 'react'
import {emptyCase,rowKey,type CaseData} from './model'
import {sharedRecords} from './doctorSelection'

export default function TelegramPair({data}:{data:CaseData}) {
  const [code,setCode]=useState('')
  const [picked,setPicked]=useState<string[]>([])
  const [preview,setPreview]=useState<ReturnType<typeof sharedRecords>|null>(null)
  const [busy,setBusy]=useState(false)
  const [message,setMessage]=useState('')
  function option(id:string,label:string) {
    return <label className="record-check" key={id}><input type="checkbox" checked={picked.includes(id)}
      onChange={e=>setPicked(e.target.checked?[...picked,id]:picked.filter(k=>k!==id))}/>{label}</label>
  }
  function review(){
    const reports=data.reports.filter(r=>picked.includes('report/'+r.id))
    const items=data.items.filter(i=>picked.includes('item/'+i.id)).map(i=>({...i,include:true}))
    for (const r of data.reports) if (picked.includes('note/'+r.id)&&r.pastSuggestion) {
      items.push({...r.pastSuggestion,type:'Clinician note',include:true,id:'note/'+r.id})
    }
    const selected=reports.flatMap(r=>r.rows.filter(x=>x.confirmed).map(x=>rowKey(r,x)))
    setPreview(sharedRecords({...emptyCase(),reports,items,selected,noAllergies:data.noAllergies&&picked.includes('allergy-state')}))
    setMessage('')
  }
  async function share(){
    if(!preview||busy)return
    setBusy(true)
    try{
      const response=await fetch('/api/telegram/pair',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({code:code.trim(),records:preview})})
      if(!response.ok)throw new Error(response.status===429?'Too many attempts. Try again in 10 minutes.':response.status===413?'Selection too large. Choose fewer records.':'Pairing unavailable. Check the code or start a new visit.')
      setPreview(null);setPicked([]);setCode('');setMessage('Selection shared. Tap Continue in your private chat.')
    }catch(e){setMessage(e instanceof Error?e.message:'Could not connect. Try again.')}
    finally{setBusy(false)}
  }
  return <details className="no-record-print"><summary>Share records with Telegram</summary>
    <p>Start /visit in your private Telegram chat and select “Use my web records”. Enter only a code from your own chat. Confirming sends the selection below to the visit service for a preview in that chat. “Send my PDF” delivers the file. Delivered messages and files stay in Telegram.</p>
    {!preview?<><label>Pairing code <input autoComplete="off" value={code} maxLength={10} onChange={e=>setCode(e.target.value.toUpperCase())}/></label>
    <fieldset><legend>Choose what to share</legend>
    {data.reports.map(r=><div key={r.id}>{r.rows.some(x=>x.confirmed)&&option('report/'+r.id,r.name+' · '+(r.date||'Date unknown')+' · confirmed rows')}
      {r.pastSuggestion&&option('note/'+r.id,r.pastSuggestion.text+' · '+r.pastSuggestion.source)}</div>)}
    {data.items.map(i=>option('item/'+i.id,i.text+' · '+i.source))}
    {data.noAllergies&&option('allergy-state','Patient explicitly reports no known allergies')}
    </fieldset><button disabled={!/^[A-F0-9]{10}$/.test(code)||!picked.length} onClick={review}>Preview selection</button></>:
    <><h4>Only these details will be shared</h4>
    {Object.entries(preview).map(([key,entries])=>Array.isArray(entries)&&entries.length?<div key={key}><strong>{key}</strong><ul>{entries.map((s,i)=><li key={i}>{s}</li>)}</ul></div>:null)}
    {preview.noAllergies&&<p>Patient explicitly reports no known allergies</p>}
    <button disabled={busy} onClick={()=>setPreview(null)}>Edit selection</button> <button disabled={busy} onClick={share}>Confirm and share selection</button></>}
    <p role="status">{message}</p></details>
}
