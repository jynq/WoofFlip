import { createDecipheriv, createECDH, createHmac, randomBytes } from 'node:crypto'
import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { afterAll, beforeAll, expect, it, vi } from 'vitest'
import { generateVAPIDKeys } from 'web-push'
import { deliverWith } from './deliver.ts'

const phone = createECDH('prime256v1')
phone.generateKeys()
const secret = randomBytes(16)
const payload = { title: 'Ktoś przerobił Twojego psa!', body: 'ania robi mema', photo: '1' }

const hmac = (key: Buffer, ...parts: (Buffer | string)[]) =>
  parts.reduce((hash, part) => hash.update(part), createHmac('sha256', key)).digest()

/** What a browser does with an encrypted message (RFC 8291 and RFC 8188). */
function decrypt(message: Buffer) {
  const salt = message.subarray(0, 16)
  const start = 21 + message[20]
  const server = message.subarray(21, start)
  const shared = hmac(secret, phone.computeSecret(server))
  const input = hmac(shared, 'WebPush: info\0', phone.getPublicKey(), server, '\x01')
  const key = hmac(salt, input)
  const decipher = createDecipheriv(
    'aes-128-gcm',
    hmac(key, 'Content-Encoding: aes128gcm\0\x01').subarray(0, 16),
    hmac(key, 'Content-Encoding: nonce\0\x01').subarray(0, 12),
  )
  decipher.setAuthTag(message.subarray(-16))
  const text = Buffer.concat([decipher.update(message.subarray(start, -16)), decipher.final()])
  return JSON.parse(text.subarray(0, text.lastIndexOf(2)).toString())
}

let server: Server
let received: { body: Buffer; authorization?: string; ttl?: string | string[] }
const deliver = deliverWith({ subject: 'https://example.com', ...generateVAPIDKeys() })
const device = (path: string) => ({
  endpoint: `http://127.0.0.1:${(server.address() as AddressInfo).port}${path}`,
  p256dh: phone.getPublicKey('base64url'),
  auth: secret.toString('base64url'),
  lang: 'pl',
})

beforeAll(async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  server = createServer(async (request, response) => {
    received = {
      body: Buffer.concat(await request.toArray()),
      authorization: request.headers.authorization,
      ttl: request.headers.ttl,
    }
    const status = Number(request.url!.slice(1))
    response.writeHead(status, status === 302 ? { location: '/201' } : {}).end()
  })
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done))
})
afterAll(() => server.close())

it('sends a message that the phone can read', async () => {
  expect(await deliver(device('/201'), payload)).toBe('sent')
  expect(decrypt(received.body)).toEqual(payload)
  expect(received).toMatchObject({ authorization: expect.stringMatching(/^vapid t=.+, k=.+/), ttl: '86400' })
})

it.each([
  ['/410', 'gone'],
  ['/404', 'gone'],
  ['/403', 'refused'],
  ['/429', 'later'],
  ['/503', 'later'],
  ['/302', 'later'],
])('takes %s as %s', async (path, outcome) => {
  expect(await deliver(device(path), payload)).toBe(outcome)
})

it('gives up on a device with broken keys', async () => {
  expect(await deliver({ ...device('/201'), p256dh: 'B'.repeat(87) }, payload)).toBe('gone')
})
