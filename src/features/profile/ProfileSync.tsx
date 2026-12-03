import { useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { useTheme } from '../../lib/theme'
import { useMyProfile } from './api'

/**
 * After login, applies the language and theme saved on the account,
 * so your settings follow you to every device. Runs once per user.
 */
export function ProfileSync() {
  const { data: profile } = useMyProfile()
  const { i18n } = useTranslation()
  const setMode = useTheme((s) => s.setMode)
  const appliedFor = useRef<string>(null)

  useEffect(() => {
    if (!profile || appliedFor.current === profile.id) return
    appliedFor.current = profile.id
    if (profile.language !== i18n.language) i18n.changeLanguage(profile.language)
    setMode(profile.theme)
  }, [profile, i18n, setMode])

  return null
}
