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
import { createBackend } from './backend'
import { detectLang } from './i18n'
import { Providers } from './Providers'

const lang = detectLang()
document.documentElement.lang = lang
const backend = await createBackend()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Providers backend={backend} initialLang={lang}>
      <App />
    </Providers>
  </StrictMode>,
)
