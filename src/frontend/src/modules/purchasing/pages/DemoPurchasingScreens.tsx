import type { DemoSession } from '../../../services/auth'
import { SharedPrivateChatPage } from '../../shared/chat/SharedPrivateChatPage'
import { AccountWorkspace } from '../account/AccountWorkspace'
import { DeliveryTrackingPage } from '../delivery/DeliveryTrackingPage'
import type { PurchasingData } from '../types/domain'
import type { OrderFilters, Theme } from '../types/types'
import { routeHash } from '../utils/workspace'
import { HistoryPage } from './HistoryPage'
import { LowStockPage } from './LowStockPage'
import { OrderDetailsPage } from './OrderDetailsPage'
import { chatDescription, chatSearchHelp } from '../utils/screenRules'
import type { ScreenProps } from './pageTypes'
import { ProposalsPage } from './ProposalsPage'
import { PurchaseOrderEditor } from './PurchaseOrderEditor'
import { DashboardContent } from './PurchasingDashboard'
import { ReportsPage } from './ReportsPage'
import { SupplierComparisonPage } from './SupplierComparisonPage'

/** Chooses the demo page for the current route. These pages use fictional records and never call the API. */
export function DemoPurchasingScreens({
  session,
  theme,
  onThemeChange,
  data,
  filters,
  onFiltersChange,
  screenProps,
  onLogout,
}: {
  session: DemoSession
  theme: Theme
  onThemeChange: (theme: Theme) => void
  /** Missing while the demo records are loading. */
  data?: PurchasingData
  filters: OrderFilters
  onFiltersChange: (filters: OrderFilters) => void
  screenProps: ScreenProps
  onLogout: () => void
}) {
  const { route, navigate, search, onDirty, notify } = screenProps
  if (route.screen === 'P09')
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
  if (route.screen === 'P10Settings')
    return (
      <AccountWorkspace
        session={session}
        section={route.section}
        theme={theme}
        onThemeChange={onThemeChange}
        navigate={navigate}
        onDirty={onDirty}
        notify={notify}
      />
    )
  if (!data) return null

  // A new key gives each address its own page state, for example its own draft form.
  const key = routeHash(route)
  const pageProps = { ...screenProps, data }
  switch (route.screen) {
    case 'P01':
      return (
        <DashboardContent
          data={data}
          filters={filters}
          onFiltersChange={onFiltersChange}
          theme={theme}
          navigate={navigate}
        />
      )
    case 'P02':
      return <LowStockPage key={key} {...pageProps} />
    case 'P03':
      return <ReportsPage key={key} {...pageProps} />
    case 'P04':
      return <PurchaseOrderEditor key={key} mode="demo" {...pageProps} />
    case 'P05':
      return <OrderDetailsPage key={key} mode="demo" {...pageProps} />
    case 'P06':
      return <SupplierComparisonPage key={key} {...pageProps} />
    case 'P07':
      return <ProposalsPage key={key} {...pageProps} />
    case 'P08':
      return <HistoryPage key={key} {...pageProps} />
    case 'P11':
      return (
        <DeliveryTrackingPage
          key={key}
          data={data}
          route={route}
          navigate={navigate}
          search={search}
          mode="demo"
          theme={theme}
        />
      )
  }
}
