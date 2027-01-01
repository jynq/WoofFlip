import { useQuery } from '@tanstack/react-query'
import { SAMPLES } from '../backend/demo/samples'
import { Screen } from '../components/Shell'
import { Loaded } from '../components/States'
import { useI18n } from '../i18n'
import { LEGAL } from '../i18n/legal'
import { LICENCES } from '../lib/licence'

export function Legal({ page }: { page: 'terms' | 'privacy' }) {
  const { t, lang } = useI18n()
  const query = useQuery({ queryKey: ['legal', lang], queryFn: LEGAL[lang], staleTime: Infinity })
  return (
    <Screen title={t.legal[page]} back="/me">
      <p className="panel note">{t.legal.draft}</p>
      <Loaded query={query}>
        {(texts) =>
          texts[page].map((section) => (
            <section key={section.heading} className="legal">
              <h2>{section.heading}</h2>
              {section.paragraphs.map((text) => (
                <p key={text}>{text}</p>
              ))}
            </section>
          ))
        }
      </Loaded>
    </Screen>
  )
}

/** The last thing someone sees after deleting their data. By now they are signed out. */
export function DataDeleted() {
  const { t } = useI18n()
  return (
    <Screen title={t.account.removedTitle} back="/">
      <p>{t.account.removedText}</p>
    </Screen>
  )
}

export function Credits() {
  const { t } = useI18n()
  return (
    <Screen title={t.legal.creditsTitle} back="/me">
      <p>
        {t.legal.credits} {t.legal.creditsChanges}
      </p>
      <ul className="stack">
        {SAMPLES.map(({ id, name, credit }) => (
          <li key={id}>
            {name}: <a href={credit.url}>{credit.author}</a>,{' '}
            <a href={LICENCES[credit.licence ?? 'cc-by'].url}>{LICENCES[credit.licence ?? 'cc-by'].name}</a>
          </li>
        ))}
      </ul>
    </Screen>
  )
}
