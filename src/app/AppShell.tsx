import { Suspense } from 'react'
import { NavLink, Outlet, useLocation } from 'react-router-dom'
import { m } from 'framer-motion'
import { FullScreenSpinner } from '../components/ui/Spinner'
import { useTranslation } from 'react-i18next'
import { House, Users, MessageCircle, ListOrdered, UserRound, type LucideIcon } from 'lucide-react'
import { CountBadge } from '../components/ui/Badge'
import { useUnreadTotal } from '../features/chat/api'
import { useIncomingCount } from '../features/friends/api'

const tabs: { to: string; key: string; icon: LucideIcon }[] = [
  { to: '/', key: 'home', icon: House },
  { to: '/groups', key: 'groups', icon: Users },
  { to: '/chat', key: 'chat', icon: MessageCircle },
  { to: '/activity', key: 'activity', icon: ListOrdered },
  { to: '/profile', key: 'profile', icon: UserRound },
]

export function AppShell() {
  const { t } = useTranslation()
  const { pathname } = useLocation()
  const badges: Record<string, number> = { chat: useUnreadTotal(), profile: useIncomingCount() }

  return (
    <div className="mx-auto flex h-full max-w-lg flex-col">
      <main className="flex-1 overflow-y-auto px-4 pt-[max(1.25rem,env(safe-area-inset-top))] pb-28">
        {/* Gentle fade + rise between screens (skipped if the phone asks for reduced motion) */}
        <m.div
          key={pathname}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
        >
          <Suspense fallback={<FullScreenSpinner />}>
            <Outlet />
          </Suspense>
        </m.div>
      </main>
      <nav
        aria-label="Depo"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-card/85 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl backdrop-saturate-150"
      >
        <ul className="mx-auto flex max-w-lg justify-around px-1">
          {tabs.map(({ to, key, icon: Icon }) => (
            <li key={to} className="flex-1">
              <NavLink
                to={to}
                end={to === '/'}
                className={({ isActive }) =>
                  `group flex min-h-14 flex-col items-center justify-center gap-0.5 py-2 text-[11px] font-medium transition-colors duration-200 ${
                    isActive ? 'text-accent-fg' : 'text-muted hover:text-ink'
                  }`
                }
              >
                {({ isActive }) => (
                  <>
                    {/* Selected tab: soft violet pill behind the icon */}
                    <span
                      className={`relative flex h-8 w-12 items-center justify-center rounded-full transition-colors duration-200 ${
                        isActive ? 'bg-accent-soft' : 'group-active:bg-raised'
                      }`}
                    >
                      <Icon size={21} strokeWidth={isActive ? 2 : 1.75} />
                      <CountBadge count={badges[key] ?? 0} className="absolute -end-0.5 -top-1 h-4 min-w-4 px-1 text-[10px]" />
                    </span>
                    <span className="max-w-full truncate">{t(`tabs.${key}`)}</span>
                  </>
                )}
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>
    </div>
  )
}
