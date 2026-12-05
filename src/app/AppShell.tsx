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
      <main className="flex-1 overflow-y-auto px-4 pt-[max(1.25rem,env(safe-area-inset-top))] pb-32">
        {/* iOS-like spring between screens (skipped if the phone asks for reduced motion) */}
        <m.div
          key={pathname}
          initial={{ opacity: 0, y: 14, scale: 0.992 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ type: 'spring', stiffness: 260, damping: 32, mass: 1, opacity: { duration: 0.35 } }}
        >
          <Suspense fallback={<FullScreenSpinner />}>
            <Outlet />
          </Suspense>
        </m.div>
      </main>
      {/* Floating glass pill tab bar */}
      <nav aria-label="Depo" className="pointer-events-none fixed inset-x-0 bottom-0 z-30 px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        <ul className="glass pointer-events-auto mx-auto flex max-w-md justify-around rounded-full p-1.5">
          {tabs.map(({ to, key, icon: Icon }) => (
            <li key={to} className="flex-1">
              <NavLink
                to={to}
                end={to === '/'}
                className={({ isActive }) =>
                  `press relative flex h-14 flex-col items-center justify-center gap-0.5 rounded-full text-[10.5px] font-semibold ${
                    isActive ? 'text-ink' : 'text-muted hover:text-ink'
                  }`
                }
              >
                {({ isActive }) => (
                  <>
                    {/* Active tab: soft capsule */}
                    <span
                      aria-hidden
                      className={`absolute inset-0 rounded-full bg-ink/[0.07] transition-[opacity,transform] duration-[400ms] ease-[var(--ease-spring)] dark:bg-white/[0.11] ${
                        isActive ? 'scale-100 opacity-100' : 'scale-75 opacity-0'
                      }`}
                    />
                    <span className="relative">
                      <Icon size={21} strokeWidth={isActive ? 2.2 : 1.85} />
                      <CountBadge count={badges[key] ?? 0} className="absolute -end-2.5 -top-1.5 h-4 min-w-4 px-1 text-[10px]" />
                    </span>
                    <span className="relative max-w-full truncate px-1">{t(`tabs.${key}`)}</span>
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
