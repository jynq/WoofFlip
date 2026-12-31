import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource/anton/latin-400.css'
import '@fontsource/anton/latin-ext-400.css'
import '@fontsource-variable/baloo-2/index.css'
import '@fontsource-variable/space-grotesk/index.css'
import './styles/base.css'
import './styles/picture.css'
import './styles/screens.css'
import { App } from './App'
import { createBackend, wantsServer } from './backend'
import { detectLang } from './i18n'
import { takeLinkCode } from './lib/linkCode'
import { Providers } from './Providers'

const lang = detectLang()
document.documentElement.lang = lang
const backend = await createBackend()
const linkCode = backend.demo ? null : takeLinkCode()
// Signing in or out, or opening an invitation, starts the other version from a clean page.
addEventListener('hashchange', () => {
  if (wantsServer() === backend.demo || /^#(invite|recovery)=/.test(location.hash)) location.reload()
})
backend.onSignedOut(() => location.reload())

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Providers backend={backend} initialLang={lang}>
      <App linkCode={linkCode} />
    </Providers>
  </StrictMode>,
)
