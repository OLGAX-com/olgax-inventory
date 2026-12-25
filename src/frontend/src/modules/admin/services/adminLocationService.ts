import type { Session } from '../../../services/auth.ts'
import type {
  AdminLocation,
  AdminLocationService,
  LocationInput,
  LocationReview,
} from '../types/locationTypes.ts'
import { createAdminApi, requireAdmin } from './adminApi.ts'
import { createDemoLocationService } from './demo/demoLocationService.ts'

type LocationReply = Omit<AdminLocation, 'parentId' | 'version'> & {
  parentId: string | null
  version: number
}
const locationsPath = '/api/admin/locations'
const locationPath = (id: string) => `${locationsPath}/${encodeURIComponent(id)}`

function createRealLocationService(
  session: Session,
  onSessionRejected?: (session: Session) => void,
): Omit<AdminLocationService, 'mode'> {
  const api = createAdminApi(session, {
    name: 'Branches & Warehouses',
    failure: 'The location request could not be completed. Try again.',
    onSessionRejected,
  })
  // The last version of each location. The API refuses a save when somebody else changed it.
  const versions = new Map<string, number>()
  const toLocation = (reply: LocationReply): AdminLocation => {
    versions.set(reply.id, reply.version)
    return { ...reply, parentId: reply.parentId ?? '' }
  }
  const locationBody = (input: LocationInput) => ({ ...input, parentId: input.parentId || null })

  return {
    async getLocations() {
      return (await api<LocationReply[]>(locationsPath)).map(toLocation)
    },
    async createLocation(input) {
      const body = locationBody(input)
      return toLocation(await api<LocationReply>(locationsPath, { method: 'POST', body }))
    },
    async updateLocation(id, input) {
      const body = { ...locationBody(input), version: versions.get(id) }
      return toLocation(await api<LocationReply>(locationPath(id), { method: 'PUT', body }))
    },
    async reviewDeactivation(id) {
      return api<LocationReview>(`${locationPath(id)}/deactivation-review`, { method: 'POST' })
    },
  }
}

export function createAdminLocationService(
  session: Session,
  onSessionRejected?: (session: Session) => void,
): AdminLocationService {
  const service =
    session.mode === 'demo'
      ? createDemoLocationService()
      : createRealLocationService(session, onSessionRejected)
  const guard = () => requireAdmin(session, 'Branches & Warehouses')
  return {
    mode: session.mode,
    async getLocations() {
      guard()
      return service.getLocations()
    },
    async createLocation(input) {
      guard()
      return service.createLocation(input)
    },
    async updateLocation(id, input) {
      guard()
      return service.updateLocation(id, input)
    },
    async reviewDeactivation(id) {
      guard()
      return service.reviewDeactivation(id)
    },
  }
}
