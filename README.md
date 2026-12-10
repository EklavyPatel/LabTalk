# LabTalk

**Understand a blood report. Prepare for the appointment. Bring a summary you’ve reviewed.**

LabTalk is a solo hackathon project for patients and caregivers. It turns routine CBC reports, symptoms, and questions into an editable visit brief in English or Hinglish. You can save the brief as a PDF on the web or receive it in a private Telegram chat.

[Open the live app](https://labtalk.pages.dev/) · [Open the Telegram bot](https://t.me/Lab_Talk4ReportBot) · [Download a fictional CBC](public/fixtures/fictional-cbc.pdf)

![LabTalk homepage with the visit planner, Saathi guide, and Telegram tutorial](docs/labtalk-home.png)

## Try it in two minutes

1. **Review a report.** Open LabTalk and select **Try a fictional sample**. Select **Hemoglobin** to see the source. Find **MCV**, which has no printed range and stays **Unable to compare**. Open **Compare reports** to see the two dates and each lab range.
2. **Prepare the visit.** In **Saathi guide**, select **Unknown-medicine allergy** and confirm the wording. Add a question about the earlier follow-up plan. Open **Doctor View** to check what will appear in the PDF.
3. **Get a PDF in Telegram.** Open **@LAB_TALK4REPORTBOT**, send `/visit`, and select **Fictional demo**. Answer or skip the questions, review the draft, then tap **Send my PDF**.

**Try the web-to-Telegram handoff.** Exit the fictional workspace, upload the [fictional CBC fixture](public/fixtures/fictional-cbc.pdf) under your personal workspace, and confirm the extracted rows. In Telegram, choose **Use my web records**. Enter the code under **Doctor View → Share records with Telegram** in the same browser profile, choose what to share, and confirm. Return to Telegram and tap **Continue**. The homepage has the bot link, QR code, and instructions.

## What it does

| Feature | What to look for |
| --- | --- |
| **Input and review** | Upload a PDF or image, scan locally or opt in to Gemini, or enter values manually. Compare each editable row against its source page and line when available. Confirm rows individually or together. |
| **Understand and compare** | See plain-language CBC explanations, lab-printed flags, and deterministic range comparisons. Compare equivalent tests with matching units across dates. Missing or ambiguous ranges stay unresolved. |
| **Prepare for a visit** | Add conditions, allergies, dated notes, and questions. Keep patient recollections and clinician notes attributed. Use the symptom interview if you have no report. |
| **Saathi guide** | Use guided text in English or Hinglish. Optional Gemini helps route questions and transcribe audio. The animated guide reads replies using a browser voice. |
| **Doctor View and Telegram** | Edit the reason, select items, and preview the brief before printing or saving. Start a private Telegram visit with fictional, paired, or no records. Review before requesting the download. |

LabTalk explains the report’s printed information and helps patients prepare questions for a qualified healthcare professional. Medical decisions belong with the clinician. The guide directs possible emergencies to urgent local help. [MedlinePlus CBC glossary](https://medlineplus.gov/lab-tests/complete-blood-count-cbc/)

## How it works

```mermaid
flowchart LR
    A["PDF, photo, or manual entry"] --> B["Review against the original"]
    B --> C["Doctor View"]
    C --> D["Browser print or PDF"]
    C --> E["Pair selected records"]
    E --> F["Private Telegram visit via n8n"]
    F --> G["Review and receive PDF"]
```

**Web** uses React, TypeScript, and Vite. PDF.js and Tesseract run in the browser for local extraction. An optional Gemini integration drafts extracted fields, supports the guide, and helps organize visit notes.

**Telegram** uses n8n to relay private messages to Cloudflare Pages Functions. D1 keeps temporary visit state, and the Cloudflare Browser Run binding renders the requested PDF. The Telegram visit flow works without Gemini.

## Run locally

Use Node.js **22.13+** and npm.

```sh
npm install
npm run dev
```

Open the URL Vite prints, normally `http://localhost:5173`. The fictional case, manual entry, local PDF/OCR extraction, Doctor View, and browser export are available without an API key.

<details>
<summary><strong>Optional Gemini setup</strong></summary>

Set `GEMINI_API_KEY` in the ignored `.env` file and restart Vite. Set `GEMINI_MODEL` to override the server’s default, `gemini-3.1-flash-lite`. Gemini 3.5 Flash-Lite has also been verified on the hosted app with guide and fictional-file scan requests.

The hosted app allows 20 Gemini requests per minute per client IP across the four AI endpoints. The database stores a hash scoped to that minute. A later request clears expired counters.

**Scan with Gemini** sends the selected file to Google and accepts files up to 12 MiB. Gemini chat sends the submitted message, previous action category if present, and selected test name if included. The visit-draft and interview features send the selected fields or answers needed for the draft. Opt in using fictional or redacted data. [Gemini API terms](https://ai.google.dev/gemini-api/terms)

For voice, open LabTalk on HTTPS or localhost, enable Gemini, and select **Start microphone**. **Stop and transcribe** sends the clip. Recording also ends and transcribes at 20 seconds. **Cancel microphone** discards the clip. Use the browser’s site permissions and **Retry microphone** if access is denied. [Browser microphone requirements](https://developer.mozilla.org/en-US/docs/Web/API/MediaDevices/getUserMedia)

</details>

<details>
<summary><strong>Deploy Pages and connect Telegram</strong></summary>

1. Connect the repo in Cloudflare Pages. Use production branch `main`, Node 22, `npm run build`, and output directory `dist`. Pages Functions serve the API from the same deployment. [Pages Git integration](https://developers.cloudflare.com/pages/get-started/git-integration/)
2. Bind a D1 database as `VISITS_DB`. For another Cloudflare account, replace the database ID in [wrangler.jsonc](wrangler.jsonc). Apply pending migrations before deploying with `npx wrangler d1 migrations apply labtalk-visits --remote`. Use the configured `BROWSER` binding and compatibility date for PDF rendering. [Pages Functions bindings](https://developers.cloudflare.com/pages/functions/bindings/)
3. Store `REPORT_SAATHI_N8N_TOKEN` as a production secret. Add `GEMINI_API_KEY` and optionally `GEMINI_MODEL` if enabling Gemini. A Browser Run REST fallback can use `CF_ACCOUNT_ID` and `CF_BROWSER_RENDERING_TOKEN` with Browser Run Edit permission. [Browser Run PDF](https://developers.cloudflare.com/browser-run/quick-actions/pdf-endpoint/)
4. Import the [n8n workflow](integrations/report-saathi.n8n.json). Set the two HTTP Request URLs to the Pages HTTPS origin with paths `/api/integrations/telegram/event` and `/api/integrations/telegram/pdf`. Use one Header Auth credential with name `Authorization` and value `Bearer <REPORT_SAATHI_N8N_TOKEN>`, substituting the actual secret. Keep the bot token in n8n’s Telegram credential. Disable saved payloads and publish the workflow.

For a local Telegram service on Linux, install `gjs gir1.2-pango-1.0 fonts-noto-core poppler-utils`. Set `REPORT_SAATHI_N8N_TOKEN` in the ignored `.env`, run `npm run build && npm start -- --port 4173 --strictPort`, and give n8n a reachable HTTPS endpoint. The local server also accepts the legacy `N8N_SERVICE_TOKEN` variable.

</details>

## Verification and limits

- **Verified flows** include the browser walkthrough with local PDF extraction, scanned-PDF and PNG OCR, data deletion, and a one-page sample export. Live checks also covered Gemini guide and fictional-file extraction, plus Telegram PDF delivery and web record pairing. Hardware microphones and printers remain unverified.
- **Extraction limits** include handwritten text, rotated scans, low contrast, multi-column layouts, unusual number formats, and spacing in units and ranges. Review every value against the source. For password-protected files, use an unlocked copy or manual entry.
- **Data handling** defaults to a temporary browser session. Saving history on the device is opt-in. Only selected records are shared when pairing with Telegram. Pairing codes expire after 10 minutes, active visits after 30 minutes, and PDF fetch access after 5 minutes. Telegram update IDs and replay responses can remain for up to 24 hours. The Pages service removes expired entries on a later visit request, and D1 backup retention applies. Deleting local records leaves copies already delivered or exported with their recipients.

<details>
<summary><strong>Run the checks</strong></summary>

Install `gjs gir1.2-pango-1.0 fonts-noto-core poppler-utils` on Debian or Ubuntu for the local PDF tests.

```sh
npm run lint
npm run typecheck
npm test
npm run build
```

With the dev server running, use Playwright Chromium to run the browser walkthrough.

```sh
npx playwright install chromium
REPORT_SAATHI_URL=http://localhost:5173 node tests/browser-walkthrough.mjs
```

Set `CHROME_PATH` to use an existing Chromium binary. With the Telegram service running and its token in the shell environment, run `python3 tests/telegram-smoke.py`. Set `REPORT_SAATHI_URL` to target another deployment.

</details>

The bundled avatar is based on Microsoft Rocketbox. [Avatar attribution](public/avatar/LICENSE.txt)
