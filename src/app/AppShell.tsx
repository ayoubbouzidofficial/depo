import { NavLink, Outlet } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { House, Users, MessageCircle, ListOrdered, UserRound, type LucideIcon } from 'lucide-react'
import { ProfileSync } from '../features/profile/ProfileSync'
import { useFriendshipsRealtime } from '../features/friends/api'

const tabs: { to: string; key: string; icon: LucideIcon }[] = [
  { to: '/', key: 'home', icon: House },
  { to: '/groups', key: 'groups', icon: Users },
  { to: '/chat', key: 'chat', icon: MessageCircle },
  { to: '/activity', key: 'activity', icon: ListOrdered },
  { to: '/profile', key: 'profile', icon: UserRound },
]

export function AppShell() {
  const { t } = useTranslation()
  useFriendshipsRealtime()
  return (
    <div className="mx-auto flex h-full max-w-lg flex-col">
      <ProfileSync />
      <main className="flex-1 overflow-y-auto px-4 pt-[max(1.25rem,env(safe-area-inset-top))] pb-28">
        <Outlet />
      </main>
      <nav className="fixed inset-x-0 bottom-0 border-t border-line bg-card/90 pb-[env(safe-area-inset-bottom)] backdrop-blur-lg">
        <ul className="mx-auto flex max-w-lg justify-around">
          {tabs.map(({ to, key, icon: Icon }) => (
            <li key={to}>
              <NavLink
                to={to}
                end={to === '/'}
                className={({ isActive }) =>
                  `flex w-16 flex-col items-center gap-1 py-2.5 text-[11px] font-medium transition-colors ${
                    isActive ? 'text-accent' : 'text-muted hover:text-ink'
                  }`
                }
              >
                <Icon size={22} strokeWidth={1.9} />
                <span className="max-w-full truncate">{t(`tabs.${key}`)}</span>
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>
    </div>
  )
}
