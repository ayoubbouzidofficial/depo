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

function apply(mode: ThemeMode) {
  const dark = mode === 'dark' || (mode === 'system' && media.matches)
  document.documentElement.classList.toggle('dark', dark)
}

/** Call once at startup: keeps the <html> "dark" class in sync with the setting and the OS. */
export function initTheme() {
  apply(useTheme.getState().mode)
  useTheme.subscribe((s) => apply(s.mode))
  media.addEventListener('change', () => apply(useTheme.getState().mode))
}
