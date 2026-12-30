import '@fontsource-variable/geist'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import { PickerApp } from './components/PickerApp'
import {
  applyThemeTokens,
  DEFAULT_THEME_TOKENS,
  readCachedThemeTokens,
} from './lib/themeTokens'

applyThemeTokens(readCachedThemeTokens() ?? DEFAULT_THEME_TOKENS)

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <PickerApp />
  </StrictMode>,
)
