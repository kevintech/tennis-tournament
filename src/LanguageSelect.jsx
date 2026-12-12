import { useSyncExternalStore } from 'react'
import { Languages } from 'lucide-react'
import { language, preference, setPreference, subscribeLanguage, t } from './language.js'
import './language.css'

export function LanguageSelect() {
  const selected = useSyncExternalStore(subscribeLanguage, preference)
  useSyncExternalStore(subscribeLanguage, language)
  return (
    <label className="language-select">
      <span><Languages size={16} aria-hidden="true"/>{t('Language')}</span>
      <select value={selected} onChange={event => setPreference(event.target.value)}>
        <option value="auto">{t('Device language')}</option>
        <option value="es" lang="es">Español</option>
        <option value="en" lang="en">English</option>
      </select>
    </label>
  )
}
