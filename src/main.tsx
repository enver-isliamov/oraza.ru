import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App.tsx'
import ErrorBoundary from './components/ErrorBoundary'
import './index.css'
import './i18n'

;(window as unknown as { __orazaBootOk?: boolean }).__orazaBootOk = true

window.addEventListener('vite:preloadError', (event) => {
  event.preventDefault()
  try {
    if (sessionStorage.getItem('oraza_chunk_retry') !== '1') {
      sessionStorage.setItem('oraza_chunk_retry', '1')
      if (sessionStorage.getItem('oraza_chunk_retry') === '1') {
        window.location.reload()
      }
    }
  } catch {
    // Do not reload when sessionStorage is unavailable to avoid reload loops
  }
})

window.setTimeout(() => {
  try {
    sessionStorage.removeItem('oraza_boot_recovery')
  } catch {
    // Ignore storage errors in private browsing
  }
  try {
    const url = new URL(window.location.href)
    if (url.searchParams.has('oraza_recover')) {
      url.searchParams.delete('oraza_recover')
      window.history.replaceState(null, '', url.pathname + url.search + url.hash)
    }
  } catch {
    // Ignore URL/history errors
  }
}, 3000)

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </React.StrictMode>
)
