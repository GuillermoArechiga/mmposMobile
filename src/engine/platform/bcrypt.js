import bcrypt from 'bcryptjs'
import { db } from './database.js'
import { platform } from './platform.js'

// React Native has no Web Crypto for bcryptjs to draw its salts from.
bcrypt.setRandomFallback((length) => Array.from(platform().randomBytes(length)))

const KNOWN_KEY = 'mobile_known_pins'

function known() {
  try {
    return JSON.parse(db.get(`SELECT value FROM app_config WHERE key = ?`, [KNOWN_KEY])?.value ?? '{}')
  } catch {
    return {}
  }
}

/** Remembers which PIN a stored hash belongs to; hashes nobody has any more are dropped. */
function remember(hash, digest) {
  const current = new Set(db.all(`SELECT pinHash FROM "user" WHERE pinHash IS NOT NULL`).map((row) => row.pinHash))
  const kept = Object.fromEntries(Object.entries({ ...known(), [hash]: digest }).filter(([key]) => current.has(key)))
  db.run(
    `INSERT INTO app_config (key, value, updatedAt) VALUES (?, ?, ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value, updatedAt = excluded.updatedAt`,
    [KNOWN_KEY, JSON.stringify(kept), new Date().toISOString()]
  )
}

/**
 * bcrypt is slow by design, and much slower on a phone's JavaScript engine: unlocking tries the PIN against everyone.
 * So it runs once per person: after their first unlock, the database (encrypted) also keeps a quick digest of the PIN
 * behind that hash. A changed PIN is a new hash, so it starts over.
 */
async function compare(pin, hash) {
  const digest = await platform().sha256(`${hash}:${pin}`)
  const expected = known()[hash]
  if (expected) return expected === digest
  // Lets the screen show that it is checking before the thread gets busy.
  await new Promise((resolve) => setTimeout(resolve, 20))
  const valid = await bcrypt.compare(pin, hash)
  if (valid) remember(hash, digest)
  return valid
}

export default { hash: bcrypt.hash, hashSync: bcrypt.hashSync, compareSync: bcrypt.compareSync, compare }
