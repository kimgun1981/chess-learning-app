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
