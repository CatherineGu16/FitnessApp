import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { requestPersistentStorage } from './db/db'
import { initSync } from './sync/engine'

void requestPersistentStorage()
void initSync()

// iOS Safari ignores `user-scalable=no` for pinch zoom; its own gesture events still let us cancel it.
document.addEventListener('gesturestart', (e) => e.preventDefault())

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
