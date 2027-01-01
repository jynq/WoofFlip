import type { Device, News, Server } from './round.ts'

/** Talks to the API with the token of the sender, which may call these functions and nothing else. */
export function connect(url: string, publishableKey: string, token: string): Server {
  async function call(name: string, args: object = {}) {
    const response = await fetch(`${url}/rest/v1/rpc/${name}`, {
      method: 'POST',
      headers: {
        apikey: publishableKey,
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
        'Content-Profile': 'woofflip',
      },
      body: JSON.stringify(args),
      redirect: 'error',
      signal: AbortSignal.timeout(30_000),
    })
    const text = await response.text()
    if (!response.ok) throw new Error(`${name} answered ${response.status} ${text.slice(0, 200)}`)
    return text ? JSON.parse(text) : null
  }
  return {
    setKey: (key) => call('set_push_key', { p_key: key }),
    newDevices: (): Promise<Device[]> => call('claim_greetings'),
    news: (): Promise<News[]> => call('claim_pushes'),
    giveBack: ({ owner, previous }) => call('return_push', { p_owner: owner, p_previous: previous }),
    forget: (endpoints) => call('drop_push', { p_endpoints: endpoints }),
  }
}
