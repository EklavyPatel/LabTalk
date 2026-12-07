import {useEffect,useRef,useState,type PointerEvent} from 'react'

type Mood = 'idle'|'speaking'|'listening'|'thinking'

export default function DoctorAvatar({mood='idle',compact=false,wave=0,followPointer=false}:{mood?:Mood,compact?:boolean,wave?:number,followPointer?:boolean}){
  const frame=useRef<HTMLIFrameElement>(null)
  const pointer=useRef<{x:number,y:number}|null>(null)
  const pendingLook=useRef<number|null>(null)
  const [state,setState]=useState<'loading'|'ready'|'unavailable'>('loading')

  useEffect(()=>{
    function handleMessage(event:MessageEvent){
      if(event.origin!==window.location.origin||event.source!==frame.current?.contentWindow||event.data?.type!=='saathi-avatar')return
      if(event.data.state==='ready'||event.data.state==='unavailable')setState(event.data.state)
    }
    window.addEventListener('message',handleMessage)
    return ()=>window.removeEventListener('message',handleMessage)
  },[])
  useEffect(()=>{
    if(state==='ready')frame.current?.contentWindow?.postMessage({type:'saathi-pose',mood},window.location.origin)
  },[mood,state])

  useEffect(()=>{
    if(state==='ready'&&wave>0)frame.current?.contentWindow?.postMessage({type:'saathi-wave'},window.location.origin)
  },[wave,state])

  useEffect(()=>{
    if(state==='ready'&&followPointer)sendLook()
  },[state,followPointer])

  useEffect(()=>()=>{if(pendingLook.current!==null)cancelAnimationFrame(pendingLook.current)},[])

  function sendLook(){
    frame.current?.contentWindow?.postMessage({type:'saathi-look',target:pointer.current},window.location.origin)
  }
  function trackPointer(event:PointerEvent<HTMLDivElement>){
    if(event.pointerType==='touch'||matchMedia('(prefers-reduced-motion: reduce)').matches)return
    const bounds=event.currentTarget.getBoundingClientRect()
    if(!bounds.width||!bounds.height)return
    pointer.current={
      x:(event.clientX-bounds.left)/bounds.width,
      y:(event.clientY-bounds.top)/bounds.height
    }
    if(state==='ready'&&pendingLook.current===null){
      pendingLook.current=requestAnimationFrame(()=>{
        pendingLook.current=null
        sendLook()
      })
    }
  }
  function resetLook(){
    pointer.current=null
    if(state==='ready')sendLook()
  }

  return <div className={'avatar-stage realistic-stage '+(compact?'avatar-compact':'')} data-avatar-state={state} aria-hidden="true"
    onPointerMove={followPointer?trackPointer:undefined} onPointerLeave={followPointer?resetLook:undefined}
    onPointerCancel={followPointer?resetLook:undefined}>
    <div className="avatar-orbit"/><div className="avatar-plinth"/>
    {state!=='ready'&&<img className="avatar-preview" src="/avatar/doctor-preview.webp" alt=""/>}
    {state!=='unavailable'&&<iframe ref={frame} title="Animated AI guide" loading={followPointer?'lazy':'eager'} src="/avatar/stage.html" tabIndex={-1} className={state==='ready'?'avatar-frame ready':'avatar-frame'} onError={()=>setState('unavailable')}/>}
  </div>
}
