import {visitService} from './telegram.mjs'

// Compare-and-swap makes updates atomic across isolates, including duplicate callbacks.
export async function withVisitState(db, operation) {
  for (let attempt = 0; attempt < 8; attempt++) {
    const current = await db.prepare('SELECT revision, payload FROM visit_state WHERE id = 1').first()
    if (!current) throw new Error('Visit schema unavailable')
    const visits = visitService({state: JSON.parse(current.payload)})
    const result = operation(visits)
    const payload = JSON.stringify(visits.snapshot())
    if (payload === current.payload) return result
    const write = await db.prepare('UPDATE visit_state SET payload = ?, revision = revision + 1 WHERE id = 1 AND revision = ?')
      .bind(payload, current.revision).run()
    if (write.meta.changes === 1) return result
  }
  throw new Error('Visit service busy')
}
