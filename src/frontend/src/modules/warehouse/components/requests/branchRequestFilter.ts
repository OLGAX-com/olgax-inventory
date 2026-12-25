import { matchesSearch } from '../../../../utils/search.ts'
import type { BranchRequest } from '../../types/warehouseTypes'

export function filterBranchRequests(
  requests: BranchRequest[],
  { search, branch, status }: { search: string; branch: string; status: string },
): BranchRequest[] {
  return requests.filter(
    (request) =>
      matchesSearch(search, [
        request.id,
        request.branchName,
        ...request.items.flatMap((item) => [item.name, item.sku]),
      ]) &&
      (branch === 'All' || request.branchName === branch) &&
      (status === 'All' || request.status === status),
  )
}
