import {useState} from 'react'
import {
  ArrowRight, ArrowUpRight, CalendarDays, Columns2, FileText, FlaskConical,
  FolderOpen, MessageCircle, PenLine, ShieldCheck, Upload
} from 'lucide-react'
import DoctorAvatar from './DoctorAvatar'
import type {CaseData,Report} from './model'
import './workspace-home.css'

type VisitMode='reports'|'symptoms'
type Props={
  data:CaseData
  lang:string
  avatarName:string
  demo:boolean
  onUpload:()=>void
  onManual:()=>void
  onSample:()=>void
  onGuide:()=>void
  onReports:()=>void
  onReport:(report:Report)=>void
  onCompare:()=>void
  onDoctor:(mode?:VisitMode)=>void
}

export default function WorkspaceHome({
  data,lang,avatarName,demo,onUpload,onManual,onSample,onGuide,onReports,onReport,onCompare,onDoctor
}:Props){
  const t=(english:string,hinglish:string)=>lang==='Hinglish'?hinglish:english
  const [visitMode,setVisitMode]=useState<VisitMode>('reports')
  const [filter,setFilter]=useState<'all'|'current'|'past'>('all')
  const reports=[...data.reports].sort((a,b)=>b.date.localeCompare(a.date))
  const visibleReports=reports.filter(report=>filter==='all'||(filter==='past'?report.isPast:!report.isPast))
  const usingReports=visitMode==='reports'

  return <div className="workspace-home">
    <div className="home-title">
      <div>
        <h1>{t('Your health workspace','Aapka health workspace')}</h1>
        <p>{t('Review lab results and prepare for your next appointment.','Lab results dekhein aur agli appointment ki taiyaari karein.')}</p>
      </div>
      {!demo&&<button type="button" className="home-text-action" onClick={onSample}>
        <FlaskConical size={16}/> {t('Try a fictional sample','Fictional sample dekhein')}
      </button>}
    </div>

    <section className="home-hero" aria-labelledby="home-visit-title">
      <div className="home-intro">
        <h2 id="home-visit-title">{t('Prepare for my doctor visit','Doctor visit ki taiyaari karein')}</h2>
        <p>{t('Bring your reports, symptoms, and questions together in one summary you can review before sharing.','Reports, symptoms aur sawaal ek summary mein jodein. Share karne se pehle summary jaanch lein.')}</p>
        <div className="home-actions">
          <button type="button" className="home-primary" onClick={onUpload}>
            <Upload size={17}/> {t('Upload a report','Report upload karein')}
          </button>
          <button type="button" className="home-outline" onClick={()=>onDoctor()}>
            {t('Open Doctor View','Doctor View kholein')} <ArrowRight size={16}/>
          </button>
        </div>
      </div>
      <div className="home-guide">
        <div className="home-guide-portrait">
          <DoctorAvatar compact followPointer/>
        </div>
        <div className="home-guide-caption">
          <div><strong>{avatarName}</strong><small>{t('AI report guide','AI report guide')}</small></div>
          <button type="button" className="home-guide-action" onClick={onGuide}>
            <MessageCircle size={16}/> {t(`Talk to ${avatarName}`,`${avatarName} se baat karein`)}
          </button>
        </div>
      </div>
    </section>

    <div className="home-dashboard">
      <section className="home-card home-reports" aria-labelledby="home-report-title">
        <div className="home-card-head">
          <h2 id="home-report-title">{t('Your reports','Aapki reports')}</h2>
          {!!reports.length&&<button type="button" className="home-text-action" onClick={onReports}>
            {t('View all','Sab dekhein')} <ArrowUpRight size={15}/>
          </button>}
        </div>
        {!!reports.length&&<fieldset className="home-segments">
          <legend className="home-sr-only">{t('Filter reports','Reports filter karein')}</legend>
          {([['all','All','Sab'],['current','Current','Abhi ki'],['past','Past','Purani']] as const).map(([key,en,hi])=>
            <label key={key}>
              <input type="radio" name="home-report-filter" checked={filter===key} onChange={()=>setFilter(key)}/>
              <span>{t(en,hi)}</span>
            </label>
          )}
        </fieldset>}
        {visibleReports.length>0?<ul className="home-report-list">
          {visibleReports.slice(0,4).map(report=><li key={report.id}>
            <button type="button" onClick={()=>onReport(report)}>
              <span className="home-icon"><FileText size={20}/></span>
              <span><strong>{report.name}</strong><small>{report.date||t('Date unknown','Tareekh maloom nahi')}{report.isPast&&` · ${t('Past report','Purani report')}`}</small></span>
              <ArrowRight size={17}/>
            </button>
          </li>)}
        </ul>:<div className="home-empty">
          <span className="home-icon"><FolderOpen size={21}/></span>
          <div><strong>{reports.length?t('No reports in this filter','Is filter mein koi report nahi'):t('No reports yet','Abhi koi report nahi')}</strong>
            <p>{reports.length?t('Choose another filter to see your reports.','Apni reports dekhne ke liye doosra filter chunein.'):t('Add a PDF or photo, or type the values from your lab report.','PDF ya photo jodein, ya report ke values type karein.')}</p></div>
        </div>}
        <div className="home-card-footer">
          <button type="button" className="home-text-action" onClick={onManual}><PenLine size={16}/> {t('Enter results manually','Results khud bharein')}</button>
          {reports.length>=2&&<button type="button" className="home-text-action" onClick={onCompare}><Columns2 size={16}/> {t('Compare reports','Reports compare karein')}</button>}
        </div>
      </section>

      <section className="home-card home-planner" aria-labelledby="home-planner-title">
        <div className="home-card-head">
          <h2 id="home-planner-title">{t('Visit planner','Visit ki taiyaari')}</h2>
          <CalendarDays size={18} aria-hidden="true"/>
        </div>
        <fieldset className="home-segments">
          <legend className="home-sr-only">{t('Choose how to prepare','Taiyaari ka tareeka chunein')}</legend>
          <label><input type="radio" name="home-visit-mode" checked={usingReports} onChange={()=>setVisitMode('reports')}/><span>{t('Lab reports','Lab reports')}</span></label>
          <label><input type="radio" name="home-visit-mode" checked={!usingReports} onChange={()=>setVisitMode('symptoms')}/><span>{t('Symptoms only','Sirf symptoms')}</span></label>
        </fieldset>
        <div className="home-plan-detail" aria-live="polite">
          <h3>{usingReports?t('Summarize your results','Results ki summary banaayein'):t('Describe how you feel','Bataayein aap kaisa mehsoos kar rahe hain')}</h3>
          <p>{usingReports
            ?t('Choose the reports and history you want your doctor to see.','Doctor ko dikhane ke liye reports aur history chunein.')
            :t('Answer a few questions to prepare a symptom note for your doctor.','Doctor ke liye symptom note banaane ke liye kuch sawaalon ke jawaab dein.')}</p>
        </div>
        <button type="button" className="home-plan-action" onClick={usingReports&&!reports.length?onUpload:()=>onDoctor(visitMode)}>
          {usingReports
            ?reports.length?t('Prepare with reports','Reports se taiyaari karein'):t('Upload a lab report','Lab report upload karein')
            :t('Start symptom interview','Symptom interview shuru karein')} <ArrowRight size={17}/>
        </button>
      </section>
    </div>
    <section className="home-card home-telegram" aria-labelledby="home-telegram-title">
      <div>
        <h2 id="home-telegram-title">{t('Prepare your visit on Telegram','Telegram par visit ki taiyaari karein')}</h2>
        <a className="home-text-action" href="https://t.me/Lab_Talk4ReportBot" target="_blank" rel="noopener noreferrer">
          <span>@LAB_TALK4REPORTBOT</span> <ArrowUpRight size={15} aria-hidden="true"/>
        </a>
        <ol>
          <li>{t('Scan the code or open the bot link, then send','Code scan karein ya bot link kholein, phir bhejein')} <code>/visit</code>.</li>
          <li>{t('Choose Fictional demo, Use my web records, or Continue without records.','Fictional demo, Use my web records, ya Continue without records chunein.')}</li>
          <li>{t('Answer the questions, review your summary, and tap Send my PDF.','Sawaalon ke jawaab dein, summary dekhein, aur Send my PDF par tap karein.')}</li>
        </ol>
        <p>{t('For web records, open Doctor View → Share records with Telegram. Enter the code from your chat, confirm your selection, then tap Continue in Telegram.','Web records ke liye Doctor View → Share records with Telegram kholein. Chat ka code daalein, selection confirm karein, phir Telegram mein Continue par tap karein.')}</p>
      </div>
      <div className="home-telegram-qr">
        <img src="/telegram-bot-qr.png" alt={t('QR code for the LabTalk Telegram bot','LabTalk Telegram bot ka QR code')} width={1170} height={2532} loading="lazy"/>
      </div>
    </section>
    <div className="home-footnote">
      <ShieldCheck size={19}/>
      <p>{t('Saathi explains report terms and helps you prepare for a medical visit. Discuss abnormal or concerning results with a qualified healthcare professional.','Saathi report ke shabd samjhaata hai aur doctor visit ki taiyaari mein madad karta hai. Abnormal ya chinta waale results par qualified healthcare professional se baat karein.')}</p>
    </div>
  </div>
}
