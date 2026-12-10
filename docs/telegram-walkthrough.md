# A fictional Telegram visit

This transcript records a local run of the LabTalk bot handler. The answers are fictional. The PDF was produced by the local renderer from this visit. [Open the visit PDF](telegram-fictional-visit.pdf)

## Conversation

**Patient** · /visit

**LabTalk**

> Which records would you like to use?

Buttons: Fictional demo · Use my web records · Continue without records · Cancel

**Patient** · Fictional demo

**LabTalk**

> Saathi · AI report guide
> What brings you to the doctor? / Doctor se kyun milna hai?
> Fictional demo
> Answer in English or Hinglish.

Buttons: Skip · Back · Cancel

**Patient** · I want to review the changes between my two reports.

**LabTalk**

> Any allergy or past history to include? / Koi allergy ya purani baat batani hai?
> Fictional demo
> Answer in English or Hinglish.

Buttons: Skip · Back · Cancel

**Patient** · Mujhe ek medicine se allergy hai, naam yaad nahi.

**LabTalk**

> What would you like to ask the clinician? / Doctor se kya poochna hai?
> Fictional demo
> Answer in English or Hinglish.

Buttons: Skip · Back · Cancel

**Patient** · Does my earlier follow-up plan still apply?

**LabTalk**

> Review 1/1 · Check your details before sending.
> 
> Doctor View · Fictional demo
> Patient-reviewed visit preparation
> 
> Reason for today’s visit
> I want to review the changes between my two reports.
> 
> Allergies and reactions
> Patient reports a medicine allergy. Medicine name unknown. Reaction not provided. · Patient recollection · Date unknown
> 
> Past conditions and dated notes
> Follow up after the next CBC to review both reports. · Clinician’s written note · 2026-08-15
> 
> Selected report values
> Fictional CBC report · 2026-08-12 · Hemoglobin · 12.1 g/dL · Printed range: 12.0–15.5 · Within printed range · Report page 1
> Fictional CBC report · 2026-08-12 · White blood cells · 7.2 10³/µL · Printed range: 4.0–11.0 · Within printed range · Report page 1
> Fictional CBC report · 2026-10-14 · Hemoglobin · 11.8 g/dL · Printed range: 12.0–15.5 · Below printed range · Lab flag: Low · Report page 1
> Fictional CBC report · 2026-10-14 · White blood cells · 6.8 10³/µL · Printed range: 4.0–11.0 · Within printed range · Report page 1
> 
> Questions for the clinician
> Does my earlier follow-up plan still apply? · Patient recollection · Date unknown
> 
> About this summary
> Discuss abnormal or concerning results with a qualified healthcare professional.
> 

Buttons: Edit answers · Cancel · Send my PDF

**Patient** · Send my PDF

**PDF output** · [Doctor View · Fictional demo](telegram-fictional-visit.pdf)

## Verify the implementation

The [Telegram integration tests](../tests/telegram.test.mjs) exercise the visit, answer edits, pairing, PDF access, and expiry. The [n8n workflow](../integrations/report-saathi.n8n.json) connects the live Telegram bot to the event and PDF endpoints.
