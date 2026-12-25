export const locationTypes = ['Branch', 'Warehouse', 'Storage'] as const
export const locationStatuses = ['Planned', 'Active'] as const
export type LocationType = (typeof locationTypes)[number]
export type LocationStatus = (typeof locationStatuses)[number]
export type AdminLocation = {
  id: string
  code: string
  name: string
  type: LocationType
  status: LocationStatus
  parentId: string
  address: string
  description: string
  version?: number
}
export type LocationInput = {
  name: string
  type: string
  status: string
  parentId: string
  address: string
  /** Generated for new records when empty; retained when editing. */
  code: string
}
export type LocationReview = {
  locationId: string
  checks: { label: string; state: 'Unavailable' }[]
  message: string
}

export interface AdminLocationService {
  readonly mode: 'demo' | 'real'
  getLocations(): Promise<AdminLocation[]>
  createLocation(input: LocationInput): Promise<AdminLocation>
  updateLocation(id: string, input: LocationInput): Promise<AdminLocation>
  reviewDeactivation(id: string): Promise<LocationReview>
}
