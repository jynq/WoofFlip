import { createContext, useContext } from 'react'
import { en } from './locales/en'
import { pl, type Messages } from './locales/pl'

export type { Messages }

/** To add a language, add a file in `locales` and `legal` and list both here and in `legal/index.ts`. */
export const LOCALES = { pl, en } satisfies Record<string, Messages>
export type Lang = keyof typeof LOCALES
export const LANGS = Object.keys(LOCALES) as Lang[]

const STORAGE_KEY = 'woofflip-lang'
const isLang = (value: unknown): value is Lang => LANGS.includes(value as Lang)

export function detectLang(): Lang {
  try {
    const saved = localStorage.getItem(STORAGE_KEY)
    if (isLang(saved)) return saved
  } catch {}
  const preferred = navigator.languages.map((l) => l.slice(0, 2)).find(isLang)
  return preferred ?? 'en'
}

export function saveLang(lang: Lang) {
  try {
    localStorage.setItem(STORAGE_KEY, lang)
  } catch {}
}

export const nextLang = (lang: Lang) => LANGS[(LANGS.indexOf(lang) + 1) % LANGS.length]

type I18n = { lang: Lang; t: Messages; setLang: (lang: Lang) => void }
export const I18nContext = createContext<I18n | null>(null)

export function useI18n() {
  const i18n = useContext(I18nContext)
  if (!i18n) throw new Error('I18nContext is missing')
  return i18n
}
