import {createHash,timingSafeEqual} from 'node:crypto'

const digest = value => createHash('sha256').update(value).digest()

export function n8nToken(env) {
  return env.REPORT_SAATHI_N8N_TOKEN ?? env.N8N_SERVICE_TOKEN
}

export function n8nAuthFailure(authorization, token) {
  const expected = token?.trim()
  if (!expected) return 'env_missing'
  if (authorization == null) return 'header_missing'
  const prefix = /^Bearer /i.exec(authorization)
  if (!prefix) return 'bad_scheme'
  const supplied = authorization.slice(prefix[0].length).trim()
  return timingSafeEqual(digest(supplied),digest(expected)) ? null : 'mismatch'
}

export function n8nUnauthorized(reason, authorization, token) {
  // TODO: Remove the extra 401 response field and metadata log once n8n authenticates.
  console.log({
    reason,
    headerLength: authorization?.length ?? 0,
    envLength: token?.length ?? 0,
    headerHasOuterWhitespace: authorization != null && authorization !== authorization.trim(),
    envHasOuterWhitespace: token != null && token !== token.trim()
  })
  return {error:'Unauthorized',reason}
}
