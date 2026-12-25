import { useEffect, useState } from 'react'
import { StaffProfileView } from '../../branch-staff/pages/Profile'
import { ManagerEmploymentSection } from './ManagerEmploymentSection'
import { ProfileView } from '../pages/ProfilePage'
import type { Profile } from '../data/portalData'
import type { RealSession } from '../../../services/auth'
import type { Workspace } from './branchApi'

export function PersonalProfile({
  session,
  data,
  save,
  onExpired,
}: {
  session: RealSession
  data: Workspace
  save: (p: string, m: string, b: unknown) => Promise<boolean>
  onExpired: () => void
}) {
  const [profile, setProfile] = useState<Profile>(),
    [error, setError] = useState(''),
    [attempt, setAttempt] = useState(0)
  useEffect(() => {
    const pending = new AbortController()
    void (async () => {
      try {
        const res = await fetch('/api/branch/personal-details', {
          headers: { Authorization: 'Bearer ' + session.accessToken },
          signal: pending.signal,
        })
        if (res.status === 401) {
          onExpired()
          return
        }
        if (!res.ok) throw new Error('Could not load personal details.')
        const body = await res.json()
        setProfile({
          ...{
            firstName: '',
            middleName: '',
            lastName: '',
            nic: '',
            gender: '',
            hometown: '',
            age: '',
            phone: '',
            address: '',
            city: '',
            province: '',
            photo: '',
          },
          ...body.details,
          displayName: body.displayName,
          email: body.details?.email ?? '',
          dob: body.details?.dob ?? '',
        })
      } catch (e) {
        if (!pending.signal.aborted)
          setError(e instanceof Error ? e.message : 'Profile unavailable.')
      }
    })()
    return () => pending.abort()
  }, [session, attempt, onExpired])
  if (error)
    return (
      <p role="alert">
        {error}{' '}
        <button
          onClick={() => {
            setError('')
            setAttempt((n) => n + 1)
          }}
        >
          Retry
        </button>
      </p>
    )
  if (!profile) return <p role="status">Loading personal details…</p>
  const saveProfile = async (draft: Profile) => {
    const ok = await save('personal-details', 'PUT', {
      ...draft,
      dob: draft.dob || null,
      email: draft.email || null,
    })
    if (ok) setProfile(draft)
    return ok
  }
  const account = {
    branch: data.member.name,
    username: session.user.username,
  }
  if (session.user.roles.includes('BranchManager'))
    return (
      <ProfileView
        workspace={data}
        profile={profile}
        account={account}
        onSave={saveProfile}
        employmentSection={
          <ManagerEmploymentSection key={session.user.id} session={session} onExpired={onExpired} />
        }
      />
    )
  const { dob, hometown, phone, ...fields } = profile
  return (
    <StaffProfileView
      profile={{ ...fields, birth: dob, homeTown: hometown, mobile: phone }}
      account={{ ...account, branch: `${data.member.name} · ${data.member.code}` }}
      onSave={({ birth, homeTown, mobile, ...updated }) =>
        saveProfile({ ...updated, dob: birth, hometown: homeTown, phone: mobile })
      }
    />
  )
}
