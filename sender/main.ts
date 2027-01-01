// Asks the server for news and sends phone notifications. It only makes outgoing connections.
import { setTimeout as sleep } from 'node:timers/promises'
import { setVapidDetails } from 'web-push'
import { deliverWith } from './deliver.ts'
import { round } from './round.ts'
import { connect } from './server.ts'

const PAUSE_MS = 20_000
const PAUSE_AFTER_FAILURE_MS = 10 * 60_000

function setting(name: string) {
  const value = process.env[name]
  if (!value) throw new Error(`${name} is not set`)
  return value
}

const keys = {
  subject: setting('VAPID_SUBJECT'),
  publicKey: setting('VAPID_PUBLIC_KEY'),
  privateKey: setting('VAPID_PRIVATE_KEY'),
}
// Throws now, not at the first message, when the settings are wrong.
setVapidDetails(keys.subject, keys.publicKey, keys.privateKey)

const server = connect(setting('SUPABASE_URL'), setting('SUPABASE_PUBLISHABLE_KEY'), setting('SENDER_TOKEN'))
const deliver = deliverWith(keys)
for (const signal of ['SIGINT', 'SIGTERM'] as const) process.on(signal, () => process.exit(0))

await server.setKey(keys.publicKey)
console.log('Waiting for new memes')
for (;;) {
  let complete = false
  try {
    complete = await round(server, deliver)
  } catch (error) {
    console.error('This round failed:', error instanceof Error ? error.message : error)
  }
  await sleep(complete ? PAUSE_MS : PAUSE_AFTER_FAILURE_MS)
}
