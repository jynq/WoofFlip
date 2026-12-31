import type { Card } from '../backend/types'
import { useBackend } from '../backend'
import { Picture } from '../components/Picture'
import { Screen } from '../components/Shell'
import { Loaded } from '../components/States'
import { useRanking } from '../hooks/queries'
import { href } from '../hooks/useRoute'
import { useI18n } from '../i18n'

export function Ranking() {
  const { t } = useI18n()
  const { demo } = useBackend()
  const query = useRanking()
  return (
    <Screen title={t.ranking.title} tab="top">
      <Loaded query={query}>
        {(cards) =>
          cards.length === 0 ? (
            <p>{t.ranking.empty}</p>
          ) : (
            <>
              <ol className="podium">
                {cards.slice(0, 3).map((card, i) => (
                  <li key={`${card.type}-${card.id}`} className={`place-${i + 1}`}>
                    <Place card={card} place={i + 1} />
                  </li>
                ))}
              </ol>
              {cards.length > 3 && (
                <ol className="rows" start={4}>
                  {cards.slice(3).map((card, i) => (
                    <li key={`${card.type}-${card.id}`}>
                      <Place card={card} place={i + 4} />
                    </li>
                  ))}
                </ol>
              )}
              <p className="small dim">{demo ? t.ranking.demoHint : t.ranking.hint}</p>
            </>
          )
        }
      </Loaded>
    </Screen>
  )
}

function Place({ card, place }: { card: Card; place: number }) {
  const { t } = useI18n()
  return (
    <a href={href(`/photo/${card.photoId}`)}>
      <Picture card={card} />
      <span className="place">{place}</span>
      <b>{card.name}</b>
      <span className="likes">{t.photo.likes(card.likes)}</span>
    </a>
  )
}
