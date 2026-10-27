import type { Session } from '../../../services/auth.ts'
import type { AdminLocation, AdminLocationService, LocationInput, LocationStatus, LocationType } from '../locationTypes.ts'
import { locationData } from '../mocks/locationData.ts'
import { LocationValidationError, nextLocationCode, validateLocation } from '../utils/locations.ts'

// One instance per authorized Admin workspace. No storage, fetch, or shared mutable fixtures.
export function createAdminLocationService(session: Session): AdminLocationService {
  const records: AdminLocation[] = session.mode === 'demo' && session.user.roles.includes('Admin') ? structuredClone(locationData) : []
  const guard = () => {
    if (!session.user.roles.includes('Admin')) throw new Error('Admin access is required for Branches & Warehouses.')
    if (session.mode !== 'demo') throw new Error('Location backend integration is unavailable in REAL mode. No demo data or changes are provided.')
  }
  const find = (id: string) => {
    const record = records.find(item => item.id === id)
    if (!record) throw new Error('The selected demo location no longer exists.')
    return record
  }
  const validated = (input: LocationInput, id?: string) => {
    const errors = validateLocation(input, records, id)
    if (Object.keys(errors).length) throw new LocationValidationError(errors)
    return { name: input.name.trim().replace(/\s+/g, ' '), code: input.code.trim() || nextLocationCode(input.type as LocationType, records),
      type: input.type as LocationType, status: input.status as LocationStatus, parentId: input.parentId, address: input.address.trim() }
  }
  return {
    mode: session.mode,
    async getLocations() { guard(); return structuredClone(records) },
    async createLocation(input) {
      guard()
      const record: AdminLocation = { id: `local-location-${crypto.randomUUID()}`, description: '', ...validated(input) }
      records.push(record)
      return structuredClone(record)
    },
    async updateLocation(id, input) {
      guard()
      const record = find(id), changes = validated(input, id)
      if (record.type !== changes.type) record.description = ''
      Object.assign(record, changes)
      return structuredClone(record)
    },
    async reviewDeactivation(id) {
      guard(); find(id)
      return { locationId: id, checks: ['Active stock', 'Open requests', 'Assigned staff'].map(label => ({ label, state: 'Unavailable' as const })),
        message: 'These checks need supported backend services and an approved policy. No location was deactivated and no status changed.' }
    },
  }
}
