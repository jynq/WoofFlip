// Prints the token that the sender shows to the API. Signing it takes the JWT secret of the server.
import { createHmac } from 'node:crypto'

const FIVE_YEARS = 5 * 365 * 24 * 60 * 60

export function senderToken(secret: string) {
  const now = Math.floor(Date.now() / 1000)
  const encode = (part: object) => Buffer.from(JSON.stringify(part)).toString('base64url')
  const claims = { iss: 'supabase', role: 'woofflip_sender', iat: now, exp: now + FIVE_YEARS }
  const content = `${encode({ alg: 'HS256', typ: 'JWT' })}.${encode(claims)}`
  return `${content}.${createHmac('sha256', secret).update(content).digest('base64url')}`
}

if (import.meta.main) {
  const secret = process.env.JWT_SECRET
  if (!secret) throw new Error('JWT_SECRET is not set')
  console.log(`SENDER_TOKEN=${senderToken(secret)}`)
}
