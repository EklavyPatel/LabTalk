# LabTalk

LabTalk helps patients and caregivers turn a complete blood count (CBC) report into a brief for their next doctor visit. Check each value against the original, add symptoms or questions in English or Hinglish, and choose what goes into the PDF. I built LabTalk as a solo hackathon project.

[Try the live app](https://labtalk.pages.dev/) · [Preview a Telegram visit](docs/telegram-walkthrough.md) · [Open the Telegram bot](https://t.me/Lab_Talk4ReportBot) · [Get the fictional CBC](public/fixtures/fictional-cbc.pdf)

## Try a visit in two minutes

The web demo works with fictional records and without an API key.

1. Open **Try a fictional sample**. Select **Hemoglobin** to see the line it came from. Look at **MCV**. The lab supplied a value but omitted its reference range, so LabTalk shows **Unable to compare**.
2. Open **Compare reports** to see hemoglobin change from **12.1 to 11.8 g/dL** across two dates. Each report keeps its own printed range.
3. In **Saathi guide**, choose **Ask about earlier follow-up**. Edit the question or select **Confirm and save**. Open **Doctor View** to see it alongside the selected results, then choose **Print / Save as PDF**.

![LabTalk overview with report upload, the visit planner, and the Saathi guide](docs/labtalk-home.png)

## Bring your own report

Upload a PDF or photo, or enter a row manually. PDF.js reads text from PDFs. Tesseract reads scanned pages and images on the device. Review the extracted test name, result, unit, range, and flag before confirming. Across dates, LabTalk compares confirmed numeric values when the test and unit match unambiguously.

If you have symptoms but no report, choose **Symptoms only** in the visit planner. You can add allergies, conditions, and questions to the brief. A remembered instruction keeps its patient attribution, so the doctor can distinguish it from a written clinician note.

LabTalk explains printed results and helps you prepare questions. A qualified healthcare professional makes medical decisions. The guide directs possible emergencies to urgent local help. [MedlinePlus overview of the CBC](https://medlineplus.gov/lab-tests/complete-blood-count-cbc/)

## Try Telegram

You can inspect a complete fictional visit right here on GitHub, including the English and Hinglish prompts, the patient’s answers, and the summary they review before requesting a PDF. The transcript and file come from the same local run of the bot handler. [Read the conversation](docs/telegram-walkthrough.md) · [Open its PDF](docs/telegram-fictional-visit.pdf)

For a standalone demo, send `/visit` in the bot’s private chat and choose **Fictional demo**. Answer or skip the prompts, review the draft, then tap **Send my PDF**. [Start a private chat](https://t.me/Lab_Talk4ReportBot)

<details>
<summary>Share selected records from the web app</summary>

1. Exit the fictional workspace. Choose **Enter results manually**, add a made-up result, confirm the row, and save. Importing the bundled PDF opens the separate fictional workspace, where pairing is hidden.
2. In Telegram, send `/visit` and choose **Use my web records** to receive a pairing code.
3. In the browser holding your records, open **Doctor View → Share records with Telegram**. Enter the code, choose the items, select **Preview selection**, and review them before confirming.
4. Return to Telegram and tap **Continue**. Review the visit brief before requesting the PDF.

</details>

## How it works

The web app uses React, TypeScript, and Vite. Local extraction, report comparison, and browser PDF export work without Gemini. With opt-in, Gemini can extract report fields, route guide questions, transcribe audio, and help organize visit notes.

For Telegram, n8n relays private messages to Cloudflare Pages Functions. D1 stores temporary visit state. Cloudflare Browser Run renders the reviewed brief as a PDF. The Telegram visit flow works independently of Gemini.

## Run locally

Use Node.js **22.13+** and npm.

```sh
npm ci
npm run dev
```

Open the URL Vite prints, normally `http://localhost:5173`. The fictional case, manual entry, local PDF/OCR extraction, Doctor View, and browser export are available without an API key.

<details>
<summary><strong>Optional Gemini setup</strong></summary>

If you already have a `.env`, edit it. For a new setup, copy `.env.example` to `.env`. Set `GEMINI_API_KEY`, and restart Vite. Set `GEMINI_MODEL` to override the server’s default, `gemini-3.1-flash-lite`. Gemini 3.5 Flash-Lite has also been verified on the hosted app with guide and fictional-file scan requests.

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

## Verification

| Check | Evidence |
| --- | --- |
| Report review and export | Chromium imports the four-row fictional CBC, checks the values and confirmation step, exercises keyboard navigation and device-history deletion, and verifies a one-page sample PDF. [Browser walkthrough](tests/browser-walkthrough.mjs) |
| Comparison and upload handling | Tests cover duplicate test names, mismatched units, unreadable uploads, and mandatory review of Gemini-extracted rows. [Comparison tests](tests/model.test.mjs) · [Upload tests](tests/upload.test.mjs) |
| Service boundaries | Tests cover Gemini rate limits, Telegram pairing origins, PDF access, and renderer failures. [Pages tests](tests/pages.test.mjs) · [Pairing tests](tests/pair-origin.test.mjs) · [Telegram tests](tests/telegram.test.mjs) |

The latest local verification passed 41 Node tests, lint, type-checking, the production build, and the Chromium walkthrough. Earlier checks also exercised scanned-PDF and PNG OCR, hosted Gemini extraction, Telegram PDF delivery, and web record pairing. Hardware microphones and physical printers remain unverified.

<details>
<summary><strong>Run the checks</strong></summary>

Install `gjs gir1.2-pango-1.0 fonts-noto-core poppler-utils` on Debian or Ubuntu for the local PDF tests.

```sh
npm run lint
npm run typecheck
npm test
npm run build
```

The [GitHub Actions workflow](.github/workflows/checks.yml) runs lint, coverage, the build, and the browser walkthrough on pushes and pull requests. Run `npm run test:coverage` for line, branch, and function coverage of the application modules loaded by the Node tests. The Chromium walkthrough separately checks keyboard navigation, PDF import, row confirmation, and one-page export. Run it with the dev server running.

```sh
npx playwright install chromium
REPORT_SAATHI_URL=http://localhost:5173 node tests/browser-walkthrough.mjs
```

Set `CHROME_PATH` to use an existing Chromium binary. With the Telegram service running and its token in the shell environment, run `python3 tests/telegram-smoke.py`. Set `REPORT_SAATHI_URL` to target another deployment.

</details>

## Privacy and extraction limits

- **Extraction limits** include handwritten text, rotated scans, low contrast, multi-column layouts, unusual number formats, and spacing in units and ranges. Review every value against the source. For password-protected files, use an unlocked copy or manual entry.
- **Data handling** defaults to a temporary browser session. Saving history on the device is opt-in. Only selected records are shared when pairing with Telegram. Pairing codes expire after 10 minutes, active visits after 30 minutes, and PDF fetch access after 5 minutes. Telegram update IDs and replay responses can remain for up to 24 hours. The Pages service removes expired entries on a later visit request, and D1 backup retention applies. Deleting local records leaves copies already delivered or exported with their recipients.

The bundled avatar is based on Microsoft Rocketbox. [Avatar attribution](public/avatar/LICENSE.txt)
