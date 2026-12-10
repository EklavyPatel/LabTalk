import {test} from 'node:test'
import assert from 'node:assert/strict'
import {clearDevice,comparisons,defaultReportPair,deleteReport,emptyCase,loadDevice,rowKey,sampleCase,sampleReports,saveDevice,saveNote,status} from '../app/model.ts'

const row={id:'r',name:'MCV',value:'10',unit:'fL',range:'8–10',source:'Manually entered',confirmed:true,flag:''}
test('one-sided strict and inclusive bounds and closed bounded ranges',()=>{
  for(const [range,expected] of [['< 10','Above'],['≤ 10','Within'],['<=10','Within'],['> 10','Below'],['≥ 10','Within'],['>= 10','Within'],['8–10','Within'],['10-12','Within'],['10 to 12 fL','Within'],['11–12','Below'],['8–9','Above']]){
    assert.equal(status({...row,range}),expected+' printed range')
  }
})
test('missing, ambiguous or contradictory data cannot be compared',()=>{
  for(const edit of [{range:''},{range:'8-10 or 9-11'},{range:'10-8'},{range:'8–10 mg/dL'},{rangeUnit:'mL'},{unit:''},{value:'1O'},{value:'10.'},{confirmed:false}]){
    assert.equal(status({...row,...edit}),'Unable to compare')
  }
})
test('comparison requires a unique equivalent name, unit and confirmed numeric data',()=>{
  const last={id:'a',date:'2025-01-01',name:'CBC',rows:[row]}
  const current={...last,id:'b',date:'2025-03-01',rows:[{...row,name:'Mean corpuscular volume',value:'8.5'}]}
  assert.equal(comparisons(last,current).matches[0].delta,-1.5)
  for(const edits of [{unit:'mL'},{confirmed:false},{value:'unreadable'},{name:'MCH'}])assert.equal(comparisons(last,{...current,rows:[{...current.rows[0],...edits}]}).matches.length,0)
  assert.equal(comparisons({...last,rows:[row,{...row,id:'other'}]},current).matches.length,0)
})
test('allergy draft stays outside history until explicitly committed and replaces reported no-known state',()=>{
  const original={...emptyCase(),noAllergies:true}
  const text='Patient reports a medicine allergy. Medicine name unknown.'
  assert.deepEqual(original.items,[])
  const committed=saveNote(original,text,'Allergy')
  assert.equal(original.items.length,0)
  assert.equal(committed.items[0].text,text)
  assert.equal(committed.items[0].source,'Patient recollection')
  assert.equal(committed.noAllergies,false)
})
test('temporary history, opt-in reload, fictional isolation and durable deletion',()=>{
  const map=new Map()
  const store={getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v),removeItem:k=>map.delete(k)}
  const report={id:'real',date:'',name:'Manual results',rows:[row,{...row,id:'unchecked',confirmed:false}]}
  let d={...emptyCase(),reports:[report],selected:[rowKey(report,row)],reason:'My visit'}
  assert.equal(loadDevice(store),null)
  saveDevice(d,store)
  assert.equal(loadDevice(store).reports[0].rows.length,1)
  saveDevice(sampleCase(),store)
  assert.equal(loadDevice(store).reports[0].id,'real')
  d=deleteReport(d,'real')
  assert.deepEqual(d.selected,[])
  saveDevice(d,store)
  assert.deepEqual(loadDevice(store).reports,[])
  clearDevice(store)
  assert.equal(loadDevice(store),null)
  assert.equal(sampleReports.length,2)
})


test('a marked past report and its attributed suggestion persist and delete together',()=>{
  const [prior,latest]=sampleCase().reports.map(report=>({...report,demo:false}))
  const archived={
    ...prior,date:'',isPast:true,pastSuggestion:{
      text:'Bring both reports to the follow-up.',date:'2026-08-15',source:'Clinician’s written note'
    }
  }
  const older={...latest,id:'older-unclassified',date:'2026-04-12'}
  const reports=[archived,latest,older]
  assert.deepEqual(defaultReportPair(reports),{current:latest,earlier:archived})
  const map=new Map()
  const storage={getItem:key=>map.get(key)??null,setItem:(key,value)=>map.set(key,value)}
  saveDevice({...emptyCase(),reports},storage)
  const restored=loadDevice(storage)
  assert.equal(restored.reports[0].isPast,true)
  assert.deepEqual(restored.reports[0].pastSuggestion,archived.pastSuggestion)
  saveDevice(deleteReport(restored,archived.id),storage)
  assert.ok(loadDevice(storage).reports.every(report=>!report.pastSuggestion))
})

test('comparison preserves order and rejects ambiguous aliases on the current report',()=>{
  const make=(name,value,confirmed=true)=>({...row,name,value,confirmed})
  const earlier=[make('Hb','12'),make('Constructor','2'),make('MCV','90')]
  const latest=[make('Mean corpuscular volume','89'),make('Hemoglobin','11'),make('Hgb','11',false),make('Constructor','4')]
  const result=comparisons({rows:earlier},{rows:latest})
  assert.deepEqual(result.matches.map(match=>match.delta),[-1,2])
  assert.deepEqual(result.unmatchedCurrent,latest.slice(1,3))
  assert.deepEqual(result.unmatchedLast,[earlier[0]])
})

test('a change too large to represent stays unmatched',()=>{
  const digits='9'.repeat(308-1)+'0'
  const previous={...row,value:'-'+digits}
  const current={...row,value:digits}
  const result=comparisons({rows:[previous]},{rows:[current]})
  assert.deepEqual(result,{matches:[],unmatchedLast:[previous],unmatchedCurrent:[current]})
})
