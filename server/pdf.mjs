import {execFile} from 'node:child_process'
import {mkdtemp, readFile, rm} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {fileURLToPath} from 'node:url'

const renderer = fileURLToPath(new URL('./render-pdf.js', import.meta.url))

export async function renderPdf(sections) {
  const directory = await mkdtemp(join(tmpdir(), 'labtalk-pdf-'))
  const output = join(directory, 'summary.pdf')
  try {
    await new Promise((resolve, reject) => {
      const child = execFile('gjs', [renderer, output], {timeout: 15000}, error => {
        if (error) reject(new Error('PDF renderer unavailable', {cause: error}))
        else resolve()
      })
      child.stdin.on('error', () => {})
      child.stdin.end(JSON.stringify(sections) + '\n')
    })
    const bytes = await readFile(output)
    if (bytes.subarray(0, 5).toString() !== '%PDF-') throw new Error('PDF renderer unavailable')
    return bytes
  } finally {
    await rm(directory, {recursive:true, force:true})
  }
}
