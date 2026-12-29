import { registerOffline } from './platform'
import { createRoot } from 'react-dom/client'
import { App } from './App'
import './style.css'
import './map/map.css'
import './ui/dialog.css'
import './mobile.css'
import './island.css'
import './platform.css'
createRoot(document.getElementById('root')!).render(<App />)

registerOffline()
