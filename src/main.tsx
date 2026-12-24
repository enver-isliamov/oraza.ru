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
      window.location.reload()
    }
  } catch {
    window.location.reload()
  }
})

window.setTimeout(() => {
  try {
    sessionStorage.removeItem('oraza_boot_recovery')
    sessionStorage.removeItem('oraza_chunk_retry')
  } catch {
    // Ignore storage errors in private browsing
  }
}, 3000)

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </React.StrictMode>
)
