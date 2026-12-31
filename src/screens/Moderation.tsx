import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useBackend } from '../backend'
import type { QueueItem } from '../backend/types'
import { Check, Field } from '../components/fields'
import { Picture } from '../components/Picture'
import { Screen } from '../components/Shell'
import { Loaded, NotFound } from '../components/States'
import { useAction, useViewer } from '../hooks/queries'
import { useI18n } from '../i18n'

export function Moderation() {
  const { t } = useI18n()
  const backend = useBackend()
  const viewer = useViewer()
  const admin = viewer.data?.admin ?? false
  const query = useQuery({ queryKey: ['content', 'queue'], queryFn: () => backend.queue(), enabled: admin })
  return (
    <Screen title={t.moderation.title} back="/me">
      <Loaded query={viewer}>
        {() =>
          admin ? (
            <Loaded query={query}>
              {(items) =>
                items.length === 0 ? (
                  <p>{t.moderation.empty}</p>
                ) : (
                  <ul className="stack">
                    {items.map((item) => (
                      <li key={`${item.type}-${item.id}`} className="panel note">
                        <Item item={item} />
                      </li>
                    ))}
                  </ul>
                )
              }
            </Loaded>
          ) : (
            <NotFound />
          )
        }
      </Loaded>
    </Screen>
  )
}

function Item({ item }: { item: QueueItem }) {
  const { t } = useI18n()
  const [reason, setReason] = useState('')
  const [ban, setBan] = useState(false)
  const decide = useAction((backend, approve: boolean) => backend.moderate(item, approve, reason.trim(), ban))
  return (
    <div className="stack">
      <Picture card={item} className="hero whole" />
      <p>
        <strong>{item.name}</strong> {item.author && t.photo.by(item.author)}
        <br />
        {item.description}
      </p>
      {item.people && <p>{t.moderation.people}</p>}
      {item.flags.length > 0 && <p>{t.moderation.flags(item.flags.join(', '))}</p>}
      {item.reports.map((report, i) => (
        <p key={i}>
          {t.report.reasons[report.reason]}
          {report.note && `: ${report.note}`}
        </p>
      ))}
      <button type="button" className="ghost" disabled={decide.isPending} onClick={() => decide.mutate(true)}>
        {t.moderation.approve}
      </button>
      <Field id={`reason-${item.id}`} label={t.moderation.reason} value={reason} maxLength={200} onChange={setReason} />
      {item.author && (
        <Check checked={ban} onChange={setBan}>
          {t.moderation.ban}
        </Check>
      )}
      <button type="button" className="cta" disabled={decide.isPending} onClick={() => decide.mutate(false)}>
        {t.moderation.remove}
      </button>
    </div>
  )
}
