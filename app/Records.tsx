import { newId } from './model.ts'
'use client'
import { useState } from 'react'
import type { Attribution, CaseData, Item, Kind, Report, Row } from './model'
import { comparisons, defaultReportPair, rowKey, saveItem, status } from './model'
import './records.css'
import { MedicalDisclaimer, ReportExplanations } from './ReportExplanations'
import PastSuggestion from './PastSuggestion'
import TelegramPair from './TelegramPair'
import VisitDraft from './VisitDraft'
import {doctorSelection} from './doctorSelection'
import {visitTrends} from './visitDraft'

type Props = { view: 'history' | 'doctor' | 'compare'; data: CaseData; onChange: (d: CaseData) => void; lang: string; demo?: boolean; initialVisitMode?: 'reports' | 'symptoms' }
const kinds: Kind[] = ['Allergy', 'Condition', 'Clinician note', 'Check-in', 'Question', 'Symptoms']
const sources: Attribution[] = ['Patient recollection', 'Clinician’s written note', 'Imported report']
const fresh = (type: Kind): Item => ({ id: newId(), type, text: '', source: 'Patient recollection', date: '', include: true, reaction: '' })
export default function Records({ view, data, onChange, lang, demo, initialVisitMode }: Props) {
  const [form, setForm] = useState<Item | null>(null)
  const [pair, setPair] = useState<[string, string]>(['', ''])
  const hi = !/^(en|english)$/i.test(lang), t = (en: string, h: string) => hi ? h : en
  const kind = (k: Kind) => hi ? ({ 'Allergy': 'Allergy', 'Condition': 'Purani condition', 'Clinician note': 'Clinician ka note', 'Check-in': 'Apna check-in', 'Question': 'Sawaal', 'Symptoms':'Symptoms' })[k] : k
  const source = (s: Attribution) => hi ? ({ 'Patient recollection': 'Patient ki yaad se', 'Clinician’s written note': 'Clinician ke likhe note se', 'Imported report': 'Upload ki hui report' })[s] : s
  const unknown = t('Date unknown', 'Tareekh maloom nahi')
  const date = (v: string) => v || unknown
  const included = t('Include in Doctor View', 'Doctor View mein dikhayein')
  const value = (r: Row) => [r.value || '—', r.unit].join(' ')
  const printRange = (r: Row) => [r.range || t('Range not printed', 'Range nahi di gayi'), r.rangeUnit].filter(Boolean).join(' ')
  const changeInclude = (item: Item) => onChange(saveItem(data, { ...item, include: !item.include }))
  const includedData = doctorSelection(data)
  const includedValues = new Set(includedData.rows.map(({report,row})=>rowKey(report,row)))
  const selected = (r: Report, row: Row) => includedValues.has(rowKey(r, row))
  const toggle = (r: Report, row: Row) => { const key = rowKey(r, row); onChange({ ...data, selected: selected(r, row) ? data.selected.filter(x => x !== key) : [...data.selected, key] }) }
  const formUI = form && <form className="record-form no-record-print" onSubmit={e => { e.preventDefault(); if (!form.text.trim()) return; onChange(saveItem(data, form)); setForm(null) }}>
    <h3>{t('Edit entry', 'Entry badlein')}</h3>
    <div className="record-grid">
      <label>{t('Type', 'Kis prakaar ki entry')}<select value={form.type} onChange={e => setForm({ ...form, type: e.target.value as Kind })}>{kinds.map(k =>
        <option key={k} value={k}>{kind(k)}</option>)}</select>
      </label>
      <label>{t('Information source', 'Jaankari ka source')}<select value={form.source} onChange={e => setForm({ ...form, source: e.target.value as Attribution })}>{sources.map(s =>
        <option key={s} value={s}>{source(s)}</option>)}</select>
      </label>
      <label>{t('Date, if known', 'Tareekh, agar pata ho')}<input type="date" value={form.date} onChange={e => setForm({ ...form, date: e.target.value })} />
      </label>
    </div>
    <small>{t('Use patient recollection for anything remembered from a conversation.', 'Baat-cheet se yaad aayi baat ke liye patient ki yaad chunein.')}</small>
    <label>{kind(form.type)}<textarea required value={form.text} onChange={e => setForm({ ...form, text: e.target.value })} />
    </label>
    {form.type === 'Allergy' && <label>{t('Reaction, if known', 'Reaction, agar pata ho')}<input value={form.reaction ?? ''} onChange={e => setForm({ ...form, reaction: e.target.value })} />
    </label>}
    <label className="record-check">
      <input type="checkbox" checked={form.include} onChange={e => setForm({ ...form, include: e.target.checked })} />{included}</label>
    <div className="record-actions">
      <button>{t('Confirm and save', 'Confirm karke save karein')}</button>
      <button type="button" onClick={() => setForm(null)}>{t('Cancel', 'Radd karein')}</button>
    </div>
  </form>
  const detail = (x: Item) =>
    <>
      <strong>{x.text}</strong>{x.type === 'Allergy' && <span>{t('Reaction', 'Reaction')} · {x.reaction || t('Unknown', 'Maloom nahi')}</span>}<small>{source(x.source)} · {date(x.date)}</small>
    </>
  const editor = (x: Item) =>
    <button type="button" className="no-record-print" aria-label={t('Edit', 'Badlein') + ' ' + x.text} onClick={() => setForm({ ...x })}>{t('Edit', 'Badlein')}</button>
  if (view === 'history') {
    return <section className="records">
      <h2>{t('Patient history', 'Patient ki history')}</h2>
      <div className="record-block">
        <h3>{t('Allergy history', 'Allergy ki history')}</h3>
        {data.items.some(x => x.type === 'Allergy') ? <p>{t('Patient reports one or more allergies.', 'Patient ne allergy batayi hai.')}</p> :
          <label>{t('Patient-reported allergy state', 'Patient ki batayi allergy ki sthiti')}<select value={data.noAllergies ? 'none' : 'unknown'} onChange={e => onChange({ ...data, noAllergies: e.target.value === 'none' })}>
            <option value="unknown">{t('No information recorded', 'Jaankari darj nahi hai')}</option>
            <option value="none">{t('Patient explicitly reports no known allergies', 'Patient ke mutabik koi jaani hui allergy nahi')}</option>
          </select>
          </label>}</div>
      <div className="record-actions">{kinds.map(k =>
        <button key={k} type="button" onClick={() => setForm(fresh(k))}>+ {kind(k)}</button>)}</div>{formUI}
      {data.items.map(x =>
        <article className="record-entry" key={x.id}>
          <div>
            <small>{kind(x.type)}</small>{detail(x)}</div>
          <div className="record-actions">{editor(x)}<button onClick={() => { onChange({ ...data, items: data.items.filter(i => i.id !== x.id) }); if (form?.id === x.id) setForm(null) }}>{t('Delete', 'Hataayein')}</button>
          </div>
        </article>)}
    </section>
  }
  if (view === 'compare') {
    const sorted = [...data.reports].sort((a, b) => a.date.localeCompare(b.date))
    const defaults=defaultReportPair(sorted)
    const current=sorted.find(r=>r.id===pair[1])??defaults.current
    const last=sorted.find(r=>r.id===pair[0])??(current===defaults.current?defaults.earlier:sorted.filter(r=>r.id!==current?.id).at(-1))
    const result = last && current && last !== current ? comparisons(last, current) : null
    const printRow = (r: Row) =>
      <>{value(r)}<small>{t('Range', 'Range')} · {printRange(r)}</small>{r.flag && <small>{t('Lab flag', 'Lab flag')} · {r.flag}</small>}</>
    return <section className="records">
      <h2>{t('Last time / This time', 'Pichli baar / Is baar')}</h2>
      {sorted.length < 2 ? <p>{t('Add two reports to compare confirmed results.', 'Confirmed results compare karne ke liye do reports jodein.')}</p> : <>
        <div className="record-grid">{[last, current].map((r, i) =>
          <label key={i}>{i === 0 ? t('Last time', 'Pichli baar') : t('This time', 'Is baar')}<select value={r?.id || ''} onChange={e => setPair(i === 0 ? [e.target.value, current?.id || ''] : [last?.id || '', e.target.value])}>{sorted.map(s =>
            <option key={s.id} value={s.id}>{date(s.date)} · {s.name}{s.isPast? ' · '+t('Past report','Purani report'):''}</option>)}</select>
          </label>)}</div>
        {result && last && current ? <>
          {(last.pastSuggestion||current.pastSuggestion)&&<div className="record-grid compare-past-notes">
            <PastSuggestion report={last} lang={lang}/>
            <PastSuggestion report={current} lang={lang}/>
          </div>}
          <div className="record-table-wrap">
            <table>
              <thead>
                <tr>
                  <th>{t('Test', 'Test')}</th>
                  <th>{date(last.date)}</th>
                  <th>{date(current.date)}</th>
                  <th>{t('Difference', 'Fark')}</th>
                </tr>
              </thead>
              <tbody>{result.matches.map(m =>
                <tr key={m.current.id}>
                  <th>{m.current.name}{m.last.name !== m.current.name && <small>{m.last.name}</small>}</th>
                  <td>{printRow(m.last)}</td>
                  <td>{printRow(m.current)}</td>
                  <td>{m.delta > 0 ? '+' : ''}{m.delta} {m.current.unit}</td>
                </tr>)}</tbody>
            </table>
          </div>
          {[{ r: last, rows: result.unmatchedLast }, { r: current, rows: result.unmatchedCurrent }].filter(g => g.rows.length).map(g =>
            <div key={g.r.id}>
              <h3>{t('Without a reliable match', 'Bharosemand match nahi mila')} · {date(g.r.date)}</h3>{g.rows.map(row =>
                <p key={row.id}>{row.name} · {printRow(row)}</p>)}</div>)}</> : <p>{t('Choose two different reports.', 'Do alag reports chunein.')}</p>}</>}
    </section>
  }
  const notes = (list: Item[]) => list.map(x =>
    <div className={'record-line ' + (x.include ? '' : 'record-excluded')} key={x.id}>
      <label className="record-check">
        <input type="checkbox" aria-label={included + ' · ' + x.text} checked={x.include} onChange={() => changeInclude(x)} />
        <span>{detail(x)}</span>
      </label>{editor(x)}</div>)
  const allergyItems = data.items.filter(x => x.type === 'Allergy')
  const emptyLabel = t('No items selected', 'Koi entry nahi chuni')
  function none(list: Item[]) { return list.some(x => x.include) ? null : <p>{emptyLabel}</p> }
  const history = data.items.filter(x => !['Question', 'Allergy', 'Symptoms'].includes(x.type)), questions = data.items.filter(x => x.type === 'Question')
  const symptoms=data.items.filter(item=>item.type==='Symptoms')
  const trends=visitTrends(data)
  const selectedTests=includedData.rows.map(({row})=>row.name)
  return <section className="records doctor-sheet">
    <div className="record-header">
      <div>{demo && <small>{t('Fictional sample', 'Kalpanik sample')}</small>}<h2>{t('Doctor View', 'Doctor View')}</h2>
      </div>
      <button className="no-record-print" onClick={() => window.print()}>{t('Print / Save as PDF', 'Print / PDF save karein')}</button>
    </div>
    <p className="no-record-print">{t('Review your visit summary. Check the entries you want to share.', 'Apni visit summary dekhein. Jo entries share karni hain unhe chunein.')}</p>{formUI}
    {!demo&&<TelegramPair data={data}/>}
    <VisitDraft data={data} onChange={onChange} lang={lang} initialMode={initialVisitMode}/>
    <section>
      <h3>{t('Reason for today’s visit', 'Aaj ki visit ki wajah')}</h3>
      <textarea className="no-record-print" aria-label={t('Reason for visit', 'Visit ki wajah')} value={data.reason} onChange={e => onChange({ ...data, reason: e.target.value })} />
      {(data.reason.trim()||!symptoms.some(item=>item.include))&&<p className="record-print-only">{data.reason || t('Not provided', 'Darj nahi')}</p>}
      {!!symptoms.length&&<div className={symptoms.some(item=>item.include)?'':'no-record-print'}><h4>{t('Patient-reported symptoms','Patient ke bataye symptoms')}</h4>{notes(symptoms)}</div>}
    </section>
    <section>
      <h3>{t('Allergies and reactions', 'Allergy aur reactions')}</h3>
      {allergyItems.length ? <>{notes(allergyItems)}{none(allergyItems)}</> : <label className={'record-check ' + (data.includeAllergyState ? '' : 'record-excluded')}>
        <input type="checkbox" checked={data.includeAllergyState} onChange={e => onChange({ ...data, includeAllergyState: e.target.checked })} />{data.noAllergies ? t('Patient explicitly reports no known allergies', 'Patient ke mutabik koi jaani hui allergy nahi') : t('No information recorded', 'Jaankari darj nahi hai')}</label>}</section>
    <section>
      <h3>{t('Past conditions and dated notes', 'Purani conditions aur tareekh waale notes')}</h3>{notes(history)}{none(history)}</section>
    <section className={data.selected.length?'':'no-record-print'}>
      <h3>{t('Selected report values', 'Chune hue report results')}</h3>
      <div className="record-table-wrap">
        <table>
          <thead>
            <tr>
              <th>{t('Test', 'Test')}</th>
              <th>{t('Report date', 'Report ki tareekh')}</th>
              <th>{t('Result', 'Result')}</th>
              <th>{t('Printed range', 'Printed range')}</th>
              <th>{t('Lab flag', 'Lab flag')}</th>
            </tr>
          </thead>
          <tbody>{data.reports.flatMap(r => r.rows.filter(x => x.confirmed).map(x =>
            <tr key={rowKey(r, x)} className={selected(r, x) ? '' : 'record-excluded'}>
              <td>
                <label className="record-check">
                  <input type="checkbox" checked={selected(r, x)} onChange={() => toggle(r, x)} />{x.name}</label>
              </td>
              <td>{date(r.date)}</td>
              <td>{value(x)}{data.visitComparison&&<small>{status(x)}</small>}</td>
              <td>{printRange(x)}</td>
              <td>{x.flag || '—'}</td>
            </tr>))}</tbody>
        </table>
      </div>{!data.selected.length && <p>{emptyLabel}</p>}
      <ReportExplanations names={selectedTests} lang={lang} compact/>
      {!!trends.length&&<div className="visit-trends">
        <h4>{t('Changes between selected reports','Chuni reports mein badlaav')}</h4>
        <ul>{trends.map(({last,current,delta,pastDate,currentDate})=><li key={current.id}>
          {current.name} · {pastDate} {last.value} → {currentDate} {current.value} {current.unit} ({delta>0?'+':''}{delta} {current.unit})
        </li>)}</ul>
      </div>}</section>
    <section>
      <h3>{t('Questions for the clinician', 'Clinician ke liye sawaal')}</h3>{notes(questions)}{none(questions)}<button className="no-record-print" onClick={() => setForm(fresh('Question'))}>+ {kind('Question')}</button>
    </section>
    <MedicalDisclaimer lang={lang}/>
  </section>
}
