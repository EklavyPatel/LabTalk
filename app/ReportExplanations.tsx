import { BookOpen, ShieldCheck } from 'lucide-react'
import { explain, glossarySource } from './glossary'
import './report-explanations.css'

export function MedicalDisclaimer({lang}:{lang:string}){
  const hi=lang==='Hinglish'
  return <aside className="medical-disclaimer" aria-label={hi?'Medical jaankari ki seema':'Medical disclaimer'}>
    <ShieldCheck size={19} aria-hidden="true"/>
    <div>
      <strong>{hi?'Sirf jaankari ke liye':'For information only'}</strong>
      <p>{hi
        ?'LabTalk medical advice ya diagnosis nahi deta. Abnormal ya chinta waale results par ek qualified healthcare professional se baat karein.'
        :'LabTalk does not provide medical advice or a diagnosis. Discuss abnormal or concerning results with a qualified healthcare professional.'}</p>
    </div>
  </aside>
}

export function ReportExplanations({names,lang,compact=false}:{names:string[];lang:string;compact?:boolean}){
  const hi=lang==='Hinglish'
  const tests=new Map<string,string>()
  for(const name of names){
    const key=name.trim().toLowerCase()
    if(key&&!tests.has(key))tests.set(key,name)
  }
  if(!tests.size)return null
  const Heading=compact?'h4':'h3'
  return <section className={compact?'test-explanations test-explanations-compact':'test-explanations'}>
    <Heading><BookOpen size={17} aria-hidden="true"/>{hi?'Yeh tests kya naapte hain':'What these tests measure'}</Heading>
    <dl>{[...tests.values()].map(name=><div key={name}>
      <dt>{name}</dt>
      <dd>{explain(name,lang)}</dd>
    </div>)}</dl>
    <a href={glossarySource} target="_blank" rel="noreferrer">{hi?'CBC ki jaankari · MedlinePlus':'CBC explanations · MedlinePlus'}</a>
  </section>
}
