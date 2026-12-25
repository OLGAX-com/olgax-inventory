import type { RealSession } from '../../../services/auth'
import { SessionExpired } from './branchApi'

export type ManagerEmployment = {
  jobRole: string
  warehouse: string | null
  joinedDate: string | null
  experienceMonths: number | null
  employmentType: string | null
  employeeId: string | null
  monthlySalary: string | null
  salaryCurrency: string | null
  accountStatus: string
}

export async function getManagerEmployment(
  session: RealSession,
  signal: AbortSignal,
): Promise<ManagerEmployment> {
  const response = await fetch('/api/branch/me/employment', {
    headers: { Authorization: 'Bearer ' + session.accessToken },
    cache: 'no-store',
    signal,
  })
  if (response.status === 401) throw new SessionExpired()
  if (!response.ok) throw new Error('Employment details could not be loaded.')
  return response.json()
}

function experience(months: number | null) {
  if (months === null) return null
  const years = Math.floor(months / 12)
  const remainder = months % 12
  return [
    years > 0 && `${years} ${years === 1 ? 'year' : 'years'}`,
    (remainder > 0 || years === 0) && `${remainder} ${remainder === 1 ? 'month' : 'months'}`,
  ]
    .filter(Boolean)
    .join(', ')
}

export function employmentFields(details: ManagerEmployment) {
  const { joinedDate, monthlySalary, salaryCurrency } = details
  // Keep PostgreSQL decimal precision through display, including amounts above JS safe integer cents.
  const salary =
    monthlySalary !== null && salaryCurrency
      ? salaryCurrency + ' ' + monthlySalary.replace(/\B(?=(\d{3})+(?:\.|$))/g, ',')
      : null
  const fields: [string, string | null][] = [
    ['Job role', details.jobRole.replace(/([a-z])([A-Z])/g, '$1 $2')],
    ['Warehouse', details.warehouse || 'Not assigned'],
    [
      'Joined date',
      joinedDate &&
        new Intl.DateTimeFormat('en-GB', {
          day: 'numeric',
          month: 'long',
          year: 'numeric',
          timeZone: 'UTC',
        }).format(new Date(joinedDate + 'T00:00:00Z')),
    ],
    ['Experience', experience(details.experienceMonths)],
    ['Employment type', details.employmentType],
    ['Employee ID', details.employeeId],
    ['Monthly salary', salary],
    ['Account status', details.accountStatus],
  ]
  return fields.map(([label, value]) => ({ label, value: value?.trim() || 'Not provided' }))
}
