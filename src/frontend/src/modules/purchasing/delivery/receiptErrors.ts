import { PurchasingApiError } from '../services/realPurchasingService'

export type ReceiptLoadFailure =
  | { status: 'unauthorized'; code: 401 | 403; message: string }
  | { status: 'error' }

export function classifyReceiptLoadFailure(error: unknown): ReceiptLoadFailure {
  if (!(error instanceof PurchasingApiError) || (error.status !== 401 && error.status !== 403))
    return { status: 'error' }

  return {
    status: 'unauthorized',
    code: error.status,
    message:
      error.status === 401
        ? 'Your session may have expired. Sign in again to view Warehouse receipts.'
        : 'Your account is not authorized to view these Warehouse receipts.',
  }
}
