import {createHash,timingSafeEqual} from 'node:crypto'

const digest = value => createHash('sha256').update(value).digest()

export function n8nToken(env) {
  return env.REPORT_SAATHI_N8N_TOKEN || env.N8N_SERVICE_TOKEN
}

export function matchesN8nToken(authorization, token) {
  return timingSafeEqual(digest(authorization ?? ''), digest('Bearer '+token)) && Boolean(token)
}
