import { Link, useNavigate, useParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { ChevronRight, MessageCircle, Users } from 'lucide-react'
import { ViewableAvatar } from '../../components/ui/PhotoViewer'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { ListSection } from '../../components/ui/List'
import { PageHeader } from '../../components/ui/PageHeader'
import { FullScreenSpinner } from '../../components/ui/Spinner'
import { balancesByPerson } from '../../lib/balances'
import { FormError } from '../auth/AuthLayout'
import { useUserId } from '../auth/useAuth'
import { useStartDirectChat } from '../chat/api'
import { BalanceText } from '../debts/BalanceText'
import { useLedger, useProfiles } from '../debts/api'
import { useFriends } from '../friends/api'
import { useGroups } from '../groups/api'

/** Someone's profile (/users/:id): photo, name, @username, our balance, shared groups, message button. */
export function UserProfilePage() {
  const { id = '' } = useParams()
  const { t } = useTranslation()
  const navigate = useNavigate()
  const uid = useUserId()
  const profiles = useProfiles([id])
  const ledger = useLedger()
  const groups = useGroups()
  const { data: friends } = useFriends()
  const start = useStartDirectChat()

  if (profiles.isLoading) return <FullScreenSpinner />
  const person = profiles.data?.get(id)
  const name = person ? person.full_name || person.username : ''
  const isFriend = friends.some((f) => f.id === id)

  const between = (ledger.data ?? []).filter(
    (e) => (e.debtor === uid && e.creditor === id) || (e.debtor === id && e.creditor === uid),
  )
  const byCurrency = uid ? balancesByPerson(between, uid).get(id) : undefined
  const shared = (groups.data ?? []).filter((g) => g.members.some((m) => m.id === id))

  async function message() {
    const conversationId = await start.mutateAsync(id)
    navigate(`/chat/${conversationId}`)
  }

  return (
    <div className="space-y-5">
      <PageHeader title={name} back="/chat" />
      <FormError message={start.error?.message} />

      <section className="flex flex-col items-center pt-2 text-center">
        <ViewableAvatar url={person?.avatar_url} name={name} size={104} />
        <h2 className="mt-4 text-2xl font-bold tracking-tight">{name}</h2>
        {person && (
          <p className="text-muted" dir="ltr">
            @{person.username}
          </p>
        )}
        {isFriend && (
          <Button onClick={message} loading={start.isPending} className="mt-5 px-6">
            <MessageCircle size={18} /> {t('profileView.message')}
          </Button>
        )}
      </section>

      <Link to={`/people/${id}`} className="block">
        <Card className="press flex items-center gap-3">
          <div className="min-w-0 flex-1">
            <p className="text-[13px] font-semibold text-muted">{t('profileView.ourBalance')}</p>
            {ledger.isLoading ? <span className="skeleton mt-1 inline-block h-5 w-32" /> : <BalanceText byCurrency={byCurrency} className="mt-1 text-[16px] font-semibold" />}
          </div>
          <ChevronRight size={18} className="text-muted rtl:rotate-180" />
        </Card>
      </Link>

      <ListSection title={t('profileView.sharedGroups')}>
        {shared.length === 0 ? (
          <p className="px-4 py-4 text-sm text-muted">{t('profileView.noSharedGroups')}</p>
        ) : (
          shared.map((g) => (
            <Link key={g.id} to={`/groups/${g.id}`} className="flex min-h-14 items-center gap-3 px-4 py-2.5 transition hover:bg-raised">
              <span className="flex size-9 items-center justify-center rounded-xl bg-accent-soft text-accent-fg">
                <Users size={18} />
              </span>
              <span className="flex-1 truncate text-[15px]">{g.name}</span>
              <ChevronRight size={18} className="text-muted rtl:rotate-180" />
            </Link>
          ))
        )}
      </ListSection>
    </div>
  )
}
