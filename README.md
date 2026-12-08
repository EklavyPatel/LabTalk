# LabTalk

A local-first, bilingual CBC report workspace for preparing a medical visit. No account, database, or AI key is required. The application uses React, TypeScript and Vite. Next.js was unavailable in the offline build environment.

## Run locally

Use Node.js 22.13+ and npm. From the repository root run:

```sh
npm install
npm run dev
```

Open the local URL printed by Vite (normally http://localhost:5173). For a production bundle use `npm run build && npm start`. Run `npm test`, `npm run typecheck`, and `npm run lint` for automated checks.

## Two-minute walkthrough

1. Click **Try a fictional sample**. Select **Hemoglobin** to open its source line. MCV has no printed range and remains **Unable to compare**.
2. Open **Compare reports** for both dates, printed ranges and numeric changes.
3. Open **Saathi guide**, choose **Unknown-medicine allergy**, review the wording and press **Confirm and save**.
4. Choose **Ask about earlier follow-up** and confirm the question.
5. In **Doctor View**, edit the reason, select the items to include and choose **Print / Save as PDF**. Use A4 and the browser’s default scale. Exit the sample to return to personal records.

To exercise extraction, choose **Upload a report**, download the fictional sample PDF there, then select the downloaded file. Review and confirm its rows. Manual entry also works without a file.

## Data handling

Temporary sessions use browser memory. Reloading clears temporary work. Explicitly enabling **Save history on this device** stores confirmed personal report fields, their source lines, history entries and visit selections in localStorage. Anyone using the same browser profile can read this data. Raw uploads and previews stay in memory. Disabling history removes the stored copy. Delete an individual report from **My reports**, or use **Privacy & storage → Delete all saved data**. App deletion cannot remove previously exported PDFs or paper copies. The fictional workspace stays separate. There are no analytics.

## Extraction and comparisons

Bundled Mozilla PDF.js reads text PDFs locally. Image-only pages and PNG/JPEG files lazy-load bundled Tesseract.js, WebAssembly and an English language model from the app’s own origin. The browser processes the image locally. Both extraction paths work with a local server disconnected from the internet. Simple CBC rows and clearly labeled ISO report dates work best. Complex tables, handwritten notes, rotated scans, multi-column pages, low contrast and unusual decimal conventions require manual review. OCR can misread a plausible number. Compare the source and the printed flag before confirming. Password-protected PDFs require an unlocked copy or manual entry.

Ranges use confirmed numeric values and report-specific units. One-sided limits preserve strict and inclusive boundaries. Missing or ambiguous ranges stay unresolved. The guide uses a curated [MedlinePlus CBC glossary](https://medlineplus.gov/lab-tests/complete-blood-count-cbc/).

## Draft a visit brief in Doctor View

- **From lab reports and history** lets you pick the current lab report, an optional past report, and the relevant history items. Gemini suggests entries for the doctor. The app preserves exact lab values and flags and calculates numeric changes only for matching tests and units.
- **Describe symptoms without a report** starts with a general question. Choose **Continue with Gemini** for follow-up questions based on the answers, or **Continue on this device** for a local interview. Skip a question by leaving the answer blank. Choose **Finish and prepare summary** when you have said what you want the doctor to know. [MedlinePlus guidance for talking with your doctor](https://medlineplus.gov/talkingwithyourdoctor.html)
- Review the draft, edit or exclude details, then select **Add to Doctor View**. Check the resulting brief, then choose **Save symptom summary as PDF** and select **Save as PDF** in the browser’s print dialog. For lab reports, use **Print / Save as PDF** in the Doctor View header.


## Customize the guide

Open **Talk to Saathi → Rename** to set the guide’s display name. The app keeps this preference in the browser. **Reset** restores Saathi. The guide keeps its AI identity in the conversation.

The rigged 3D character, renderer, and preview are bundled locally. The character moves its arms and mouth while speaking. Devices without WebGL show the same character as a still preview. [Microsoft Rocketbox model attribution](public/avatar/LICENSE.txt)

## Optional Google Gemini

Put `GEMINI_API_KEY` in the ignored `.env` file and restart Vite. `GEMINI_MODEL` can override the default Gemini 3.1 Flash-Lite model. The dev and preview servers mount the API middleware. The key stays on the server.

- **Scan with Gemini** sends the selected file to Google to extract printed fields into a draft. Review the original and confirm each row. The scanner accepts different lab layouts and common PDF and photo encodings. Gemini requests accept up to 12 MiB. The browser converts additional photo formats it can decode. For larger files, use local extraction or create a smaller copy.
- **Gemini chat and microphone** lets you opt in to Google processing. Gemini matches questions to report explanations, comparisons and visit-preparation actions. Only your submitted message, the previous action category and the selected test name if enabled are sent for text requests. Saved history and full report contents are excluded from chat payloads.
- Press **Start microphone**, allow the browser’s permission prompt, then choose **Stop and transcribe** to send the clip to Google. Recording also ends and transcribes at 20 seconds. **Cancel microphone** discards an in-progress recording. You can edit the transcript before sending it as a chat message. Voice replies use browser speech synthesis with a local English or Hindi voice. Browser microphone access needs localhost or HTTPS.
- Use fictional or redacted data for the hackathon. Google’s data handling depends on the account and service terms. Personal reports can be scanned locally. [Google Gemini API terms](https://ai.google.dev/gemini-api/terms)

## If the microphone is blocked

- On the computer running the app, use the localhost address printed by Vite. On another device, use an HTTPS link. A plain HTTP address on your local network cannot access the microphone.
- Open the site controls next to the browser address bar, allow **Microphone** for this site, and select **Retry microphone**. If the browser asks you to reload after changing the setting, reload first. Check the operating system’s microphone permissions if the browser already shows **Allow**.
- Use **Check Gemini connection** if recording starts but transcription fails. [Browser microphone requirements](https://developer.mozilla.org/en-US/docs/Web/API/MediaDevices/getUserMedia)

## Browser verification

With the app running, install a Playwright browser with `npx playwright install chromium`, then run:

```sh
REPORT_SAATHI_URL=http://localhost:5173 node tests/browser-walkthrough.mjs
```

To use an existing Chromium installation, also set `CHROME_PATH` to its executable path. The walkthrough exercises the sample, one-page PDF, mobile layout, upload recovery, temporary work, device storage and deletion. The fixture is available at [public/fixtures/fictional-cbc.pdf](public/fixtures/fictional-cbc.pdf).

The original workspace walkthrough passed in Chromium, including local text-PDF extraction, scanned-PDF OCR, PNG OCR, manual recovery, and a one-page sample PDF. Chromium checks also covered the redesigned workspace, live Gemini chat and visit drafts, and audio recording with synthetic input. Physical microphones and hardware printing were not verified.

## Private Telegram visits through n8n

The three-question visit works without Gemini. A patient can choose the fictional CBC case, continue with no records, or pair selected personal records from **Doctor View → Share records with Telegram**. The same confirmed-row selection logic powers both Doctor Views. Existing personal histories stay on the device until the patient explicitly shares a selection. Telegram and n8n receive the conversation, preview and delivered file. Patients can send **/cancel** to discard a draft. Messages and downloaded or delivered files remain in Telegram.

### Run the visit service

Use one persistent Linux **Node.js 22.13+** process with the full repository, including the server renderer. Install PDF dependencies (Debian/Ubuntu example):

```sh
sudo apt-get install gjs gir1.2-pango-1.0 fonts-noto-core poppler-utils
npm install
npm run build
npm start -- --port 4173 --strictPort
```

The local Vite server also accepts the legacy **N8N_SERVICE_TOKEN**. Cloudflare Pages reads **REPORT_SAATHI_N8N_TOKEN**. Before starting, set **REPORT_SAATHI_N8N_TOKEN** to a long random secret in the server environment or the ignored root .env. Restart after changes. Set the same value in an n8n **Header Auth** credential, header name **Authorization**, value **Bearer** followed by a space and the secret. Keep the Telegram bot token in an n8n **Telegram API** credential only. The example environment file contains empty variable names. For local development, `npm run dev` mounts the same routes, normally on port 5173.

Use HTTPS in front of the app and n8n. Serve the web app and its API on the same origin. Keep the app process behind the reverse proxy. Serving only dist/ omits the API. The workflow defaults to http://report-saathi:4173 on a private container network with the app at hostname report-saathi. Change the two HTTP Request node URLs to the address reachable **from n8n**. For n8n Cloud use the HTTPS app URL. Configure the proxy upstream Host as report-saathi, or set __VITE_ADDITIONAL_SERVER_ALLOWED_HOSTS to the public app hostname. Telegram needs access to the n8n HTTPS webhook, including a correctly configured n8n WEBHOOK_URL behind a proxy.

### Connect n8n

1. Import [the workflow](integrations/report-saathi.n8n.json). Select your Telegram credential in each Telegram node and the Header Auth credential in both HTTP Request nodes. Configure the two service URLs.
2. Keep successful, failed, manual and in-progress execution storage disabled as configured. Use an instance without payload logging, request-body tracing, data pinning or workflow error forwarding. Use fictional information in the editor. The application does not log the conversation or files.
3. Publish/activate the workflow. In a private chat with the bot send **Kal doctor ke paas jaana hai, meri summary bana do.** Choose **Fictional demo**, answer or skip the three questions, edit the preview, then tap **Send my PDF**. Long previews have page buttons. The file is delivered as **Doctor-Visit-Summary.pdf**. Telegram group chats and attachment-only updates are ignored. Upload personal report files in the web app for review, then pair their confirmed values.
4. For web pairing, use the same browser tab if the personal data is temporary, or the same browser profile for opted-in saved history. Enter the code from your own private chat, choose individual reports and history entries, inspect the exact text and confirm. Return to Telegram and tap **Continue**.

An example fictional n8n event, with REPORT_SAATHI_N8N_TOKEN already set in the calling shell:

```sh
curl -sS http://localhost:4173/api/integrations/telegram/event \
  -H "Authorization: Bearer $REPORT_SAATHI_N8N_TOKEN" -H 'Content-Type: application/json' \
  -d '{"updateId":"example-1","chatId":"example-private","userId":"example-user","chatType":"private","kind":"message","text":"/cancel","callbackData":""}'
```

First response:

```json
{"action":"reply","text":"Draft discarded. A PDF already delivered stays in Telegram. /visit starts again.","buttons":[]}
```

Use a fresh updateId for each new event. A duplicate returns its original response without changing the visit. With the app running, simulate the entire fictional visit and inspect the returned PDF with `python3 tests/telegram-smoke.py` (set REPORT_SAATHI_N8N_TOKEN in the shell and optionally REPORT_SAATHI_URL). Use `npm test` to exercise all three paths, expiry, duplicate callbacks, longer PDFs and access controls.

### Retention and delivery

The single service process holds visits in memory for 30 minutes from start, pairing codes for 10 minutes, and authorized PDF content for 5 minutes from confirmation. Expired entries are rejected immediately and swept every 30 seconds. Restarting the service discards its memory. Codes are single-use with a 10-attempt limit per connecting IP and a shared limit of 200 per 10 minutes. A reverse proxy may share an IP budget across users. Opaque button values are replaced on each screen. Telegram update IDs and their original responses, which can contain preview text, are retained for up to 24 hours for replay. PDF fetches require both original IDs and Bearer authentication. The workflow retries fetching bytes up to three times and avoids retrying an ambiguous Telegram document send. After a failed delivery or service restart, a patient can start a new visit.

## Deploy LabTalk to Cloudflare Pages with D1

In Cloudflare **Workers & Pages**, create a **Pages** project and import the GitHub repository `EklavyPatel/LabTalk`. Grant the Cloudflare GitHub App access to that repository. Set the production branch to `main`, build command to `npm run build`, output directory to `dist`, and leave the root directory at the repository root. Use Node 22 for the build. Pages Functions in `functions/api` serve the API on the same origin as the web app. [Cloudflare Pages Git integration](https://developers.cloudflare.com/pages/get-started/git-integration/)

The repository's Wrangler config binds the `labtalk-visits` D1 database as `VISITS_DB`. For a different Cloudflare account, create a database there and replace the database ID before deployment. Initialize a new database with `npx wrangler d1 migrations apply labtalk-visits --remote`. [Pages Functions D1 bindings](https://developers.cloudflare.com/pages/functions/bindings/#d1-databases)

Set these values under **Settings → Variables and Secrets** before deploying the features that use them.

| Setting | Used for |
| --- | --- |
| `REPORT_SAATHI_N8N_TOKEN` | Secret shared with the n8n Header Auth credential |
| `CF_ACCOUNT_ID` | Cloudflare account for the optional Browser Run REST fallback |
| `CF_BROWSER_RENDERING_TOKEN` | Secret for a scoped Cloudflare API token with **Browser Run – Edit**, optional REST fallback when the Browser Run binding is unavailable |
| `GEMINI_API_KEY` | Optional secret for the web guide, scanning, and transcription |
| `GEMINI_MODEL` | Optional Gemini model override |

Point the two HTTP Request nodes in the n8n workflow at the Pages HTTPS URL. The Telegram bot credential stays in n8n. Run the fictional smoke test against the public Pages URL with `REPORT_SAATHI_URL` and `REPORT_SAATHI_N8N_TOKEN` set in the shell. The `BROWSER` binding in Wrangler config connects Pages to Browser Run without an API token. Browser Run receives escaped summary HTML after the patient requests a Telegram PDF. [Cloudflare Browser Run PDF endpoint](https://developers.cloudflare.com/browser-run/quick-actions/pdf-endpoint/)

On Pages, D1 stores only data used by the temporary Telegram workflow. Web records remain on the device until the user explicitly selects and shares them. The same visit and PDF expiry limits apply. Pages removes expired entries on the next visit API request, and D1's own backup retention applies to earlier database versions. This demo stores the active state in one D1 row with revision checks to prevent concurrent requests from overwriting each other.
