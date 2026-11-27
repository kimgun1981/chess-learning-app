import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App.jsx'
import { PwaUpdateBanner } from './components/PwaUpdateBanner.jsx'
import './index.css'

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
    <PwaUpdateBanner />
  </React.StrictMode>,
)

const UPDATE_EVENT = 'chess-app-update-ready'

function announceUpdate(asset) {
  window.__CHESS_UPDATE_READY__ = asset
  window.dispatchEvent(new CustomEvent(UPDATE_EVENT, { detail:{ asset } }))
}

async function checkForAppUpdate() {
  const currentScript = document.querySelector('script[type="module"][src*="/assets/"]')?.src
  if (!currentScript) return
  try {
    const appRoot = new URL(import.meta.env.BASE_URL, window.location.origin)
    const response = await fetch(appRoot, { cache:'no-store' })
    if (!response.ok) return
    const html = await response.text()
    const latestPath = html.match(/<script[^>]+src=["']([^"']+\/assets\/index-[^"']+\.js)["']/)?.[1]
    if (!latestPath) return
    const latestScript = new URL(latestPath, appRoot).href
    if (latestScript !== currentScript) announceUpdate(latestScript)
  } catch {
    // 오프라인에서는 기존에 저장된 앱을 그대로 사용합니다.
  }
}

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    let hasController = Boolean(navigator.serviceWorker.controller)
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (hasController) checkForAppUpdate()
      hasController = true
    })
    navigator.serviceWorker
      .register(`${import.meta.env.BASE_URL}sw.js`, {
        scope: import.meta.env.BASE_URL,
      })
      .then((registration) => {
        registration.update().catch(() => {})
        checkForAppUpdate()
      })
      .catch((error) => {
        console.warn('오프라인 기능을 준비하지 못했습니다.', error)
      })

    window.setInterval(checkForAppUpdate, 30 * 60 * 1000)
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') checkForAppUpdate()
    })
  })
}
