import type { DialogContent } from '../components/FeedbackDialog'
import type { PurchasingData, PurchasingRoute, PurchasingWorkspaceService } from '../types/domain'

export type PageProps = {
  data: PurchasingData
  route: PurchasingRoute
  navigate: (route: PurchasingRoute) => void
  search: string
  onSearch: (value: string) => void
  notify: (content: DialogContent) => void
  service: PurchasingWorkspaceService
  onChanged: () => Promise<void>
  onDirty: (dirty: boolean) => void
  mode?: 'demo' | 'real'
}
/** Everything a screen needs before its records are loaded. */
export type ScreenProps = Omit<PageProps, 'data' | 'mode'>
