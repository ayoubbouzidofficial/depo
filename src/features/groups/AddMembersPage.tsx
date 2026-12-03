import { useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { Button } from '../../components/ui/Button'
import { PageHeader } from '../../components/ui/PageHeader'
import { FullScreenSpinner } from '../../components/ui/Spinner'
import { FormError } from '../auth/AuthLayout'
import { useFriends } from '../friends/api'
import { FriendPicker } from '../friends/FriendPicker'
import { toggleInSet } from '../../lib/sets'
import { useAddMembers, useGroup } from './api'

/** Add some of your friends (who aren't members yet) to a group. */
export function AddMembersPage() {
  const { id = '' } = useParams()
  const { t } = useTranslation()
  const navigate = useNavigate()
  const group = useGroup(id)
  const { data: friends, isLoading } = useFriends()
  const add = useAddMembers(id)
  const [selected, setSelected] = useState<Set<string>>(new Set())

  const memberIds = new Set(group.data?.members.map((m) => m.id))
  const candidates = friends.filter((f) => !memberIds.has(f.id))

  async function onAdd() {
    await add.mutateAsync([...selected])
    navigate(`/groups/${id}`, { replace: true })
  }

  return (
    <div>
      <PageHeader title={t('groups.addMembers')} back={`/groups/${id}`} />
      <FormError message={add.error?.message ?? group.error?.message} />
      {isLoading || group.isLoading ? (
        <FullScreenSpinner />
      ) : (
        <div className="space-y-6">
          <FriendPicker people={candidates} selected={selected} onToggle={(fid) => setSelected((s) => toggleInSet(s, fid))} />
          {candidates.length > 0 && (
            <Button onClick={onAdd} disabled={selected.size === 0} loading={add.isPending} className="w-full">
              {selected.size > 0 ? `${t('groups.add')} · ${selected.size}` : t('groups.add')}
            </Button>
          )}
        </div>
      )}
    </div>
  )
}
