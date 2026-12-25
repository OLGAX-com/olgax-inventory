import { useState } from 'react'
import type { PageProps } from './pageTypes'
import {
  Metrics,
  Panel,
  SearchField,
  SelectField,
  DefinitionList,
  Information,
  ActionBar,
} from '../components/WorkspaceUI'
import { formatLkr } from '../utils/dashboard'
import { supplierName } from '../utils/workspace'

export function SupplierComparisonPage({
  data,
  route,
  navigate,
  search,
  onSearch,
  notify,
}: PageProps) {
  const [productId, setProductId] = useState(route.productId ?? data.products[0]?.id ?? '')
  const [category, setCategory] = useState('')
  const [supplier, setSupplier] = useState(route.supplierId ?? '')
  const [checked, setChecked] = useState<string[]>([])
  const [selectedId, setSelectedId] = useState(route.offerId ?? '')
  const products = data.products.filter(
    (item) =>
      (!category || item.category === category) &&
      `${item.name} ${item.sku}`.toLowerCase().includes(search.trim().toLowerCase()),
  )
  const product = products.find((item) => item.id === productId) ?? products[0]
  const offers = data.offers.filter(
    (offer) => offer.productId === product?.id && (!supplier || offer.supplierId === supplier),
  )
  const selected = offers.find((offer) => offer.id === selectedId)
  const prepare = () => {
    if (selected)
      navigate({
        screen: 'P04',
        productId: selected.productId,
        supplierId: selected.supplierId,
        offerId: selected.id,
        warehouseId: route.warehouseId,
        alertId: data.alerts.find(
          (alert) => alert.id === route.alertId && alert.productId === selected.productId,
        )?.id,
        proposalId: data.proposals.find(
          (proposal) =>
            proposal.id === route.proposalId && proposal.productId === selected.productId,
        )?.id,
      })
  }
  const compare = () => {
    const chosen = offers.filter((offer) => checked.includes(offer.id))
    notify({
      title: chosen.length ? 'Selected supplier offers' : 'Select offers to compare',
      message: chosen.length ? (
        <ul className="p-linked-list">
          {chosen.map((offer) => (
            <li key={offer.id}>
              <strong>{supplierName(data, offer.supplierId)}</strong>
              <p>
                {offer.unitPriceLkr === null
                  ? 'Not quoted'
                  : `${formatLkr(Number(offer.unitPriceLkr))} per ${product?.unit}`}{' '}
                -{' '}
                {offer.availableQuantity === null
                  ? 'Availability unconfirmed'
                  : `${offer.availableQuantity} available`}
              </p>
            </li>
          ))}
        </ul>
      ) : (
        'Use the comparison checkboxes first. Selection does not approve a supplier or place an order.'
      ),
    })
  }
  return (
    <>
      <Metrics
        items={[
          { label: 'Suppliers', value: data.suppliers.length, note: 'Fictional demo catalog' },
          {
            label: 'Compared products',
            value: data.products.length,
            note: 'Distinct product variants',
          },
          {
            label: 'Quotes pending',
            value: data.offers.filter((offer) => offer.unitPriceLkr === null).length,
            note: 'Unpriced fixture offers',
          },
        ]}
      />
      <div className="p-filter-bar">
        <SearchField
          label="Search supplier products"
          placeholder="Search product / SKU"
          value={search}
          onChange={onSearch}
        />
        <SelectField
          label="Category"
          value={category}
          onChange={setCategory}
          options={[...new Set(data.products.map((item) => item.category))].map((value) => ({
            value,
            label: value,
          }))}
        />
        <SelectField
          label="Supplier"
          value={supplier}
          onChange={setSupplier}
          options={data.suppliers.map((item) => ({ value: item.id, label: item.name }))}
        />
        <button className="p01-primary" onClick={compare}>
          Compare selected
        </button>
      </div>
      <div className="p01-columns p-two-column">
        <Panel
          title="Compare supplier offers"
          subtitle="Select a product, compare available offers, then explicitly choose one to prepare a draft."
        >
          <label className="p-form-label">
            Product
            <select
              value={product?.id ?? ''}
              onChange={(event) => {
                setProductId(event.target.value)
                setSelectedId('')
                setChecked([])
              }}
            >
              {products.length === 0 && <option value="">No matching products</option>}
              {products.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name} - {item.sku}
                </option>
              ))}
            </select>
          </label>
          <div className="p-table-wrap">
            <table className="p-table">
              <caption className="p01-sr-only">Fictional supplier price comparison</caption>
              <thead>
                <tr>
                  <th>Compare</th>
                  <th>Supplier</th>
                  <th>Price / unit</th>
                  <th>Availability</th>
                  <th>Choose</th>
                </tr>
              </thead>
              <tbody>
                {offers.map((offer) => (
                  <tr key={offer.id}>
                    <td>
                      <input
                        type="checkbox"
                        aria-label={`Compare ${supplierName(data, offer.supplierId)}`}
                        checked={checked.includes(offer.id)}
                        onChange={(event) =>
                          setChecked(
                            event.target.checked
                              ? [...checked, offer.id]
                              : checked.filter((id) => id !== offer.id),
                          )
                        }
                      />
                    </td>
                    <td>{supplierName(data, offer.supplierId)}</td>
                    <td>
                      {offer.unitPriceLkr === null
                        ? 'Not quoted'
                        : formatLkr(Number(offer.unitPriceLkr))}
                    </td>
                    <td>{offer.availableQuantity ?? 'Unconfirmed'}</td>
                    <td>
                      <button
                        aria-pressed={selected?.id === offer.id}
                        onClick={() => setSelectedId(offer.id)}
                      >
                        {selected?.id === offer.id ? 'Selected' : 'Select offer'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {!offers.length && (
            <p className="p01-empty" role="status">
              No offers match these filters.
            </p>
          )}
          <Information title="Supplier selection checks">
            <p>
              Prices are fictional, in LKR per displayed unit. Compare availability, supplier terms,
              and quote validity.
            </p>
            <p>
              No automatic preferred supplier, tax calculation, or quotation request is performed.
            </p>
          </Information>
        </Panel>
        <Panel
          title="Selected product"
          subtitle={product ? `${product.name} - ${product.sku}` : 'No product selected'}
        >
          <DefinitionList
            items={[
              ['Product unit', product?.unit ?? 'Not selected'],
              ['Compared suppliers', offers.length],
              [
                'Selected supplier',
                selected ? supplierName(data, selected.supplierId) : 'Select an offer',
              ],
              [
                'Unit price',
                selected?.unitPriceLkr
                  ? formatLkr(Number(selected.unitPriceLkr))
                  : 'Not established',
              ],
              ['Lead time', selected?.leadTimeNote ?? 'Not confirmed'],
              ['Price validity', selected?.validUntil ?? 'Not confirmed'],
              [
                'Previous orders',
                selected
                  ? data.orders.filter(
                      (order) =>
                        order.supplierId === selected.supplierId &&
                        order.lines.some((line) => line.productId === selected.productId),
                    ).length
                  : 'Select an offer',
              ],
            ]}
          />
          <button className="p01-primary" disabled={!selected} onClick={prepare}>
            Add selected offer to draft
          </button>
          {selected && (
            <button
              className="p-secondary-action"
              onClick={() => navigate({ screen: 'P08', supplierId: selected.supplierId })}
            >
              View supplier history
            </button>
          )}
          <p className="p-caution">Supplier communication needs an agreed integration contract.</p>
          <button disabled>Request quotation</button>
        </Panel>
      </div>
      <ActionBar
        title="Review supplier terms"
        note="Selecting an offer is only a local draft handoff."
      >
        <button onClick={() => navigate({ screen: 'P07', productId: product?.id })}>
          View proposals
        </button>
        <button className="p01-primary" disabled={!selected} onClick={prepare}>
          Prepare purchase draft
        </button>
      </ActionBar>
    </>
  )
}
