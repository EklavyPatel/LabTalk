import test from 'node:test'
import assert from 'node:assert/strict'
import {Readable} from 'node:stream'
import {telegramHandler} from '../server/telegram-http.mjs'

test('local Telegram pairing checks the browser origin before sharing a selection', async t => {
  const pair = t.mock.fn(() => 200)
  const handle = telegramHandler('fictional-token', {pair})
  const host = 'localhost:4173'
  const origin = 'http://' + host
  async function request(headers) {
    const req = Object.assign(Readable.from([Buffer.from('{}')]), {
      method:'POST', url:'/api/telegram/pair', socket:{remoteAddress:'127.0.0.1'},
      headers:{host, 'content-type':'application/json', ...headers}
    })
    let status
    await handle(req, {writeHead(code){status=code}, end(){}}, () => assert.fail('Missing route'))
    return status
  }
  for (const headers of [{},{origin:'null'},{origin:'https://elsewhere.example'},
    {origin,'sec-fetch-site':'cross-site'},{origin,'sec-fetch-site':'same-site'}]) {
    assert.equal(await request(headers),403)
  }
  assert.equal(pair.mock.callCount(),0)
  assert.equal(await request({origin,'sec-fetch-site':'same-origin'}),200)
  assert.equal(await request({origin}),200)
  assert.equal(pair.mock.callCount(),2)
})
