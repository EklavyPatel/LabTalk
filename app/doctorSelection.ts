import {rowKey, status, type CaseData} from './model.ts'

export function doctorSelection(data:CaseData) {
  const selected = new Set(data.selected)
  return {
    items: data.items.filter(item => item.include),
    rows: data.reports.flatMap(report => report.rows
      .filter(row => row.confirmed && selected.has(rowKey(report,row)))
      .map(row => ({report,row})))
  }
}

export type SharedRecords = ReturnType<typeof sharedRecords>
export function sharedRecords(data:CaseData) {
  const {items,rows} = doctorSelection(data)
  const notes = (type:string) => items.filter(item => item.type === type).map(describe)
  function describe(item:CaseData['items'][number]) {
    const reaction = item.type === 'Allergy' ? ' · Reaction: '+(item.reaction || 'Unknown') : ''
    return item.text + reaction + ' · '+item.source+' · '+(item.date || 'Date unknown')
  }
  return {
    allergies:notes('Allergy'),
    noAllergies:data.includeAllergyState && data.noAllergies && !items.some(item=>item.type==='Allergy'),
    history:items.filter(item=>!['Allergy','Question','Symptoms'].includes(item.type)).map(describe),
    symptoms:notes('Symptoms'), questions:notes('Question'),
    results:rows.map(({report,row}) => [
      report.name,report.date || 'Date unknown',row.name, [row.value,row.unit].filter(Boolean).join(' '),
      'Printed range: '+[row.range || 'Range not printed',row.rangeUnit].filter(Boolean).join(' '),
      status(row),row.flag && 'Lab flag: '+row.flag,
      row.page ? 'Report page '+row.page : row.source
    ].filter(Boolean).join(' · '))
  }
}
