import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './styles.css'
import './christmas.css'
import App from './App.tsx'
import { watchSeason } from './lib/season'
import { applyTheme, currentTheme } from './lib/theme'

applyTheme(currentTheme())
watchSeason()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
