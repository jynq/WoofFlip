import { generateRequestDetails } from 'web-push'
import type { Deliver } from './round.ts'

const DAY_SECONDS = 24 * 60 * 60

export type Keys = { subject: string; publicKey: string; privateKey: string }

export const deliverWith =
  (vapidDetails: Keys): Deliver =>
  async ({ endpoint, p256dh, auth }, payload) => {
    const { host } = new URL(endpoint)
    let request
    try {
      const subscription = { endpoint, keys: { p256dh, auth } }
      request = generateRequestDetails(subscription, JSON.stringify(payload), { vapidDetails, TTL: DAY_SECONDS })
    } catch {
      console.error(`Dropping a device with unusable keys (${host})`)
      return 'gone'
    }
    try {
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: request.headers as Record<string, string>,
        body: new Uint8Array(request.body!),
        // Only the push services accepted by the database may be reached.
        redirect: 'error',
        signal: AbortSignal.timeout(10_000),
      })
      await response.body?.cancel()
      if (response.ok) return 'sent'
      if (response.status === 404 || response.status === 410) return 'gone'
      console.error(`${host} answered ${response.status}`)
      return response.status === 429 || response.status >= 500 ? 'later' : 'refused'
    } catch (error) {
      const reason = error instanceof Error && error.cause instanceof Error ? error.cause : error
      console.error(`${host} could not be reached:`, reason instanceof Error ? reason.message : reason)
      return 'later'
    }
  }
