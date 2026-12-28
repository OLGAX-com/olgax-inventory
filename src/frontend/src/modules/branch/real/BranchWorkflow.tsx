import type { ReactNode } from 'react'
import { StockCountForm } from '../components/inventory/StockCountForm'
import { InventoryPage } from '../pages/InventoryPage'
import type { LoadProducts, SaveBranchRecord, Workspace } from './branchApi'
import { RealBranchSettings } from './RealBranchSettings'
import { RealManagerExceptions } from './RealManagerExceptions'
import { RealManagerHistory } from './RealManagerHistory'
import { RealManagerReports } from './RealManagerReports'
import { RealManagerRequests } from './RealManagerRequests'
import { RealManagerStaffDetails } from './RealManagerStaffDetails'
import { RealStaffExceptions } from './RealStaffExceptions'
import { RealStaffRequests } from './RealStaffRequests'
import { RealStaffScan } from './RealStaffScan'

type Props = {
  data: Workspace
  page: string
  manager: boolean
  /** User id of the signed-in member. */
  actor: string
  save: SaveBranchRecord
  loadProducts: LoadProducts
  error?: string
  passwordPanel?: ReactNode
}

/** Opens the live screen of one menu page. Managers and staff have different screens. */
export function BranchWorkflow(props: Props) {
  if (props.page === 'settings')
    return (
      <RealBranchSettings
        data={props.data}
        manager={props.manager}
        actorId={props.actor}
        save={props.save}
        passwordPanel={props.passwordPanel}
      />
    )
  return props.manager ? <ManagerPage {...props} /> : <StaffPage {...props} />
}

function ManagerPage({ page, data, actor, save, error, loadProducts }: Props) {
  if (page === 'inventory')
    return (
      <>
        <InventoryPage workspace={data} />
        <StockCountForm data={data} save={save} />
      </>
    )
  if (page === 'requests')
    return <RealManagerRequests loadProducts={loadProducts} data={data} save={save} error={error} />
  if (page === 'history') return <RealManagerHistory data={data} save={save} />
  if (page === 'exceptions') return <RealManagerExceptions data={data} save={save} />
  if (page === 'reports') return <RealManagerReports data={data} save={save} />
  if (page === 'staff') return <RealManagerStaffDetails data={data} save={save} actor={actor} />
  return null
}

function StaffPage({ page, data, actor, save }: Props) {
  if (page === 'scan') return <RealStaffScan data={data} save={save} />
  if (page === 'requests') return <RealStaffRequests data={data} save={save} />
  if (page === 'exceptions') return <RealStaffExceptions data={data} actor={actor} save={save} />
  return null
}
