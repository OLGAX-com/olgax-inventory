import type { RealSession } from '../../../services/auth'
import { SharedPrivateChatPage } from '../../shared/chat/SharedPrivateChatPage'
import { BuyerOrders } from '../../supplier/pages/BuyerOrders'
import { BuyerProposals } from '../../supplier/pages/BuyerProposals'
import { AccountSections } from '../account/AccountWorkspace'
import { RealDeliveryReceiptsPage } from '../delivery/RealDeliveryReceiptsPage'
import type { SupplierUpdates } from '../hooks/useSupplierUpdates'
import type { PurchasingData, PurchasingPreferences } from '../types/domain'
import type { OrderFilters, Theme } from '../types/types'
import { DEFAULT_REPORT_PERIOD_DAYS } from '../utils/reportPeriods'
import { routeHash } from '../utils/workspace'
import { BranchRequests } from './BranchRequests'
import { IssuedOrders } from './IssuedOrders'
import { OrderDetailsPage } from './OrderDetailsPage'
import { chatDescription, chatSearchHelp } from '../utils/screenRules'
import type { ScreenProps } from './pageTypes'
import { PurchaseOrderEditor } from './PurchaseOrderEditor'
import { RealDraftDashboard } from './RealDraftDashboard'
import { RealDraftHistoryPage } from './RealDraftHistoryPage'
import { RealDraftReportsPage } from './RealDraftReportsPage'
import { RealLowStockPage } from './RealLowStockPage'
import {
  RealPurchasingPreferencesPage,
  RealPurchasingProfilePage,
} from './RealPurchasingPreferencesPage'
import { RealSupplierComparisonPage } from './RealSupplierComparisonPage'

/**
 * Chooses the real page for the current route. Every page reads its records from the API.
 * The API checks the role and the owner of each record; hiding a button here is not a security rule.
 */
export function RealPurchasingScreens({
  session,
  theme,
  onThemeChange,
  data,
  draftsFailed,
  filters,
  onFiltersChange,
  preferences,
  onPreferencesChange,
  supplierUpdates,
  screenProps,
  onLogout,
  onExpired,
  onPasswordChanged,
}: {
  session: RealSession
  theme: Theme
  onThemeChange: (theme: Theme) => void
  /** Missing while the drafts are loading or when they could not be loaded. */
  data?: PurchasingData
  draftsFailed: boolean
  filters: OrderFilters
  onFiltersChange: (filters: OrderFilters) => void
  preferences: PurchasingPreferences | null
  onPreferencesChange: (preferences: PurchasingPreferences) => void
  supplierUpdates: SupplierUpdates
  screenProps: ScreenProps
  onLogout: () => void
  onExpired: () => void
  onPasswordChanged: () => void
}) {
  const { route, navigate, search, onSearch, notify, service, onChanged, onDirty } = screenProps
  // A new key gives each address its own page state, for example its own draft form.
  const key = routeHash(route)
  const openDashboard = () => navigate({ screen: 'P01' })
  const issuedOrders = (
    <IssuedOrders
      key={'issued-' + key}
      workspace={supplierUpdates.workspace}
      error={supplierUpdates.error}
      refresh={supplierUpdates.refresh}
      route={route}
      navigate={navigate}
      search={search}
      onSearch={onSearch}
    />
  )
  const settingsTabs = (
    <AccountSections section={route.section ?? 'security'} theme={theme} navigate={navigate} />
  )
  const showReleasedOrder = async () => {
    supplierUpdates.refresh()
    // The draft became an issued order, so its draft address is closed.
    if (route.orderId) navigate({ screen: 'P05' })
    await onChanged()
  }
  switch (route.screen) {
    case 'P01':
      return (
        <>
          {/* The dashboard contains the issued orders, so they are shown alone only without it. */}
          {draftsFailed && issuedOrders}
          {data && (
            <RealDraftDashboard
              data={data}
              filters={filters}
              onFiltersChange={onFiltersChange}
              workspace={supplierUpdates.workspace}
              error={supplierUpdates.error}
              refresh={supplierUpdates.refresh}
              navigate={navigate}
              service={service}
            />
          )}
        </>
      )
    case 'P02':
      return (
        <RealLowStockPage
          key={key}
          navigate={navigate}
          service={service}
          search={search}
          onReauthenticate={onLogout}
          onBack={openDashboard}
        />
      )
    case 'P03':
      return (
        <>
          {data && (
            <RealDraftReportsPage
              key={preferences?.defaultReportPeriodDays}
              data={data}
              search={search}
              onSearch={onSearch}
              navigate={navigate}
              notify={notify}
              defaultReportPeriodDays={
                preferences?.defaultReportPeriodDays ?? DEFAULT_REPORT_PERIOD_DAYS
              }
              service={service}
            />
          )}
          {issuedOrders}
        </>
      )
    case 'P04':
      return data && <PurchaseOrderEditor key={key} mode="real" {...screenProps} data={data} />
    case 'P05':
      return (
        <>
          {data && route.orderId && (
            <OrderDetailsPage key={key} mode="real" {...screenProps} data={data} />
          )}
          <BuyerOrders
            session={session}
            onExpired={onExpired}
            search={search}
            onDraft={(orderId) => navigate({ screen: 'P05', orderId })}
            onRelease={showReleasedOrder}
          />
        </>
      )
    case 'P06':
      return data && <RealSupplierComparisonPage key={key} {...screenProps} data={data} />
    case 'P07':
      return (
        <>
          <BranchRequests service={service} search={search} />
          <BuyerProposals
            session={session}
            onExpired={onExpired}
            search={search}
            onSearch={onSearch}
          />
        </>
      )
    case 'P08':
      return (
        <>
          {data && (
            <RealDraftHistoryPage
              key={key}
              data={data}
              search={search}
              onSearch={onSearch}
              navigate={navigate}
              notify={notify}
              routeOrderId={route.orderId}
              routeQuotationId={route.quotationId}
              service={service}
            />
          )}
          {issuedOrders}
        </>
      )
    case 'P09':
      return (
        <SharedPrivateChatPage
          key={`${session.user.id}:${session.user.username}`}
          session={session}
          search={search}
          onReauthenticate={onLogout}
          description={chatDescription}
          searchHelp={chatSearchHelp}
        />
      )
    case 'P10Settings':
      return route.section === 'profile' ? (
        <RealPurchasingProfilePage key={key} tabs={settingsTabs} session={session} />
      ) : (
        <RealPurchasingPreferencesPage
          key={key}
          tabs={settingsTabs}
          session={session}
          service={service}
          theme={theme}
          onThemeChange={onThemeChange}
          onDirty={onDirty}
          onPreferencesChange={onPreferencesChange}
          onExpired={onExpired}
          onPasswordChanged={onPasswordChanged}
        />
      )
    case 'P11':
      return (
        <>
          {issuedOrders}
          <RealDeliveryReceiptsPage
            key={key}
            getReceipts={service.getWarehouseReceipts}
            search={search}
            onReauthenticate={onLogout}
            onBack={openDashboard}
          />
        </>
      )
  }
}
