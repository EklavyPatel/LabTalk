import { newId, type Row } from './model.ts'

export async function geminiRequest<T>(path:string, body:BodyInit, type:string, signal?:AbortSignal):Promise<T> {
  const response = await fetch(path, {method:'POST', body, headers:{'Content-Type':type}, signal})
  const data = await response.json().catch(() => null)
  if (!response.ok || !data) throw new Error(data?.error || 'Gemini is unavailable. You can continue locally.')
  return data as T
}

export async function prepareUpload(file:File) {
  const head = new Uint8Array(await file.slice(0,32).arrayBuffer())
  const signature = new TextDecoder().decode(head)
  let type = ''
  if (signature.startsWith('%PDF-')) type = 'application/pdf'
  else if (head[0]===0xff && head[1]===0xd8 && head[2]===0xff) type = 'image/jpeg'
  else if (head[0]===0x89 && signature.slice(1,4)==='PNG') type = 'image/png'
  else if (signature.startsWith('RIFF') && signature.slice(8,12)==='WEBP') type = 'image/webp'
  else if (signature.slice(4,8)==='ftyp' && /hei[cx]|hev[cx]/.test(signature.slice(8))) type = 'image/heic'
  else if (signature.slice(4,8)==='ftyp' && /mif1|msf1/.test(signature.slice(8))) type = 'image/heif'
  if (type) return new File([file],file.name,{type})

  const candidate = file.type.startsWith('image/') || /\.(gif|bmp|avif|tiff?|jpe?g|png|webp)$/i.test(file.name)
  if (!candidate) throw new Error('Unsupported file. Choose a PDF or report photo, or add a manual row.')
  try {
    const image = await createImageBitmap(file)
    try {
      const canvas = document.createElement('canvas')
      const scale = Math.min(1, 3000 / Math.max(image.width,image.height))
      canvas.width = Math.max(1,Math.round(image.width*scale))
      canvas.height = Math.max(1,Math.round(image.height*scale))
      const ctx = canvas.getContext('2d')
      if (!ctx) throw new Error()
      ctx.fillStyle='white'
      ctx.fillRect(0,0,canvas.width,canvas.height)
      ctx.drawImage(image,0,0,canvas.width,canvas.height)
      const snapshot = await new Promise<Blob|null>(resolve=>canvas.toBlob(resolve,'image/jpeg',0.94))
      if (!snapshot) throw new Error()
      return new File([snapshot],file.name,{type:'image/jpeg'})
    } finally { image.close() }
  } catch {
    throw new Error('This photo could not be decoded. Try a screenshot, a PDF export or manual entry.')
  }
}

export async function scanWithGemini(file:File,signal:AbortSignal) {
  const result = await geminiRequest<{date:string,rows:Omit<Row,'id'|'confirmed'>[]}>('/api/scan',file,file.type,signal)
  return {date:result.date,rows:result.rows.map(row=>({...row,id:newId(),confirmed:false}))}
}
