import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App.tsx'
import ConsentGate from './components/legal/ConsentGate.tsx'
import HealthConsentPrompt from './components/legal/HealthConsentPrompt.tsx'
import './index.css'
import './styles/screens.css' 
import { startRangeFill } from './utils/rangeFill.ts'

startRangeFill()

// After a deploy, a tab opened earlier may ask for page files that no longer exist and show an empty screen.
// Reload once to get the new version; the timestamp stops a reload loop if the files are really missing.
function reloadForNewVersion() {
  const key = 'sensoria:chunk-reload'
  try {
    const last = Number(sessionStorage.getItem(key) || 0)
    if (Date.now() - last < 30_000) return
    sessionStorage.setItem(key, String(Date.now()))
  } catch { return /* storage blocked: no loop guard, so don't reload */ }
  window.location.reload()
}
window.addEventListener('vite:preloadError', (e) => { e.preventDefault(); reloadForNewVersion() })
window.addEventListener('unhandledrejection', (e) => {
  const msg = String((e.reason as Error | undefined)?.message ?? e.reason ?? '')
  if (/dynamically imported module|Importing a module script failed|error loading dynamically imported/i.test(msg)) reloadForNewVersion()
})

// DEV only: ?devices=1 shows the site at phone / tablet / laptop sizes.
// (import.meta.env.DEV is false in production builds, so this is dropped.)
const showDevices = import.meta.env.DEV && new URLSearchParams(window.location.search).has('devices')

async function start() {
  const root = ReactDOM.createRoot(document.getElementById('root')!)
  if (showDevices) {
    const { default: DeviceCheck } = await import('./dev/DeviceCheck.tsx')
    root.render(<DeviceCheck />)
    return
  }
  root.render(
    <React.StrictMode>
      <App />
      <ConsentGate />
      <HealthConsentPrompt />
    </React.StrictMode>,
  )
}
void start()
