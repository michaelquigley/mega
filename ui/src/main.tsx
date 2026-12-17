import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App'
import { onCentral } from './central'
import { Central } from './components/Central'
import './index.css'

createRoot(document.getElementById('root')!).render(<StrictMode>{onCentral ? <Central /> : <App />}</StrictMode>)
