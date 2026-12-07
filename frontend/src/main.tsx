import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './i18n'
import './styles/fonts.css'
import './index.css'
import './styles/keshillohu.css'
import './styles/keshillohu-subpages.css'
import App from './App.tsx'

// iOS Safari only applies :active (the touch press feedback in index.css) when a touch listener exists.
document.addEventListener('touchstart', () => {}, { passive: true })

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
