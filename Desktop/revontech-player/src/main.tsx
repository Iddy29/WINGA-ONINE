import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App'

// The streaming API key only allows this domain; keep users on the canonical host.
if (window.location.hostname === 'kitonga.tv' || window.location.hostname === 'www.kitonga.tv') {
  window.location.replace(`https://kitonga.digital${window.location.pathname}${window.location.search}${window.location.hash}`)
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
