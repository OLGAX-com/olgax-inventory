import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { formatLocalDateTime } from '../../../utils/dateTime'
import { Panel, SearchField } from '../components/WorkspaceUI'
import type { PageProps } from '../pages/pageTypes'
import type { SupplierPublishedOffer, SupplierPublishedOfferRevision } from '../types/domain'
import { SEARCH_DELAY_MS } from '../utils/workspace'

const OFFERS_PER_PAGE = 25
const countPages = (total: number) => Math.max(1, Math.ceil(total / OFFERS_PER_PAGE))

/** Offers that suppliers published in their own portal. They are separate from the recorded quotations. */
export function SupplierOffers({
  data,
  service,
}: {
  data: PageProps['data']
  service: PageProps['service']
}) {
  const [offers, setOffers] = useState<SupplierPublishedOffer[]>([])
  const [total, setTotal] = useState(0)
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading')
  const [message, setMessage] = useState('')
  const [productSkuId, setProductSkuId] = useState('')
  const [supplierId, setSupplierId] = useState('')
  const [search, setSearch] = useState('')
  const [availableOnly, setAvailableOnly] = useState(false)
  const [page, setPage] = useState(1)
  const requestSequence = useRef(0)
  // Raising the number makes load() ignore the answer of any request that is still running.
  const ignorePendingRequest = useCallback(() => {
    requestSequence.current++
  }, [])
  const [historyFor, setHistoryFor] = useState<SupplierPublishedOffer>()
  const [history, setHistory] = useState<SupplierPublishedOfferRevision[] | null>(null)
  const [historyMessage, setHistoryMessage] = useState('')
  const load = useCallback(async () => {
    const token = ++requestSequence.current
    setState('loading')
    setMessage('')
    try {
      if (!service.getSupplierOffers) throw new Error('Supplier offer feed is unavailable.')
      const result = await service.getSupplierOffers({
        productSkuId: productSkuId || undefined,
        supplierId: supplierId || undefined,
        search: search.trim() || undefined,
        availableOnly,
        page,
        pageSize: OFFERS_PER_PAGE,
      })
      if (requestSequence.current !== token) return
      const lastPage = countPages(result.total)
      // The list became shorter, for example after an offer expired.
      if (page > lastPage) {
        setPage(lastPage)
        return
      }
      setOffers(result.items)
      setTotal(result.total)
      setState('ready')
    } catch (error) {
      if (requestSequence.current !== token) return
      setMessage(error instanceof Error ? error.message : 'Supplier offers could not be loaded.')
      setState('error')
    }
  }, [service, productSkuId, supplierId, search, availableOnly, page])
  useEffect(() => {
    const timer = window.setTimeout(() => void load(), search ? SEARCH_DELAY_MS : 0)
    return () => {
      window.clearTimeout(timer)
      ignorePendingRequest()
    }
  }, [load, search, ignorePendingRequest])
  const changeFilter = (change: () => void) => {
    setPage(1)
    change()
  }
  const suppliers = useMemo(
    () =>
      [...new Map(offers.map((o) => [o.supplierId, o.supplierName])).entries()].sort((a, b) =>
        a[1].localeCompare(b[1]),
      ),
    [offers],
  )
  const products = useMemo(() => {
    const all = new Map(data.products.map((p) => [p.id, p]))
    for (const offer of offers)
      if (!all.has(offer.productSkuId))
        all.set(offer.productSkuId, {
          id: offer.productSkuId,
          sku: offer.sku,
          name: offer.productName,
          unit: offer.unitName,
          category: '',
        })
    return [...all.values()].sort((a, b) => a.name.localeCompare(b.name))
  }, [data.products, offers])
  const openHistory = async (offer: SupplierPublishedOffer) => {
    setHistoryFor(offer)
    setHistory(null)
    setHistoryMessage('')
    try {
      if (!service.getSupplierOfferHistory)
        throw new Error('Supplier offer history is unavailable.')
      setHistory(await service.getSupplierOfferHistory(offer.id))
    } catch (error) {
      setHistoryMessage(
        error instanceof Error ? error.message : 'Offer history could not be loaded.',
      )
    }
  }
  const pageCount = countPages(total)
  const sorted = [...offers].sort(
    (a, b) =>
      a.productName.localeCompare(b.productName) ||
      a.unitPrice - b.unitPrice ||
      a.supplierName.localeCompare(b.supplierName),
  )
  return (
    <Panel
      title="Supplier-published offers"
      subtitle="Authenticated Supplier offers for active product SKUs. External quotations below remain separately sourced buyer records."
    >
      <div className="p-quotation-fields">
        <label className="p-form-label">
          Product / SKU
          <select
            value={productSkuId}
            onChange={(e) => changeFilter(() => setProductSkuId(e.target.value))}
          >
            <option value="">All offered products</option>
            {products.map((p) => (
              <option key={p.id} value={p.id}>
                {p.sku} · {p.name}
              </option>
            ))}
          </select>
        </label>
        <label className="p-form-label">
          Supplier
          <select
            value={supplierId}
            onChange={(e) => changeFilter(() => setSupplierId(e.target.value))}
          >
            <option value="">All suppliers</option>
            {suppliers.map(([id, name]) => (
              <option value={id} key={id}>
                {name}
              </option>
            ))}
          </select>
        </label>
        <SearchField
          label="Search supplier offers"
          placeholder="Supplier, SKU, or product"
          value={search}
          onChange={(value) => changeFilter(() => setSearch(value))}
        />
        <label className="p-form-label p-offer-available-filter">
          <input
            type="checkbox"
            checked={availableOnly}
            onChange={(e) => changeFilter(() => setAvailableOnly(e.target.checked))}
          />{' '}
          Available quantity is stated and greater than zero
        </label>
      </div>
      {state === 'loading' && <p role="status">Loading Supplier-authored offers…</p>}
      {state === 'error' && (
        <div role="alert">
          <p>{message}. No external quote or demo values were substituted.</p>
          <button type="button" onClick={() => void load()}>
            Retry Supplier offers
          </button>
        </div>
      )}
      {state === 'ready' && !sorted.length && (
        <p className="p01-empty" role="status">
          No active, unexpired Supplier offers match these filters.
        </p>
      )}
      {state === 'ready' && sorted.length > 0 && (
        <>
          <p className="p-supplier-offers-page-info" role="status">
            Showing {(page - 1) * OFFERS_PER_PAGE + 1}–{Math.min(page * OFFERS_PER_PAGE, total)} of{' '}
            {total} offers
          </p>
          <div className="p-table-wrap p-supplier-offers-table-wrap">
            <table className="p-table p-supplier-offers-table">
              <caption className="p01-sr-only">
                Supplier-authored active product offers, ordered by product and price
              </caption>
              <thead>
                <tr>
                  <th scope="col">Product / SKU</th>
                  <th scope="col">Supplier</th>
                  <th scope="col">Price / unit</th>
                  <th scope="col">Reported availability</th>
                  <th scope="col">Valid until</th>
                  <th scope="col">Source</th>
                  <th scope="col">Details</th>
                </tr>
              </thead>
              <tbody>
                {sorted.map((o) => (
                  <tr key={o.id}>
                    <th scope="row">
                      {o.productName}
                      <small>{o.sku}</small>
                    </th>
                    <td>{o.supplierName}</td>
                    <td>
                      {o.currencyCode} {o.unitPrice.toFixed(2)}
                      <small>per {o.unitName}</small>
                    </td>
                    <td>
                      {o.availableQuantity == null
                        ? 'Not stated'
                        : `${o.availableQuantity} ${o.unitCode}`}
                    </td>
                    <td>{o.validUntilUtc ? formatLocalDateTime(o.validUntilUtc) : 'No expiry'}</td>
                    <td>
                      <span className="p-source-label">Supplier-published · rev {o.revision}</span>
                    </td>
                    <td>
                      <button type="button" onClick={() => void openHistory(o)}>
                        Offer history
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <nav className="p-supplier-offers-pagination" aria-label="Supplier offer pages">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((value) => value - 1)}
            >
              Previous
            </button>
            <span>
              Page {page} of {pageCount}
            </span>
            <button
              type="button"
              disabled={page >= pageCount}
              onClick={() => setPage((value) => value + 1)}
            >
              Next
            </button>
          </nav>
        </>
      )}
      <p className="p-caution">
        Only identical Admin SKU, LKR currency, and canonical unit values are compared. Supplier
        availability is not warehouse stock. No supplier is selected automatically.
      </p>
      {historyFor && (
        <Panel
          title={`Supplier offer history — ${historyFor.sku}`}
          subtitle={`${historyFor.supplierName} · ${historyFor.productName}`}
        >
          <OfferHistory
            history={history}
            error={historyMessage}
            onRetry={() => void openHistory(historyFor)}
          />
        </Panel>
      )}
    </Panel>
  )
}

function OfferHistory({
  history,
  error,
  onRetry,
}: {
  /** Null while the history is loading. */
  history: SupplierPublishedOfferRevision[] | null
  error: string
  onRetry: () => void
}) {
  return (
    <>
      {error && (
        <div role="alert">
          <p>{error}</p>
          <button type="button" onClick={onRetry}>
            Retry history
          </button>
        </div>
      )}
      {history === null && !error && <p role="status">Loading offer history…</p>}
      {history?.length === 0 && <p className="p01-empty">No offer history is available.</p>}
      {history && history.length > 0 && (
        <ol className="p-revision-timeline">
          {history.map((revision) => (
            <li key={revision.revision}>
              <h3>
                Revision {revision.revision} · {revision.status}
              </h3>
              <p>
                {revision.currencyCode} {revision.unitPrice.toFixed(2)} per {revision.unitName} ·
                Availability {revision.availableQuantity ?? 'not stated'} · Expiry{' '}
                {revision.validUntilUtc ? formatLocalDateTime(revision.validUntilUtc) : 'none'}
              </p>
              <small>
                {revision.actorName} · {formatLocalDateTime(revision.changedAtUtc)}
              </small>
            </li>
          ))}
        </ol>
      )}
    </>
  )
}
