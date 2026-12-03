import { ArrowDownLeft, ArrowUpRight, Plus } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Card } from '../components/ui/Card'
import { Avatar } from '../components/ui/Avatar'
import { useMyProfile } from '../features/profile/api'

export function HomePage() {
  const { data: profile } = useMyProfile()
  const firstName = profile?.full_name.split(' ')[0] || profile?.username

  return (
    <div className="space-y-5">
      <header className="flex items-center gap-3">
        <Link to="/profile" aria-label="Profile">
          <Avatar url={profile?.avatar_url} name={profile?.full_name} size={40} />
        </Link>
        <div>
          <p className="text-sm text-muted">Hello</p>
          <h1 className="text-lg leading-tight font-semibold tracking-tight">{firstName ?? ' '}</h1>
        </div>
      </header>

      <section className="rounded-3xl bg-accent p-6 text-white">
        <p className="text-sm text-white/75">Total balance</p>
        <p className="mt-1 text-4xl font-semibold tracking-tight tabular-nums">0.00 DZD</p>
        <div className="mt-6 grid grid-cols-2 gap-3 text-sm">
          <div className="rounded-2xl bg-white/12 p-3">
            <div className="flex items-center gap-1.5 text-white/75"><ArrowDownLeft size={16} /> You are owed</div>
            <p className="mt-1 font-semibold tabular-nums">0.00</p>
          </div>
          <div className="rounded-2xl bg-white/12 p-3">
            <div className="flex items-center gap-1.5 text-white/75"><ArrowUpRight size={16} /> You owe</div>
            <p className="mt-1 font-semibold tabular-nums">0.00</p>
          </div>
        </div>
      </section>

      <button className="flex w-full items-center justify-center gap-2 rounded-2xl bg-ink py-3.5 font-medium text-bg transition active:scale-[0.98]">
        <Plus size={18} /> Add expense
      </button>

      <Card>
        <h2 className="font-semibold">Recent activity</h2>
        <p className="mt-2 text-sm text-muted">Nothing here yet. Expenses you add will show up here.</p>
      </Card>
    </div>
  )
}
