import { useState } from 'react'
import { OfferFormPanel } from '../components/offers/OfferFormPanel'
import { OfferHistoryModal, WithdrawOfferModal } from '../components/offers/OfferModals'
import { OfferPagination, OfferTable } from '../components/offers/OfferTable'
import { useOfferForm } from '../components/offers/useOfferForm'
import { useOfferHistory } from '../components/offers/useOfferHistory'
import { SectionTabs, type CatalogueSection } from '../components/ui/SectionTabs'
import { Banner, Note, Panel } from '../components/ui/SupplierUI'
import { offerPages } from '../services/offerRules'
import { filterSupplierOffers, match } from '../services/presentation'
import { offerPageForSearch } from '../services/workflowPresentation'
import type { Portal, SupplierOffer } from '../types/portal'

const statuses = ['All', 'Active', 'Expired', 'Withdrawn'] as const

export function LiveOffers({
  portal,
  search,
  onSectionChange,
}: {
  portal: Portal
  search: string
  onSectionChange: (section: CatalogueSection) => void
}) {
  const [offerSearch, setOfferSearch] = useState('')
  const [status, setStatus] = useState<(typeof statuses)[number]>('All')
  const [pageState, setPageState] = useState({ search, page: 1 })
  const [notice, setNotice] = useState('')
  const [withdrawing, setWithdrawing] = useState<SupplierOffer>()
  const [withdrawPending, setWithdrawPending] = useState(false)
  const offerForm = useOfferForm(portal, setNotice)
  const history = useOfferHistory(portal)

  const setPage = (page: number) => setPageState({ search, page })
  const matching = filterSupplierOffers(portal.offers, offerSearch, status).filter((offer) =>
    match(search, offer.sku, offer.productName, offer.status, offer.supplierName),
  )
  const pages = offerPages(matching, offerPageForSearch(search, pageState))

  const confirmWithdraw = async () => {
    if (!withdrawing) return
    setWithdrawPending(true)
    const withdrawn = await portal.withdrawOffer(withdrawing)
    setWithdrawPending(false)
    setWithdrawing(undefined)
    if (withdrawn) setNotice('Offer withdrawn.')
  }

  return (
    <div className="srm-page srm-proposals srm-supplier-offers">
      <SectionTabs selected="offers" onChange={onSectionChange} />
      <div className="srm-floating-badge">
        {portal.data.profile.company || portal.data.profile.name}
      </div>
      <Banner
        icon="box"
        title="Publish your price and available supply for an existing AUREVIX product SKU."
        subtitle="Availability is supplier-reported capacity. It does not change warehouse or branch inventory."
      />
      {notice && <Note>{notice}</Note>}
      {portal.offersError && (
        <div role="alert">
          <p>{portal.offersError}</p>
          <button type="button" onClick={portal.reloadOffers}>
            Retry offers
          </button>
        </div>
      )}
      <OfferFormPanel portal={portal} offerForm={offerForm} />
      <Panel
        title="My Product Offers"
        subtitle="Review current, expired and withdrawn offers and their immutable revision history."
      >
        <div className="srm-offer-list-filters">
          <label className="srm-field">
            <span>SEARCH PRODUCT OR SKU</span>
            <input
              type="search"
              value={offerSearch}
              onChange={(event) => {
                setOfferSearch(event.target.value)
                setPage(1)
              }}
              placeholder="Product name or canonical SKU"
            />
          </label>
          <label className="srm-field">
            <span>OFFER STATUS</span>
            <select
              value={status}
              onChange={(event) => {
                setStatus(event.target.value as typeof status)
                setPage(1)
              }}
            >
              {statuses.map((option) => (
                <option key={option}>{option}</option>
              ))}
            </select>
          </label>
        </div>
        {portal.offersLoading && <p role="status">Loading product offers…</p>}
        {!portal.offersLoading && !matching.length && (
          <p className="sp-live-empty" role="status">
            No product offers match this filter.
          </p>
        )}
        {matching.length > 0 && (
          <>
            <p className="srm-offer-page-info" role="status">
              Showing {pages.first}–{pages.last} of {matching.length} offers
            </p>
            <OfferTable
              offers={pages.rows}
              onEdit={offerForm.open}
              onHistory={(offer) => void history.open(offer)}
              onWithdraw={setWithdrawing}
            />
            <OfferPagination pages={pages} onChange={setPage} />
          </>
        )}
      </Panel>
      {history.offer && (
        <OfferHistoryModal
          offer={history.offer}
          revisions={history.revisions}
          error={history.error}
          onRetry={() => history.offer && void history.open(history.offer)}
          onClose={history.close}
        />
      )}
      {withdrawing && (
        <WithdrawOfferModal
          offer={withdrawing}
          saving={withdrawPending}
          onConfirm={() => void confirmWithdraw()}
          onClose={() => setWithdrawing(undefined)}
        />
      )}
    </div>
  )
}
