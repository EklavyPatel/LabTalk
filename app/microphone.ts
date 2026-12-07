const recordingFormats=['audio/webm;codecs=opus','audio/ogg;codecs=opus','audio/mp4'] as const

export function preferredRecordingFormat(supports:(format:string)=>boolean) {
  return recordingFormats.find(supports)
}

export function audioRecordingType(type:string) {
  const mime=type.toLowerCase().split(';')[0].trim()
  // Some recorders label an audio-only WebM or MP4 stream as a video container.
  if(mime==='video/webm')return 'audio/webm'
  if(mime==='video/mp4')return 'audio/mp4'
  return ['audio/webm','audio/ogg','audio/mp4','audio/m4a','audio/wav'].includes(mime)?mime:''
}

export function microphoneError(error:unknown,embedded:boolean,hinglish:boolean) {
  const t=(english:string,hi:string)=>hinglish?hi:english
  const name=error instanceof Error?error.name:''
  switch(name){
    case 'NotAllowedError':
    case 'SecurityError':
      return embedded
        ?t('Microphone access was blocked in this embedded page. Open LabTalk in its own browser tab and try again.','Is embedded page mein microphone blocked hai. LabTalk ko alag tab mein kholkar dobara try karein.')
        :t('Microphone access was blocked. Open the site controls beside the address bar, set Microphone to Allow, then try again. If it is already allowed, check your device’s microphone privacy settings.','Microphone blocked hai. Address bar ke paas site controls mein Microphone ko Allow karein, phir try karein. Agar pehle se Allow hai, device ki privacy settings check karein.')
    case 'NotFoundError':
    case 'DevicesNotFoundError':
      return t('No microphone was found. Connect or enable a microphone, then try again.','Microphone nahi mila. Microphone connect ya enable karke dobara try karein.')
    case 'NotReadableError':
    case 'AbortError':
    case 'TrackStartError':
      return t('The browser could not start the microphone. Check your device’s microphone settings and close other apps using it, then try again.','Microphone shuru nahi hua. Device ki microphone settings check karein aur ise istemaal karne waale apps band karke dobara try karein.')
    default:
      return t('The browser could not start recording. Try again or type your message.','Browser recording shuru nahi kar saka. Dobara try karein ya message type karein.')
  }
}

export function hasAudioSignal(buffer:Pick<AudioBuffer,'numberOfChannels'|'getChannelData'>) {
  for(let channel=0;channel<buffer.numberOfChannels;channel++){
    const samples=buffer.getChannelData(channel)
    if(samples.some(amplitude=>Math.abs(amplitude)>0.002))return true
  }
  return false
}

export async function isSilentRecording(blob:Blob) {
  if(typeof AudioContext==='undefined')return false
  let context:AudioContext|undefined
  try{
    context=new AudioContext()
    const decoded=await context.decodeAudioData(await blob.arrayBuffer())
    return !hasAudioSignal(decoded)
  }catch{
    // Recording support and local decoder support can differ.
    return false
  }finally{
    if(context)await context.close().catch(()=>{})
  }
}
