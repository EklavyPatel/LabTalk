import { useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { Activity, ChevronRight, Columns2, FileText, FlaskConical, FolderOpen, Globe2, Home, Menu, MessageCircle, NotebookPen, PanelLeft, PenLine, Plus, ShieldCheck, Stethoscope, Trash2, Upload, X } from 'lucide-react'
import Review, { Original, forgetPreview, clearPreviews } from './Review'
import Guide from './Guide'
import Records from './Records'
import PastSuggestion from './PastSuggestion'
import { emptyCase, sampleCase, saveNote, saveQuestion, deleteReport, loadDevice, saveDevice, clearDevice, rowKey, status, type Report, type Row } from './model'
import { MedicalDisclaimer, ReportExplanations } from './ReportExplanations'
import WorkspaceHome from './WorkspaceHome'
import {defaultAvatarName,loadAvatarName,saveAvatarName} from './avatarName'
import './style.css'
import './studio.css'
const navs = [['home', 'Overview', 'Overview', Home], ['reports', 'My reports', 'Meri reports', FileText], ['compare', 'Compare reports', 'Reports compare karein', Columns2], ['history', 'Health history', 'Health history', NotebookPen], ['doctor', 'Doctor View', 'Doctor View', Stethoscope], ['guide', 'Saathi guide', 'Saathi guide', MessageCircle]] as const
function readHistory() {
  try { return loadDevice(window.localStorage) } catch { return null }
}
function App() {
  const [real, setPersonal] = useState(() => readHistory() ?? emptyCase())
  const [fiction, setFiction] = useState(sampleCase)
  const [demo, setDemo] = useState(false)
  const [persist, setPersist] = useState(() => !!readHistory())
  const [view, setView] = useState('home')
  const [visitMode,setVisitMode]=useState<'reports'|'symptoms'>()
  const [lang, setLanguage] = useState('English')
  const [menu, setMenu] = useState(false)
  const navigation = useRef<HTMLElement>(null)
  const menuButton = useRef<HTMLButtonElement>(null)
  const mainContent = useRef<HTMLElement>(null)
  useEffect(() => {
    if (!menu) return
    const target = navigation.current?.querySelector<HTMLButtonElement>('[aria-current="page"]')
      ?? navigation.current?.querySelector<HTMLButtonElement>('nav button')
    target?.focus()
    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setMenu(false)
        menuButton.current?.focus()
      }
    }
    document.addEventListener('keydown', closeOnEscape)
    return () => document.removeEventListener('keydown', closeOnEscape)
  }, [menu])
  const [selected, setSelected] = useState('')
  const [source, setSource] = useState<{ report: Report, row: Row } | null>(null)
  const [notice, setNotice] = useState('')
  const [avatarName,setAvatarName]=useState(loadAvatarName)
  const renameAvatar=(name:string)=>setAvatarName(saveAvatarName(name))
  const [guideKey, setGuideKey] = useState(0)
  const data = demo ? fiction : real, update = demo ? setFiction : setPersonal, h = lang === 'Hinglish', t = (a: string, b: string) => h ? b : a
  useEffect(() => { document.documentElement.lang = h ? 'hi-Latn' : 'en' }, [h])
  useEffect(() => { if (persist) { try { saveDevice(real, localStorage) } catch { setPersist(false); setNotice('Device storage unavailable. Work remains in this session.') } } }, [real, persist])
  const go = (next: string) => { setVisitMode(undefined); setView(next); setMenu(false); setSource(null); setNotice(''); mainContent.current?.focus({preventScroll:true}); window.scrollTo(0, 0) }
  const sample = () => { setDemo(true); setSelected(fiction.reports.at(-1)?.id ?? ''); go('reports') }
  const input = (mode: string) => { setDemo(false); go(mode) }
  const statusLabel = (s: string) => h ? ({ 'Within printed range': 'Printed range ke andar', 'Below printed range': 'Printed range se neeche', 'Above printed range': 'Printed range se upar', 'Unable to compare': 'Compare nahi kar sakte', 'Unreviewed': 'Review baaki' }[s] ?? s) : s
  const report = data.reports.find(r => r.id === selected) ?? data.reports.at(-1)
  const show = (r: Report, row: Row) => { setSelected(r.id); go('reports'); setSource({ report: r, row }) }
  useEffect(() => { if (source) document.getElementById('source-detail')?.scrollIntoView({ block: 'nearest' }) }, [source])
  function saveReport(edited: Report) {
    const fictional = Boolean(edited.demo)
    const updateCase = fictional ? setFiction : setPersonal
    updateCase(current => {
      const exists = current.reports.some(item => item.id === edited.id)
      const reports = exists
        ? current.reports.map(item => item.id === edited.id ? edited : item)
        : [...current.reports, edited]
      const available = new Set(reports.flatMap(item => item.rows.map(row => rowKey(item, row))))
      return { ...current, reports, selected: current.selected.filter(key => available.has(key)) }
    })
    setDemo(fictional)
    setSelected(edited.id)
    go('reports')
  }
  const privacy = () => go('privacy')
  const title = view==='guide' ? avatarName+' guide' : navs.find(n => n[0] === view)?.[h ? 2 : 1] ?? ({ upload: 'Upload a report', manual: 'Manual entry', privacy: 'Privacy & storage', edit: 'Edit report' }[view] || view)
  return <div className="shell">
    <a className="skip-to-content" href="#main-content">{t('Skip to main content','Seedhe mukhya bhaag par jaayein')}</a>
    <aside ref={navigation} id="workspace-navigation" className={'rail ' + (menu ? 'opened' : '')}>
      <div className="brand">
        <span className="brandmark">
          <Activity />
        </span><b>LabTalk</b>
      </div>
      <small className="railLabel">WORKSPACE</small>
      <nav aria-label={t('Workspace navigation','Workspace ke panne')}>{navs.map(([id, a, b, I]) =>
        <button key={id} aria-current={view === id ? 'page' : undefined} className={view === id ? 'current' : ''} onClick={() => go(id)}>
          <I size={19} />{id==='guide'?avatarName+' guide':t(a, b)}</button>)}</nav>
      <div className="railFoot">
        <button onClick={privacy}>
          <ShieldCheck size={18} /> {t('Privacy & storage', 'Privacy aur storage')}</button>
        <div>
          <i /> {persist ? 'Device history enabled' : 'Local-first workspace'}</div>
      </div>
    </aside>
    <div className="workspace">
      <header className="top">
        <button ref={menuButton} className="hamb" aria-label={t('Toggle navigation','Navigation kholein ya band karein')} aria-expanded={menu} aria-controls="workspace-navigation" onClick={() => setMenu(!menu)}>
          <Menu />
        </button>
        <div className="crumb">
          <PanelLeft size={16} /> Workspace <ChevronRight size={14} />
          <strong>{title}</strong>
        </div>
        <div className="controls">
          <button className="session" onClick={privacy}>
            <i />{demo ? 'Fictional sample' : persist ? 'Saved on device' : 'Temporary session'}</button>
          <label className="language">
            <Globe2 size={16} />
            <select aria-label="Language" value={lang} onChange={e => setLanguage(e.target.value)}>
              <option>English</option>
              <option>Hinglish</option>
            </select>
          </label>
        </div>
      </header>
      <main ref={mainContent} aria-label={title} id="main-content" tabIndex={-1}>{demo && <div className="demobar">
        <FlaskConical size={16} /> {t('Fictional sample workspace', 'Kalpanik sample workspace')} <button onClick={() => { setDemo(false); go('home') }}>{t('Exit sample', 'Sample se niklein')} ×</button>
      </div>}
        {view === 'home' ? <WorkspaceHome
          data={data} lang={lang} avatarName={avatarName} demo={demo}
          onUpload={()=>input('upload')} onManual={()=>input('manual')} onSample={sample}
          onGuide={()=>go('guide')} onReports={()=>go('reports')} onCompare={()=>go('compare')}
          onReport={entry=>{setSelected(entry.id);go('reports')}}
          onDoctor={mode=>{go('doctor');setVisitMode(mode)}}
        /> :
          view === 'upload' || view === 'manual' || view === 'edit' ? <Review key={view} initial={view === 'edit' ? report : undefined} lang={lang} manual={view === 'manual' || (view === 'edit' && report?.rows.every(row => !row.page)) || false} onCancel={() => go('reports')} onSave={saveReport} /> :
            view === 'reports' ? <>
              <h1>{title}</h1>
              <div className="toolbar">
                <button onClick={() => input('upload')}>
                  <Upload size={16} /> {t('Upload a report', 'Report upload karein')}</button>
                <button onClick={() => input('manual')}>
                  <Plus size={16} /> {t('Manual entry', 'Khud bharein')}</button>
                <button onClick={sample}>{t('Try a fictional sample', 'Fictional sample dekhein')}</button>
              </div>{report ? <>
                <label>Report <select value={report.id} onChange={e => { setSelected(e.target.value); setSource(null) }}>{data.reports.map(r =>
                  <option key={r.id} value={r.id}>{r.date || 'Unknown date'} · {r.name}{r.isPast?' · '+t('Past report','Purani report'):''}</option>)}</select>
                </label>
                <h2>{report.name}</h2>
                <PastSuggestion report={report} lang={lang}/>
                <div className="counts">{['Within printed range', 'Below printed range', 'Above printed range', 'Unable to compare', 'Unreviewed'].map(s =>
                  <span key={s}>{statusLabel(s)} · {report.rows.filter(r => (r.confirmed ? status(r) : 'Unreviewed') === s).length}</span>)}</div>
                <MedicalDisclaimer lang={lang}/>
                <div className="tablewrap">
                  <table>
                    <thead>
                      <tr>{[t('Test', 'Test'), t('Result', 'Result'), t('Unit', 'Unit'), t('Printed range', 'Printed range'), t('Status', 'Sthiti'), t('Lab flag', 'Lab ka flag')].map(v =>
                        <th key={v}>{v}</th>)}</tr>
                    </thead>
                    <tbody>{report.rows.map(row =>
                      <tr key={row.id}>
                        <td>
                          <button className="testname" onClick={() => show(report, row)}>{row.name}<small>{t('Show source', 'Source dekhein')} ↗</small>
                          </button>
                        </td>
                        <td>{row.value}</td>
                        <td>{row.unit || '—'}</td>
                        <td>{[row.range || '—', row.rangeUnit].filter(Boolean).join(' ')}</td>
                        <td>
                          <span className="resultStatus" data-state={status(row)}>{statusLabel(row.confirmed ? status(row) : 'Unreviewed')}</span>
                        </td>
                        <td>{row.flag || '—'}</td>
                      </tr>)}</tbody>
                  </table>
                </div>
                <ReportExplanations names={report.rows.map(row=>row.name)} lang={lang}/>
                {source && <section id="source-detail" className="panel">
                  <button className="right" onClick={() => setSource(null)} aria-label="Close source">
                    <X size={16} />
                  </button>
                  <h3>{source.row.name}</h3>
                  <Original {...source} lang={lang} />
                </section>}<div className="toolbar">
                  <button onClick={() => go('edit')}>
                    <PenLine size={16} /> {t('Edit report', 'Report badlein')}</button>
                  <button onClick={() => go('compare')}>
                    <Columns2 size={16} /> {t('Compare reports', 'Reports compare karein')}</button>
                  <button onClick={() => go('guide')}>
                    <MessageCircle size={16} /> {t(`Ask ${avatarName}`, `${avatarName} se poochhein`)}</button>
                  <button onClick={() => { if (confirm('Delete this report and its saved values?')) { forgetPreview(report.id); update(deleteReport(data, report.id)); setSource(null); setGuideKey(x => x + 1) } }}>
                    <Trash2 size={16} /> {t('Delete report', 'Report hataayein')}</button>
                </div>
              </> : <div className="empty">
                <FolderOpen />{t('No reports yet', 'Abhi koi report nahi')}</div>}</> :
              view === 'guide' ? <Guide avatarName={avatarName} onRenameAvatar={renameAvatar} key={guideKey + String(demo)} reports={data.reports} lang={lang} onNote={(text, type) => update(saveNote(data, text, type))} onQuestion={text => update(saveQuestion(data, text))} onDoctor={() => go('doctor')} onSource={show} /> :
                view === 'privacy' ? <>
                  <h1>Privacy &amp; storage</h1>
                  <section className="panel">
                    <h2>{t('Save history on this device', 'Is device par history save karein')}</h2>
                    <p>{t('Temporary sessions clear on reload. Device history stores confirmed personal report fields and saved visit information in this browser. Anyone using this browser profile can access it. Raw uploads stay temporary. Gemini processing is optional. A Gemini scan sends the selected file to Google. The microphone sends a recording only when you transcribe it. Fictional records stay separate.', 'Reload karne par temporary session saaf ho jaata hai. History save karne par confirmed results aur visit details is browser mein rahenge. Isi browser profile ka istemaal karne waale unhe dekh sakte hain. Upload ki file temporary hai. Kalpanik sample alag rehta hai.')}</p>
                    <label>
                      <input type="checkbox" checked={persist} onChange={e => { setPersist(e.target.checked); if (!e.target.checked) clearDevice(localStorage) }} /> {t('Save history on this device', 'Is device par history save karein')}</label>
                    <hr />
                    <p>{t('Deleting app data clears this workspace and saved history. Previously printed or exported copies remain with their recipients.', 'Data hataane par workspace aur saved history saaf ho jaayegi. Pehle se print ya export ki hui copies unke paas rahengi.')}</p>
                    <button onClick={() => { if (confirm('Permanently clear all personal reports, history and saved visit data?')) { setPersist(false); clearDevice(localStorage); renameAvatar(defaultAvatarName); setPersonal(emptyCase()); setFiction(sampleCase()); setDemo(false); clearPreviews(); setGuideKey(x => x + 1); setNotice('All personal data deleted.') } }}>{t('Delete all saved data', 'Saara saved data hataayein')}</button>
                  </section>
                </> :
                  <Records view={view as 'history' | 'doctor' | 'compare'} data={data} onChange={update} lang={lang} demo={demo} initialVisitMode={visitMode} />}
        {notice && <p role="status">{notice}</p>}</main>
    </div>
  </div>
}
createRoot(document.getElementById('root')!).render(<App />)
