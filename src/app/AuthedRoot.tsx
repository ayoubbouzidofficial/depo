import { Suspense } from 'react'
import { Outlet } from 'react-router-dom'
import { FullScreenSpinner } from '../components/ui/Spinner'
import { ProfileSync } from '../features/profile/ProfileSync'
import { useFriendshipsRealtime } from '../features/friends/api'
import { useChatRealtime } from '../features/chat/api'
import { useGroupsRealtime } from '../features/groups/api'
import { useExpensesRealtime } from '../features/expenses/api'
import { useDebtsRealtime } from '../features/debts/api'
import { usePendingRealtime } from '../features/pending/api'
import { useUserId } from '../features/auth/useAuth'
import { usePresenceAndDeepLinks } from '../lib/presence'

/** Wraps every logged-in screen (with or without the tab bar): settings sync + live updates. */
export function AuthedRoot() {
  useFriendshipsRealtime()
  useChatRealtime()
  useGroupsRealtime()
  useExpensesRealtime()
  useDebtsRealtime()
  usePendingRealtime()
  usePresenceAndDeepLinks(useUserId())
  return (
    <>
      <ProfileSync />
      {/* Shown while a screen's code downloads the first time */}
      <Suspense fallback={<FullScreenSpinner />}>
        <Outlet />
      </Suspense>
    </>
  )
}
