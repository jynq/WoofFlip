import { aboutMemes, greeting } from './texts.ts'

export type Device = { endpoint: string; p256dh: string; auth: string; lang: string }
export type News = {
  owner: string
  /** When the owner last got a notification. */
  previous: string | null
  /** The newest remix: its photo, the photo's name and who made it. */
  photo: string
  name: string
  kind: 'dog' | 'cat' | 'other'
  nick: string
  memes: number
  devices: Device[]
}
export type Server = {
  setKey: (key: string) => Promise<void>
  newDevices: () => Promise<Device[]>
  news: () => Promise<News[]>
  giveBack: (news: News) => Promise<void>
  forget: (endpoints: string[]) => Promise<void>
}
export type Payload = { title: string; body: string; photo?: string }
/** `gone` means never again for this device, `later` means that another try may work. */
export type Outcome = 'sent' | 'gone' | 'refused' | 'later'
export type Deliver = (device: Device, payload: Payload) => Promise<Outcome>

/** Sends everything that is due. Returns false when something should be tried again after a break. */
export async function round(server: Server, deliver: Deliver) {
  async function send(devices: Device[], payload: (lang: string) => Payload) {
    const outcomes = await Promise.all(devices.map((device) => deliver(device, payload(device.lang))))
    const gone = devices.filter((_, i) => outcomes[i] === 'gone').map((d) => d.endpoint)
    if (gone.length) await server.forget(gone)
    return outcomes
  }

  await send(await server.newDevices(), greeting)
  let complete = true
  for (const news of await server.news()) {
    const outcomes = await send(news.devices, (lang) => ({ ...aboutMemes(news, lang), photo: news.photo }))
    if (outcomes.includes('sent') || !outcomes.includes('later')) continue
    await server.giveBack(news)
    complete = false
  }
  return complete
}
