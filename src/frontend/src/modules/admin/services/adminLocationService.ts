import type { Session } from '../../../services/auth.ts'
import { AuthServiceError } from '../../../services/auth.ts'
import type {
  AdminLocation,
  AdminLocationService,
  LocationInput,
  LocationReview,
  LocationStatus,
  LocationType,
} from '../types/locationTypes.ts'
import { locationData } from '../data/mocks/locationData.ts'
import { LocationValidationError, nextLocationCode, validateLocation } from '../utils/locations.ts'

// One instance per authorized Admin workspace. No storage, fetch, or shared mutable fixtures.
export function createAdminLocationService(
  session: Session,
  onSessionRejected?: (session: Session) => void,
): AdminLocationService {
  const records: AdminLocation[] =
    session.mode === 'demo' && session.user.roles.includes('Admin')
      ? structuredClone(locationData)
      : []
  const versions = new Map<string, number>()
  const guard = () => {
    if (!session.user.roles.includes('Admin'))
      throw new Error('Admin access is required for Branches & Warehouses.')
    if (session.mode !== 'demo' && !session.accessToken)
      throw new Error(
        'Real location operations require an authenticated session. No demo data or changes are provided.',
      )
  }
  const api = async <T>(path: string, init: RequestInit = {}): Promise<T> => {
    const headers = new Headers(init.headers)
    headers.set('Authorization', `Bearer ${session.mode === 'real' ? session.accessToken : ''}`)
    if (init.body) headers.set('Content-Type', 'application/json')
    const response = await fetch(path, { ...init, headers, cache: 'no-store' })
    const body = (await response.json().catch(() => null)) as { message?: string } | T | null
    if (response.status === 401) {
      onSessionRejected?.(session)
      throw new AuthServiceError('Your session has expired. Sign in again.', 'authentication')
    }
    if (response.status === 403)
      throw new AuthServiceError('Current Admin access is required.', 'authorization')
    if (response.status === 409)
      throw new Error(
        (body as { message?: string } | null)?.message ||
          'This location changed or conflicts with another record. Reload and retry.',
      )
    if (!response.ok)
      throw new Error(
        (body as { message?: string } | null)?.message ||
          'The location request could not be completed.',
      )
    return body as T
  }
  const mapLocation = (row: {
    id: string
    code: string
    name: string
    type: LocationType
    status: LocationStatus
    parentId: string | null
    address: string
    description: string
    version: number
  }): AdminLocation => {
    versions.set(row.id, row.version)
    return { ...row, parentId: row.parentId ?? '' }
  }
  const find = (id: string) => {
    const record = records.find((item) => item.id === id)
    if (!record) throw new Error('The selected demo location no longer exists.')
    return record
  }
  const validated = (input: LocationInput, id?: string) => {
    const errors = validateLocation(input, records, id)
    if (Object.keys(errors).length) throw new LocationValidationError(errors)
    return {
      name: input.name.trim().replace(/\s+/g, ' '),
      code: input.code.trim() || nextLocationCode(input.type as LocationType, records),
      type: input.type as LocationType,
      status: input.status as LocationStatus,
      parentId: input.parentId,
      address: input.address.trim(),
    }
  }
  return {
    mode: session.mode,
    async getLocations() {
      guard()
      if (session.mode === 'real')
        return (
          await api<
            Array<{
              id: string
              code: string
              name: string
              type: LocationType
              status: LocationStatus
              parentId: string | null
              address: string
              description: string
              version: number
            }>
          >('/api/admin/locations')
        ).map(mapLocation)
      return structuredClone(records)
    },
    async createLocation(input) {
      guard()
      if (session.mode === 'real')
        return mapLocation(
          await api('/api/admin/locations', {
            method: 'POST',
            body: JSON.stringify({ ...input, parentId: input.parentId || null }),
          }),
        )
      const record: AdminLocation = {
        id: `local-location-${crypto.randomUUID()}`,
        description: '',
        ...validated(input),
      }
      records.push(record)
      return structuredClone(record)
    },
    async updateLocation(id, input) {
      guard()
      if (session.mode === 'real')
        return mapLocation(
          await api(`/api/admin/locations/${encodeURIComponent(id)}`, {
            method: 'PUT',
            body: JSON.stringify({
              ...input,
              parentId: input.parentId || null,
              version: versions.get(id),
            }),
          }),
        )
      const record = find(id),
        changes = validated(input, id)
      if (record.type !== changes.type) record.description = ''
      Object.assign(record, changes)
      return structuredClone(record)
    },
    async reviewDeactivation(id) {
      guard()
      if (session.mode === 'real')
        return api<LocationReview>(
          `/api/admin/locations/${encodeURIComponent(id)}/deactivation-review`,
          { method: 'POST' },
        )
      find(id)
      return {
        locationId: id,
        checks: ['Active stock', 'Open requests', 'Assigned staff'].map((label) => ({
          label,
          state: 'Unavailable' as const,
        })),
        message:
          'These checks need supported backend services and an approved policy. No location was deactivated and no status changed.',
      }
    },
  }
}
