import type { ReactNode } from 'react'
import type { PillColour } from './statusColours'

export function StatusPill({ colour, children }: { colour: PillColour; children: ReactNode }) {
  return <span className={`ws-pill ws-pill--${colour}`}>{children}</span>
}
