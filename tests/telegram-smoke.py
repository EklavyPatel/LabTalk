"""Simulate n8n against a running service using fictional data only."""
import http.client
import json
import os
import secrets
import subprocess
import tempfile
from urllib.parse import urlsplit

def smoke(conn, token):
    prefix = '/api/integrations/telegram/'
    def request(route, body, credential=token, status=200):
        headers = {'Authorization': 'Bearer ' + credential, 'Content-Type': 'application/json'}
        conn.request('POST', prefix + route, json.dumps(body), headers)
        res = conn.getresponse()
        data = res.read()
        assert res.status == status, (route, res.status)
        return data if res.getheader('Content-Type') == 'application/pdf' else json.loads(data)

    run = 'sim-' + secrets.token_hex(8)
    context = {'chatId': run, 'userId': run, 'chatType': 'private'}
    def event(text='', callback=''):
        return request('event', dict(context, updateId=secrets.token_hex(12),
                       kind='callback' if callback else 'message', text=text, callbackData=callback))
    def press(prompt, name):
        callback = next(b['data'] for row in prompt['buttons'] for b in row if b['text'] == name)
        return event(callback=callback)

    request('event', {}, credential='invalid', status=401)
    prompt = event('Kal doctor ke paas jaana hai, meri summary bana do.')
    assert prompt['text'] == 'Which records would you like to use?'
    press(prompt, 'Fictional demo')
    event('Review my two CBC reports')
    event('Mujhe ek medicine se allergy hai, naam yaad nahi')
    preview = event('Does the earlier follow-up plan still apply?')
    assert 'Medicine name unknown' in preview['text']
    result = press(preview, 'Send my PDF')
    assert result['action'] == 'pdf' and set(result) == {'action', 'pdfId'}
    access = dict(pdfId=result['pdfId'], chatId=run, userId=run)
    request('pdf', dict(access, chatId='different'), status=404)
    pdf = request('pdf', access)
    assert pdf.startswith(b'%PDF-')
    with tempfile.NamedTemporaryFile(suffix='.pdf') as f:
        f.write(pdf)
        f.flush()
        text = ' '.join(subprocess.check_output(['pdftotext', f.name, '-'], text=True).split())
        for value in ('Fictional demo', '2026-08-15', '11.8 g/dL', '12.0–15.5',
                      'Lab flag: Low', '10³/µL', 'Medicine name unknown', 'Does the earlier follow-up plan still apply?'):
            assert value in text, value
    print('Fictional HTTP walkthrough passed, including bound PDF retrieval and text inspection.')

if __name__ == '__main__':
    url = urlsplit(os.getenv('REPORT_SAATHI_URL', 'http://127.0.0.1:4173'))
    cls = http.client.HTTPSConnection if url.scheme == 'https' else http.client.HTTPConnection
    conn = cls(url.hostname, url.port, timeout=15)
    smoke(conn, os.getenv('REPORT_SAATHI_N8N_TOKEN') or os.environ['N8N_SERVICE_TOKEN'])
