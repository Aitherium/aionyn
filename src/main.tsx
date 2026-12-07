// Copyright (C) 2026 Aitherium and the Wesyn contributors. AGPL-3.0-only.
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import './styles.css'
import './styles-views.css'
import './styles-account.css'
import './styles-social.css'
import './styles-themes.css'

createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>)
