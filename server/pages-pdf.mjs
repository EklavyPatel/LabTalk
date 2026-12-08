const escape = value => value.replace(/[&<>"']/g, ch => ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'}[ch]))

export function documentHtml(sections) {
  const body = sections.map(({heading,lines}) =>
    '<section><h2>'+escape(heading)+'</h2>'+lines.map(line=>'<p>'+escape(line)+'</p>').join('')+'</section>').join('')
  return '<!doctype html><html lang="en"><meta charset="utf-8"><title>Doctor Visit Summary</title>'+
    '<style>@page{size:A4;margin:14mm}body{font:12px sans-serif;color:#182738}h2{font-size:15px;margin:12px 0 4px;break-after:avoid}p{white-space:pre-wrap;overflow-wrap:anywhere;margin:2px 0 5px;orphans:2;widows:2}</style>'+
    '<body>'+body+'</body></html>'
}

export async function pagesPdf(sections, env, request = fetch) {
  const options = {html:documentHtml(sections),pdfOptions:{preferCSSPageSize:true}}
  const response = typeof env.BROWSER?.quickAction === 'function'
    ? await env.BROWSER.quickAction('pdf', options)
    : await renderViaApi(options, env, request)
  if (!response.ok || !response.headers.get('content-type')?.startsWith('application/pdf')) throw new Error('PDF rendering unavailable')
  return response.arrayBuffer()
}

async function renderViaApi(options, env, request) {
  if (!env.CF_BROWSER_RENDERING_TOKEN || !env.CF_ACCOUNT_ID) throw new Error('PDF rendering unavailable')
  const url = 'https://api.cloudflare.com/client/v4/accounts/'+encodeURIComponent(env.CF_ACCOUNT_ID)+'/browser-rendering/pdf'
  return request(url, {
    method: 'POST',
    headers: {Authorization:'Bearer '+env.CF_BROWSER_RENDERING_TOKEN, 'Content-Type':'application/json'},
    body: JSON.stringify(options),
    signal: AbortSignal.timeout(15000)
  })
}
