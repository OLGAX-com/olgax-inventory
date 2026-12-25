import { locationData } from '../../data/mocks/locationData.ts'
import type {
  AdminLocation,
  AdminLocationService,
  LocationInput,
  LocationStatus,
  LocationType,
} from '../../types/locationTypes.ts'
import { throwIfInvalid } from '../../utils/fieldErrors.ts'
import { nextLocationCode, validateLocation } from '../../utils/locations.ts'

/** Sample locations in memory. Changes are lost when the page is loaded again. */
export function createDemoLocationService(): Omit<AdminLocationService, 'mode'> {
  const records: AdminLocation[] = structuredClone(locationData)
  const find = (id: string) => {
    const record = records.find((item) => item.id === id)
    if (!record) throw new Error('The selected demo location no longer exists.')
    return record
  }
  const checked = (input: LocationInput, id?: string) => {
    throwIfInvalid(validateLocation(input, records, id))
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
    async getLocations() {
      return structuredClone(records)
    },
    async createLocation(input) {
      const record: AdminLocation = {
        id: `local-location-${crypto.randomUUID()}`,
        description: '',
        ...checked(input),
      }
      records.push(record)
      return structuredClone(record)
    },
    async updateLocation(id, input) {
      const record = find(id)
      const changes = checked(input, id)
      // The sample description belongs to the old type.
      if (record.type !== changes.type) record.description = ''
      Object.assign(record, changes)
      return structuredClone(record)
    },
    async reviewDeactivation(id) {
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
