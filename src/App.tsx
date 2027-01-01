import { useEffect, useLayoutEffect, useState } from 'react'
import { useBackend } from './backend'
import { Loaded, NotFound } from './components/States'
import { Screen } from './components/Shell'
import { useViewer } from './hooks/queries'
import { joinHref, useRoute } from './hooks/useRoute'
import { useI18n } from './i18n'
import type { LinkCode } from './lib/linkCode'
import { Account, LinkPassword, NoAccess, SignIn } from './screens/Account'
import { Add } from './screens/Add'
import { DeletePhoto } from './screens/DeletePhoto'
import { Credits, DataDeleted, Legal } from './screens/Legal'
import { MemeEditor } from './screens/MemeEditor'
import { Mine } from './screens/Mine'
import { Moderation } from './screens/Moderation'
import { Photo } from './screens/Photo'
import { QuickMeme } from './screens/QuickMeme'
import { Ranking } from './screens/Ranking'
import { Vote } from './screens/Vote'

/** Screens that work without a finished account. */
const OPEN_PAGES = ['sign-in', 'terms', 'privacy', 'deleted']

export function App({ linkCode = null }: { linkCode?: LinkCode | null }) {
  const { path, next } = useRoute()
  const backend = useBackend()
  const place = path.join('/')
  useLayoutEffect(() => {
    // Newer browsers return a promise here, which must not end up as the effect's clean-up.
    void document.querySelector('main')?.scrollTo(0, 0)
  }, [place])
  const [link, setLink] = useState(linkCode)
  const viewer = useViewer().data

  const [page, id, action] = path
  if (link) return <LinkPassword link={link} onDone={() => setLink(null)} />
  if (!backend.demo && viewer?.signedIn && !OPEN_PAGES.includes(page)) {
    if (!viewer.access) return <NoAccess />
    if (!viewer.nick) return <Account next={next ?? (page === 'join' ? '/me' : `/${place}`)} />
  }
  if (!page) return <Vote />
  if (page === 'photo' && id) {
    if (!action) return <Photo key={id} id={id} />
    if (action === 'meme') return <MemeEditor key={id} photoId={id} />
    if (action === 'delete') return <DeletePhoto key={id} id={id} />
  }
  if (path.length === 1) {
    switch (page) {
      case 'top':
        return <Ranking />
      case 'add':
        return <MembersOnly next="/add" />
      case 'meme':
        return <QuickMeme />
      case 'me':
        return <Mine />
      case 'join':
        return <Account next={next ?? '/me'} />
      case 'sign-in':
        return <SignIn next={next ?? '/'} />
      case 'deleted':
        return <DataDeleted />
      case 'terms':
      case 'privacy':
        return <Legal key={page} page={page} />
      case 'credits':
        return <Credits />
      case 'moderation':
        return <Moderation />
    }
  }
  return (
    <Screen title="WoofFlip">
      <NotFound />
    </Screen>
  )
}

function MembersOnly({ next }: { next: string }) {
  const { t } = useI18n()
  const viewer = useViewer()
  const allowed = viewer.data ? viewer.data.nick !== null : null
  useEffect(() => {
    if (allowed === false) location.replace(joinHref(next))
  }, [allowed, next])
  if (allowed) return <Add />
  return (
    <Screen title={t.add.title} tab="add">
      <Loaded query={viewer}>{() => null}</Loaded>
    </Screen>
  )
}
