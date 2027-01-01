import type { Licence } from '../backend/types'

export const LICENCES: Record<Licence, { name: string; url: string }> = {
  'cc-by': { name: 'CC BY 2.0', url: 'https://creativecommons.org/licenses/by/2.0/' },
  cc0: { name: 'CC0 1.0', url: 'https://creativecommons.org/publicdomain/zero/1.0/' },
  'public-domain': { name: 'Public Domain', url: 'https://creativecommons.org/publicdomain/mark/1.0/' },
}
