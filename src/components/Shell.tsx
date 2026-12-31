import { useEffect, useRef, type MouseEvent, type ReactNode } from 'react'
import { useBackend } from '../backend'
import { useViewer } from '../hooks/queries'
import { href } from '../hooks/useRoute'
import { toggleTheme, useTheme } from '../hooks/useTheme'
import { LOCALES, nextLang, useI18n } from '../i18n'
import { Icon, type IconName } from './Icon'

export type Tab = 'vote' | 'top' | 'add' | 'me'
const TABS: { tab: Tab; icon: IconName; path: string }[] = [
  { tab: 'vote', icon: 'cards', path: '/' },
  { tab: 'top', icon: 'cup', path: '/top' },
  { tab: 'add', icon: 'plus', path: '/add' },
  { tab: 'me', icon: 'user', path: '/me' },
]

export function ThemeToggle() {
  const theme = useTheme()
  const { t } = useI18n()
  const label = theme === 'dark' ? t.ui.toLight : t.ui.toDark
  const toggle = (event: MouseEvent<HTMLButtonElement>) => {
    const box = event.currentTarget.getBoundingClientRect()
    // A keyboard click has no position, so the circle starts from the middle of the button.
    const byPointer = event.detail > 0
    toggleTheme({
      x: byPointer ? event.clientX : box.left + box.width / 2,
      y: byPointer ? event.clientY : box.top + box.height / 2,
    })
  }
  return (
    <button type="button" className="icon" onClick={toggle} aria-label={label} title={label}>
      <Icon name={theme === 'dark' ? 'sun' : 'moon'} />
    </button>
  )
}

function Header() {
  const { lang, setLang } = useI18n()
  const next = nextLang(lang)
  const label = LOCALES[next].ui.switchLang
  return (
    <header>
      <a className="jyn" href="https://jyn.com.pl/" aria-label="JYN">
        <i>&lt;</i>JYN<i>/&gt;</i>
      </a>
      <a className="logo" href={href('/')}>
        WoofFlip
      </a>
      <button type="button" className="icon" lang={next} onClick={() => setLang(next)} aria-label={label} title={label}>
        {next.toUpperCase()}
      </button>
      <ThemeToggle />
    </header>
  )
}

function Tabs({ current }: { current?: Tab }) {
  const { t } = useI18n()
  const unread = useViewer().data?.unread ?? 0
  return (
    <nav className="tabs" aria-label={t.tabs.label}>
      {TABS.map(({ tab, icon, path }) => (
        <a key={tab} href={href(path)} aria-current={tab === current ? 'page' : undefined}>
          <Icon name={icon} size={24} />
          <span>{t.tabs[tab]}</span>
          {tab === 'me' && unread > 0 && (
            <span className="badge">
              <span aria-hidden="true">{unread}</span>
              <span className="vh">{t.mine.unread(unread)}</span>
            </span>
          )}
        </a>
      ))}
    </nav>
  )
}

type ScreenProps = { title: string; tab?: Tab; back?: string; plain?: boolean; children: ReactNode }

/** Every screen: header, scrolling content with a heading, and the bottom menu. */
export function Screen({ title, tab, back, plain = false, children }: ScreenProps) {
  const { t } = useI18n()
  const { demo } = useBackend()
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    document.title = title === t.vote.title ? 'WoofFlip' : `${title} | WoofFlip`
  }, [title, t])
  // Moves screen readers to the new screen, but leaves the first load alone.
  useEffect(() => {
    if (document.activeElement !== document.body && !document.activeElement?.closest('main')) heading.current?.focus()
  }, [])

  return (
    <>
      <Header />
      <main className={plain ? 'plain' : 'scroll'}>
        {plain ? (
          <h1 className="vh" ref={heading} tabIndex={-1}>
            {title}
          </h1>
        ) : (
          <div className="bar">
            {back && (
              <a className="icon" href={href(back)} aria-label={t.ui.back} title={t.ui.back}>
                <Icon name="left" />
              </a>
            )}
            <h1 ref={heading} tabIndex={-1}>
              {title}
            </h1>
          </div>
        )}
        {children}
        {demo && !plain && <p className="small dim">{t.ui.demo}</p>}
      </main>
      <Tabs current={tab} />
    </>
  )
}
