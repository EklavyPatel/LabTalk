import test from 'node:test'
import assert from 'node:assert/strict'
import {prepareUpload, scanWithGemini} from '../app/gemini.ts'

test('recognizes a PDF by its bytes and preserves its contents', async () => {
  const file = new File(['%PDF-1.7\nfictional report'], 'report.bin')
  const prepared = await prepareUpload(file)
  assert.equal(prepared.type, 'application/pdf')
  assert.equal(prepared.name, file.name)
  assert.equal(await prepared.text(), await file.text())
})

test('rejects an unreadable upload labeled as a PDF', async () => {
  const invalid = new File(['unreadable'], 'report.pdf', {type: 'application/pdf'})
  await assert.rejects(prepareUpload(invalid), /Unsupported file/)
})

test('Gemini scan results require review, even if the response claims confirmation', async t => {
  const file = new File(['%PDF-1.7'], 'sample.pdf', {type: 'application/pdf'})
  const signal = new AbortController().signal
  const row = {id: 'upstream', name: 'MCV', value: '83', confirmed: true}
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(url, '/api/scan')
    assert.equal(options.body, file)
    assert.equal(options.signal, signal)
    return Response.json({date: '2026-04-10', rows: [row, row]})
  })
  const result = await scanWithGemini(file, signal)
  assert.equal(result.date, '2026-04-10')
  assert.deepEqual(result.rows.map(r => r.confirmed), [false, false])
  assert.notEqual(result.rows[0].id, row.id)
  assert.notEqual(result.rows[0].id, result.rows[1].id)
})

test('an unavailable scan surfaces the server message', async t => {
  t.mock.method(globalThis, 'fetch', async () =>
    Response.json({error: 'Try again in a minute.'}, {status: 429}))
  await assert.rejects(scanWithGemini(new File([], 'example.pdf'), new AbortController().signal),
    /Try again in a minute/)
})
