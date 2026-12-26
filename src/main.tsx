import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './styles.css'
import './christmas.css'
import './newyear.css'
import App from './App.tsx'
import { watchSeason } from './lib/season'
import { applyTheme, currentTheme } from './lib/theme'

// E-mail links carry the slip id also as `?slip=` (a redirect on the way may drop the `#/slips/{id}` part): open it.
const linkedSlip = new URLSearchParams(window.location.search).get('slip')
if (linkedSlip && /^\d+$/.test(linkedSlip)) {
  window.history.replaceState(null, '', `${window.location.pathname}#/slips/${linkedSlip}`)
}

applyTheme(currentTheme())
watchSeason()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
