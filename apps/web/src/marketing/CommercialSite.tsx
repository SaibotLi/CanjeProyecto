import { useEffect, useState, useSyncExternalStore } from 'react'
import { MarketingPage } from './MarketingPage'
import { pageMetadata, type CommercialPath } from './config'
import { commercialLanguageKey, resolveCommercialLanguage, type CommercialLanguage } from './locale'

const subscribe = () => () => {}
const serverLanguage = () => 'es' as const

function readLanguage() {
  let preference: string | null = null
  try {
    preference = window.localStorage.getItem(commercialLanguageKey)
  } catch {
    // The browser can block storage. Language detection still works.
  }
  return resolveCommercialLanguage(preference, navigator.language)
}

export function CommercialSite({ path }: { path: CommercialPath }) {
  const detectedLanguage = useSyncExternalStore(subscribe, readLanguage, serverLanguage)
  const [selectedLanguage, setSelectedLanguage] = useState<CommercialLanguage>()
  const language = selectedLanguage ?? detectedLanguage

  useEffect(() => {
    document.documentElement.lang = language === 'es' ? 'es-AR' : language
    document.title = pageMetadata(path, language).title
  }, [language, path])

  function chooseLanguage(next: CommercialLanguage) {
    setSelectedLanguage(next)
    try {
      window.localStorage.setItem(commercialLanguageKey, next)
    } catch {
      // Keep the choice for this page when storage is unavailable.
    }
  }

  return <MarketingPage path={path} language={language} onLanguageChange={chooseLanguage} />
}
