import { create } from 'zustand'
import { persist } from 'zustand/middleware'

export type ThemeMode = 'light' | 'dark' | 'system'

interface ThemeState {
  mode: ThemeMode
  setMode: (mode: ThemeMode) => void
}

export const useTheme = create<ThemeState>()(
  persist((set) => ({ mode: 'system', setMode: (mode) => set({ mode }) }), { name: 'depo-theme' }),
)

const media = window.matchMedia('(prefers-color-scheme: dark)')

/** Same logic as the inline script in index.html (which runs before the first paint). */
function apply(mode: ThemeMode) {
  const dark = mode === 'dark' || (mode === 'system' && media.matches)
  const root = document.documentElement
  root.classList.toggle('dark', dark)
  root.style.colorScheme = dark ? 'dark' : 'light' // native scrollbars, date pickers, selects follow the theme
  root.style.backgroundColor = dark ? '#000000' : '#f5f6f8'
  // Android status + navigation bar colour follows the app's theme (not the phone's)
  document.querySelectorAll('meta[name="theme-color"]').forEach((m) => m.setAttribute('content', dark ? '#000000' : '#F5F6F8'))
}

/** Call once at startup: keeps the <html> "dark" class in sync with the setting and the OS. */
export function initTheme() {
  apply(useTheme.getState().mode)
  useTheme.subscribe((s) => apply(s.mode))
  media.addEventListener('change', () => apply(useTheme.getState().mode))
}
