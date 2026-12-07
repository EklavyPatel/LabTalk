import {test} from 'node:test'
import assert from 'node:assert/strict'
import {parseLines} from '../app/extraction.ts'
import {status} from '../app/model.ts'

test('extracts printed fields and literal alert, retains line provenance and requires confirmation',()=>{
  const text='Hemoglobin | 7.0 | g/dL | 12.0 - 15.5 | CRITICAL: Contact ordering clinician.'
  const {rows,date}=parseLines([{page:1,text:'Report date: 2026-04-10'},{page:2,text}])
  const row=rows[0]
  assert.equal(date,'2026-04-10')
  assert.equal(row.value,'7.0')
  assert.equal(row.flag,'CRITICAL: Contact ordering clinician.')
  assert.equal(row.source,text)
  assert.equal(row.page,2)
  assert.equal(row.confirmed,false)
})

test('uncertain unstructured suffixes cannot turn a conditional range into a valid comparison',()=>{
  for(const text of ['Hemoglobin 11.5 g/dL 10-15 male 9-12 female','Hemoglobin 11.5 g/dL 10-15 mg/L']){
    const row=parseLines([{page:1,text}]).rows[0]
    assert.equal(status({...row,confirmed:true}),'Unable to compare')
    assert.equal(row.source,text)
  }
})
