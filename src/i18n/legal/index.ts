import type { Lang } from '..'

export type LegalSection = { heading: string; paragraphs: string[] }
export type LegalTexts = { terms: LegalSection[]; privacy: LegalSection[] }

/** Loaded on demand, because most visits never open these pages. */
export const LEGAL: Record<Lang, () => Promise<LegalTexts>> = {
  pl: () => import('./pl').then((m) => m.pl),
  en: () => import('./en').then((m) => m.en),
}
