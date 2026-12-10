// getRandomValues also works on a phone using the local network's HTTP address.
export function newId() {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), byte => byte.toString(16).padStart(2, '0')).join('')
}
export type Row = { id: string; name: string; value: string; unit: string; range: string; flag: string; source: string; page?: number; confirmed: boolean; rangeUnit?: string }
export type PastSuggestion = { text: string; date: string; source: 'Patient recollection' | 'Clinician’s written note' }
export type Report = { id: string; date: string; name: string; rows: Row[]; demo?: boolean; isPast?: boolean; pastSuggestion?: PastSuggestion }
export type Kind = 'Allergy' | 'Condition' | 'Clinician note' | 'Check-in' | 'Question' | 'Symptoms'
export type Attribution = 'Patient recollection' | 'Clinician’s written note' | 'Imported report'
export type Item = { id: string; type: Kind; text: string; date: string; source: Attribution; include: boolean; reaction?: string }
export type CaseData = { reports: Report[]; items: Item[]; noAllergies: boolean; reason: string; selected: string[]; includeAllergyState: boolean; visitComparison?: [string, string] }
export const emptyCase = (): CaseData => ({ reports: [], items: [], noAllergies: false, reason: '', selected: [], includeAllergyState: true })
const decimal = /^[+-]?(?:\d+(?:\.\d+)?|\.\d+)$/
export function numeric(text: string) {
  const s = text.trim()
  return decimal.test(s) && Number.isFinite(Number(s)) ? Number(s) : null
}
export function status(row: Row): string {
  const unavailable = 'Unable to compare'
  const n = numeric(row.value), unit = row.unit.trim()
  if (!row.confirmed || n === null || !unit || (row.rangeUnit?.trim() && row.rangeUnit.trim() !== unit)) return unavailable
  let range = row.range.trim()
  if (range.endsWith(unit)) range = range.slice(0, -unit.length).trim()
  const bound = range.match(/^(<=|>=|<|>|≤|≥)\s*(.+)$/)
  const below = 'Below printed range', above = 'Above printed range', within = 'Within printed range'
  if (bound) {
    const limit = numeric(bound[2]); if (limit === null) return unavailable
    switch (bound[1]) {
      case '<': return n < limit ? within : above
      case '<=': case '≤': return n <= limit ? within : above
      case '>': return n > limit ? within : below
      default: return n >= limit ? within : below
    }
  }
  const bounds = range.match(/^([+-]?(?:\d+(?:\.\d+)?|\.\d+))\s*(?:[-–—]|to)\s*([+-]?(?:\d+(?:\.\d+)?|\.\d+))$/i)
  if (!bounds) return unavailable
  const lo = numeric(bounds[1]), hi = numeric(bounds[2])
  return lo === null || hi === null || lo > hi ? unavailable : n < lo ? below : n > hi ? above : within
}
const names: Record<string, string> = {
  hemoglobin: 'hb', haemoglobin: 'hb', hgb: 'hb', hb: 'hb',
  rbc: 'rbc', 'rbc count': 'rbc', 'red blood cells': 'rbc', 'red blood cell count': 'rbc',
  wbc: 'wbc', 'wbc count': 'wbc', 'white blood cells': 'wbc', 'white blood cell count': 'wbc',
  platelets: 'plt', 'platelet count': 'plt', plt: 'plt', hematocrit: 'hct', haematocrit: 'hct', hct: 'hct',
  mcv: 'mcv', 'mean corpuscular volume': 'mcv'
}
function comparisonKey(row: Row) {
  const name = row.name.trim().toLowerCase()
  const canonical = Object.hasOwn(names, name) ? names[name] : name
  return JSON.stringify([canonical, row.unit.trim()])
}

// A duplicate on either report makes the comparison ambiguous, even if only one row is confirmed.
function uniqueRows(rows: Row[]) {
  const index = new Map<string, Row | null>()
  for (const row of rows) {
    const key = comparisonKey(row)
    index.set(key, index.has(key) ? null : row)
  }
  return index
}

export function comparisons(last: Report, current: Report) {
  const previous = uniqueRows(last.rows)
  const latest = uniqueRows(current.rows)
  const matches: { last: Row; current: Row; delta: number }[] = []
  const matchedPrevious = new Set<Row>()
  const unmatchedCurrent: Row[] = []

  for (const row of current.rows) {
    const key = comparisonKey(row)
    const old = previous.get(key)
    if (old?.confirmed && row.confirmed && latest.get(key) && row.name.trim() && row.unit.trim()) {
      const before = numeric(old.value)
      const after = numeric(row.value)
      if (before !== null && after !== null && Number.isFinite(after - before)) {
        matches.push({ last: old, current: row, delta: Number((after - before).toPrecision(12)) })
        matchedPrevious.add(old)
        continue
      }
    }
    unmatchedCurrent.push(row)
  }
  return { matches, unmatchedLast: last.rows.filter(row => !matchedPrevious.has(row)), unmatchedCurrent }
}
export function defaultReportPair(reports:Report[]) {
  const sorted=[...reports].sort((a,b)=>a.date.localeCompare(b.date))
  const current=sorted.filter(report=>!report.isPast).at(-1)??sorted.at(-1)
  const other=sorted.filter(report=>report.id!==current?.id)
  const earlier=other.filter(report=>report.isPast&&(!report.date||!current?.date||report.date<=current.date)).at(-1)
    ?? other.filter(report=>!current?.date||report.date<=current.date).at(-1)
    ?? other.at(-1)
  return {current,earlier}
}
export const rowKey = (report: Report, row: Row) => JSON.stringify([report.id, row.id])
const fixtures = [
  ['Hemoglobin', '12.1', '11.8', 'g/dL', '12.0–15.5'],
  ['White blood cells', '7.2', '6.8', '10³/µL', '4.0–11.0'],
  ['Platelets', '265', '248', '10³/µL', '150–450'],
  ['Hematocrit', '37', '36', '%', '36–46'],
  ['Red blood cells', '4.3', '4.1', '10⁶/µL', '3.8–5.2'],
  ['MCV', '86', '88', 'fL', '']
]
export const sampleReports: Report[] = ['2026-08-12', '2026-10-14'].map((date, i) => ({
  id: 'fictional-' + i, name: 'Fictional CBC report', date, demo: true,
  rows: fixtures.map(([name, prior, now, unit, range], j) => {
    const value = i ? now : prior, flag = i && j === 0 ? 'Low' : ''
    return { id: 'test-' + j, name, value, unit, range, flag, confirmed: true, page: 1, source: [name, value, unit, range, flag].filter(Boolean).join('   ') }
  })
}))
export const sampleCase = (): CaseData => ({ ...emptyCase(), reports: structuredClone(sampleReports), reason: 'I would like to review my two blood reports and discuss the follow-up plan.', items: [{ id: 'fictional-note', type: 'Clinician note', text: 'Follow up after the next CBC to review both reports.', source: 'Clinician’s written note', date: '2026-08-15', include: true }], selected: sampleReports.flatMap(r => r.rows.slice(0, 2).map(x => rowKey(r, x))) })
export function saveItem(data: CaseData, item: Item): CaseData {
  if (!item.text.trim()) return data
  const others = data.items.filter(x => x.id !== item.id)
  return { ...data, items: [...others, { ...item, text: item.text.trim() }], noAllergies: item.type === 'Allergy' ? false : data.noAllergies }
}
export function saveNote(data: CaseData, text: string, type: 'Allergy' | 'Condition') {
  return saveItem(data, { id: newId(), type, text, date: '', source: 'Patient recollection', include: true })
}
export function saveQuestion(data: CaseData, text: string) {
  return saveItem(data, { id: newId(), type: 'Question', text, date: '', source: 'Patient recollection', include: true })
}
export function deleteReport(data: CaseData, id: string) {
  const report = data.reports.find(x => x.id === id)
  const keys = new Set(report?.rows.map(r => rowKey(report, r)) ?? [])
  return { ...data, reports: data.reports.filter(x => x.id !== id), selected: data.selected.filter(x => !keys.has(x)), visitComparison: data.visitComparison?.includes(id) ? undefined : data.visitComparison }
}
const deviceKey = 'report-saathi/history/v1'
export function clearDevice(s: Storage) { s.removeItem(deviceKey) }
export function saveDevice(data: CaseData, s: Storage) {
  if (data.reports.some(r => r.demo)) return
  const reports = data.reports.map(({ id, date, name, rows, isPast, pastSuggestion }) => ({ id, date, name, isPast, pastSuggestion, rows: rows.filter(r => r.confirmed).map(({ id, name, value, unit, range, flag, source, page, confirmed, rangeUnit }) => ({ id, name, value, unit, range, flag, source, page, confirmed, rangeUnit })) })).filter(r => r.rows.length)
  const keys = new Set(reports.flatMap(r => r.rows.map(row => rowKey(r, row))))
  s.setItem(deviceKey, JSON.stringify({ ...data, reports, selected: data.selected.filter(k => keys.has(k)) }))
}
export function loadDevice(s: Storage): CaseData | null {
  try {
    const d = JSON.parse(s.getItem(deviceKey) ?? 'null')
    if (!d || !Array.isArray(d.reports) || !Array.isArray(d.items) || !Array.isArray(d.selected) || typeof d.reason !== 'string') return null
    return { ...emptyCase(), ...d }
  } catch { return null }
}
