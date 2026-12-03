import { create } from 'zustand'
import type { Session } from '@supabase/supabase-js'
import { supabase } from '../../lib/supabase'

interface AuthState {
  session: Session | null
  ready: boolean // false until we know whether the user is logged in
}

export const useAuth = create<AuthState>(() => ({ session: null, ready: false }))

export const useUserId = () => useAuth((s) => s.session?.user.id)

/** Call once at startup: keeps the store in sync with Supabase's login state. */
export function initAuth() {
  supabase.auth.getSession().then(({ data }) => useAuth.setState({ session: data.session, ready: true }))
  // Note: never await Supabase calls inside this callback (it can deadlock the client).
  supabase.auth.onAuthStateChange((_event, session) => useAuth.setState({ session, ready: true }))
}
