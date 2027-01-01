import type { News } from './round.ts'

type Message = { title: string; body: string }
type Texts = {
  greeting: Message
  title: Record<News['kind'], string>
  one: (news: News) => string
  more: (news: News) => string
}

/** To add a language, add it here under its two-letter code. */
const TEXTS: Record<string, Texts> = {
  pl: {
    greeting: { title: 'Powiadomienia działają', body: 'Damy Ci znać, gdy ktoś przerobi Twoje zdjęcie.' },
    title: {
      dog: 'Ktoś przerobił Twojego psa!',
      cat: 'Ktoś przerobił Twojego kota!',
      other: 'Ktoś przerobił Twoje zdjęcie!',
    },
    one: ({ nick, name }) => `${nick} robi mema ze zdjęcia „${name}”`,
    more: ({ memes }) => `Nowe memy z Twoich zdjęć: ${memes}`,
  },
  en: {
    greeting: { title: 'Notifications work', body: 'We will tell you when someone remixes your photo.' },
    title: {
      dog: 'Someone remixed your dog!',
      cat: 'Someone remixed your cat!',
      other: 'Someone remixed your photo!',
    },
    one: ({ nick, name }) => `${nick} made a meme from “${name}”`,
    more: ({ memes }) => `New memes from your photos: ${memes}`,
  },
}

const textsFor = (lang: string) => TEXTS[lang] ?? TEXTS.en

export const greeting = (lang: string) => textsFor(lang).greeting

export function aboutMemes(news: News, lang: string): Message {
  const { title, one, more } = textsFor(lang)
  return { title: title[news.kind], body: news.memes > 1 ? more(news) : one(news) }
}
