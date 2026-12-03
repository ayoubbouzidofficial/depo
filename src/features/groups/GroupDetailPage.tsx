import { useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { Check, LogOut, MessageCircle, Pencil, Plus, Trash2, UserPlus, Users, X } from 'lucide-react'
import { Avatar } from '../../components/ui/Avatar'
import { Card } from '../../components/ui/Card'
import { ListRow, ListSection } from '../../components/ui/List'
import { PageHeader } from '../../components/ui/PageHeader'
import { FullScreenSpinner } from '../../components/ui/Spinner'
import { FormError } from '../auth/AuthLayout'
import { useUserId } from '../auth/useAuth'
import { ExpenseList } from '../expenses/ExpenseList'
import { GroupBalances } from '../debts/GroupBalances'
import { useDeleteGroup, useGroup, useRemoveMember, useRenameGroup, type Group } from './api'

export function GroupDetailPage() {
  const { id = '' } = useParams()
  const { t } = useTranslation()
  const navigate = useNavigate()
  const uid = useUserId()
  const { data: group, isLoading, error } = useGroup(id)
  const remove = useRemoveMember(id)
  const del = useDeleteGroup(id)

  if (isLoading) return <FullScreenSpinner />
  if (error || !group)
    return (
      <div>
        <PageHeader title={t('groups.title')} back="/groups" />
        <FormError message={error?.message ?? 'errors.generic'} />
      </div>
    )

  const isAdmin = group.members.some((m) => m.id === uid && m.role === 'admin')

  async function leave() {
    if (!window.confirm(t('groups.leaveConfirm'))) return
    await remove.mutateAsync(uid!)
    navigate('/groups', { replace: true })
  }

  async function deleteGroup() {
    if (!window.confirm(t('groups.deleteConfirm'))) return
    await del.mutateAsync()
    navigate('/groups', { replace: true })
  }

  function removeMember(memberId: string, name: string) {
    if (window.confirm(t('groups.removeConfirm', { name }))) remove.mutate(memberId)
  }

  return (
    <div className="space-y-6">
      <PageHeader title={group.name} back="/groups" />
      <FormError message={remove.error?.message ?? del.error?.message} />

      <GroupHeader group={group} canRename={isAdmin} />

      <div className="grid grid-cols-2 gap-3">
        <Link
          to={group.conversation_id ? `/chat/${group.conversation_id}` : '#'}
          className="flex h-12 items-center justify-center gap-2 rounded-xl bg-accent text-[15px] font-medium text-white transition active:scale-[0.98]"
        >
          <MessageCircle size={18} /> {t('groups.openChat')}
        </Link>
        <Link
          to={`/groups/${group.id}/add`}
          className="flex h-12 items-center justify-center gap-2 rounded-xl border border-line bg-card text-[15px] font-medium transition active:scale-[0.98]"
        >
          <UserPlus size={18} /> {t('groups.addMembers')}
        </Link>
      </div>

      <GroupBalances group={group} />

      <section>
        <div className="flex items-center justify-between px-1 pb-2">
          <h2 className="text-[13px] font-medium text-muted">{t('expenses.title')}</h2>
          <Link to={`/expenses/new?group=${group.id}`} className="flex items-center gap-1 text-sm font-medium text-accent">
            <Plus size={16} /> {t('expenses.add')}
          </Link>
        </div>
        <ExpenseList groupId={group.id} />
      </section>

      <ListSection title={`${t('groups.members')} · ${group.members.length}`}>
        {group.members.map((m) => {
          const name = m.full_name || m.username
          return (
            <div key={m.id} className="flex min-h-16 items-center gap-3 px-4 py-2.5">
              <Avatar url={m.avatar_url} name={name} size={42} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-[15px] font-medium">
                  {name}
                  {m.id === uid && <span className="text-muted"> · {t('groups.you')}</span>}
                </p>
                <p className="truncate text-sm text-muted" dir="ltr">
                  @{m.username}
                </p>
              </div>
              {m.role === 'admin' && (
                <span className="rounded-full bg-accent-soft px-2 py-0.5 text-xs font-medium text-accent">{t('groups.admin')}</span>
              )}
              {isAdmin && m.id !== uid && (
                <button
                  type="button"
                  onClick={() => removeMember(m.id, name)}
                  disabled={remove.isPending}
                  aria-label={t('groups.remove')}
                  title={t('groups.remove')}
                  className="flex size-9 items-center justify-center rounded-full border border-line text-muted transition hover:text-red-600"
                >
                  <X size={16} />
                </button>
              )}
            </div>
          )
        })}
      </ListSection>

      <ListSection>
        <ListRow icon={LogOut} label={t('groups.leave')} onClick={leave} danger disabled={remove.isPending} />
        {isAdmin && <ListRow icon={Trash2} label={t('groups.delete')} onClick={deleteGroup} danger disabled={del.isPending} />}
      </ListSection>
    </div>
  )
}

function GroupHeader({ group, canRename }: { group: Group; canRename: boolean }) {
  const { t } = useTranslation()
  const rename = useRenameGroup(group.id)
  const [editing, setEditing] = useState(false)
  const [name, setName] = useState(group.name)

  async function save(e: FormEvent) {
    e.preventDefault()
    const trimmed = name.trim()
    if (!trimmed || trimmed === group.name) return setEditing(false)
    await rename.mutateAsync(trimmed)
    setEditing(false)
  }

  return (
    <Card className="flex items-center gap-4">
      <span className="flex size-14 shrink-0 items-center justify-center rounded-2xl bg-accent-soft text-accent">
        <Users size={26} />
      </span>
      <div className="min-w-0 flex-1">
        {editing ? (
          <form onSubmit={save} className="flex items-center gap-2">
            <input
              autoFocus
              value={name}
              maxLength={60}
              onChange={(e) => setName(e.target.value)}
              aria-label={t('groups.name')}
              className="h-10 min-w-0 flex-1 rounded-lg border border-accent bg-bg px-3 text-[15px] outline-none"
            />
            <button type="submit" aria-label={t('common.save')} className="flex size-10 items-center justify-center rounded-lg bg-accent text-white">
              <Check size={18} />
            </button>
          </form>
        ) : (
          <div className="flex items-center gap-1.5">
            <p className="truncate text-lg font-semibold">{group.name}</p>
            {canRename && (
              <button
                type="button"
                onClick={() => {
                  setName(group.name)
                  setEditing(true)
                }}
                aria-label={t('groups.rename')}
                title={t('groups.rename')}
                className="flex size-8 items-center justify-center rounded-full text-muted hover:bg-bg"
              >
                <Pencil size={15} />
              </button>
            )}
          </div>
        )}
        <p className="text-sm text-muted">
          {t('groups.memberCount', { count: group.members.length })} · <span dir="ltr">{group.currency}</span>
        </p>
        {rename.error && <p className="mt-1 text-sm text-red-600 dark:text-red-400">{rename.error.message}</p>}
      </div>
    </Card>
  )
}
