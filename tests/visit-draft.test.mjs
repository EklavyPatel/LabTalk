import test from 'node:test'
import assert from 'node:assert/strict'
import {checkVisitPlan,emptySymptoms,remainingFollowUps,symptomSummary,visitSources,visitTrends} from '../app/visitDraft.ts'
import {deleteReport,rowKey,sampleCase} from '../app/model.ts'
import {isUrgent} from '../app/emergency.ts'

test('visit draft uses only confirmed selected records and keeps printed flags in suggestions',()=>{
  const data=sampleCase()
  const [past,current]=data.reports
  current.rows.at(-1).confirmed=false
  const sources=visitSources(data,[current],[])
  assert.equal(sources.notes.length,0)
  assert.equal(sources.results.length,5)
  assert.equal(sources.results[0].flag,'Low')
  assert.equal(sources.results[0].range,'12.0–15.5')
  assert.deepEqual(checkVisitPlan({results:[rowKey(past,past.rows[0]),'invented'],notes:['invented']},sources),{
    results:[rowKey(current,current.rows[0])],notes:[],question:''
  })
})

test('symptom drafts preserve patient words, prioritize entered details and reject invented or partial quotes',()=>{
  const labels={description:'Symptoms',onset:'Started',pattern:'Pattern',impact:'Impact',tried:'Tried'}
  const input={...emptySymptoms,description:'Started on Monday. No pain when walking. Tired at work.',pattern:'Mostly in the evening.'}
  const draft=symptomSummary(input,{symptoms:[
    {section:'onset',quote:'Started on Monday.'},
    {section:'pattern',quote:'More frequent every day'},
    {section:'impact',quote:'pain when walking.'},
    {section:'tried',quote:'Took a tablet'}
  ]},labels)
  assert.equal(draft,'Symptoms · Started on Monday. No pain when walking. Tired at work.\nStarted · Started on Monday.\nPattern · Mostly in the evening.')
  assert.equal(isUrgent('I cannot breathe'),true)
})

test('visit trends require selected matching values and disappear when a report is deleted',()=>{
  const data=sampleCase()
  const [past,current]=data.reports
  data.visitComparison=[past.id,current.id]
  assert.equal(visitTrends(data)[0].delta,-0.3)
  assert.equal(visitTrends({...data,selected:[rowKey(current,current.rows[0])]}).length,0)
  const remaining=deleteReport(data,past.id)
  assert.equal(remaining.visitComparison,undefined)
  assert.equal(visitTrends(remaining).length,0)
})

test('interviews exclude previously asked topics and end at four follow-ups',()=>{
  assert.deepEqual(remainingFollowUps(['description','details','impact']),['onset','pattern','tried'])
  assert.deepEqual(remainingFollowUps(['description','details','impact','onset','tried']),[])
})
