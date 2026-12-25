import { useCallback, useMemo, useState } from 'react'
import { createRoot } from 'react-dom/client'
import type { RealSession } from '../src/services/auth'
import { useSupplier } from '../src/modules/supplier/services/useSupplier'

export function SupplierHookHarness() {
  const [identity, setIdentity] = useState('A')
  const [mounted, setMounted] = useState(true)
  const [expired, setExpired] = useState(0)
  const onExpired = useCallback(() => setExpired((value) => value + 1), [])
  const session = useMemo<RealSession>(
    () => ({
      mode: 'real',
      accessToken: `supplier-${identity}`,
      user: { id: identity, username: `supplier-${identity.toLowerCase()}`, roles: ['Supplier'] },
    }),
    [identity],
  )
  const { portal, error, reload } = useSupplier(session, false, onExpired)

  if (!mounted) return <p>unmounted</p>
  return (
    <main>
      <p data-testid="identity">{identity}</p>
      <p data-testid="company">{portal?.data.profile.company ?? 'loading'}</p>
      <p data-testid="error">{error}</p>
      <p data-testid="busy">{portal?.busy ? 'busy' : 'idle'}</p>
      <p data-testid="expired">{expired}</p>
      <button onClick={() => setIdentity('B')}>switch session</button>
      <button onClick={reload}>retry load</button>
      <button onClick={() => setMounted(false)}>unmount</button>
      <button onClick={() => void portal?.profile({ company: 'Updated Supplier' })}>
        save profile
      </button>
    </main>
  )
}

createRoot(document.getElementById('root')!).render(<SupplierHookHarness />)
