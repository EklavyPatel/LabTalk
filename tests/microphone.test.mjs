import test from 'node:test'
import assert from 'node:assert/strict'
import {audioRecordingType,hasAudioSignal,microphoneError,preferredRecordingFormat} from '../app/microphone.ts'

test('chooses a browser-supported recorder format and normalizes the actual audio-only container',()=>{
  assert.equal(preferredRecordingFormat(type=>type==='audio/mp4'),'audio/mp4')
  assert.equal(preferredRecordingFormat(()=>false),undefined)
  assert.equal(audioRecordingType('audio/webm;codecs=opus'),'audio/webm')
  assert.equal(audioRecordingType('video/mp4;codecs=mp4a.40.2'),'audio/mp4')
  assert.equal(audioRecordingType('application/octet-stream'),'')
})

test('permission errors offer site-specific recovery, separate from microphone hardware errors',()=>{
  assert.match(microphoneError(new DOMException('denied','NotAllowedError'),false,false),/site controls/)
  assert.match(microphoneError(new DOMException('denied','NotAllowedError'),true,false),/own browser tab/)
  assert.match(microphoneError(new DOMException('missing','NotFoundError'),false,false),/No microphone was found/)
  assert.match(microphoneError(new DOMException('busy','NotReadableError'),false,false),/other apps/)
})


test('silence is detected without rejecting an audio signal',()=>{
  const audio=samples=>({numberOfChannels:1,getChannelData:()=>new Float32Array(samples)})
  assert.equal(hasAudioSignal(audio([0,0,-0.001])),false)
  assert.equal(hasAudioSignal(audio([0,-0.03,0.01])),true)
})
