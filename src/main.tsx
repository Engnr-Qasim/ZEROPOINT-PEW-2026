import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import './styles.css'
import './city/auth.css'
import './command.css'
import { consumeAuthRedirect } from './city/authFlow'
consumeAuthRedirect(window.location, window.history)
createRoot(document.getElementById('root')!).render(<StrictMode><a className="skip-link" href="#main" onClick={event => { event.preventDefault(); const main = document.getElementById('main'); main?.setAttribute('tabindex', '-1'); main?.focus() }}>Skip to content</a><App/></StrictMode>)

const build = (import.meta as ImportMeta & { env: { PROD: boolean; BASE_URL: string } }).env
if (build.PROD && 'serviceWorker' in navigator) {
  void navigator.serviceWorker.register(build.BASE_URL + 'offline.js').catch(error => console.warn('Offline demo cache is unavailable.', error))
}

