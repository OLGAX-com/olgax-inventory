import { useState, type ReactNode } from 'react'
import { countError } from '../../../branch/services/branchRules'
import type { StaffProduct } from '../../types/staffTypes'
import { StaffPanel, StaffPill } from '../StaffUI'

export function BarcodePanel({
  placeholder,
  hint,
  error,
  camera,
  onIdentify,
}: {
  placeholder: string
  hint: string
  error: string
  /** Builds the camera area. It receives the function that takes a scanned code. */
  camera: (onScan: (code: string) => void) => ReactNode
  onIdentify: (code: string) => void
}) {
  const [code, setCode] = useState('')
  const [cameraOpen, setCameraOpen] = useState(false)
  return (
    <StaffPanel
      title="Scan barcode or QR code"
      description="Use your device camera or a connected barcode scanner."
    >
      <div className="bs-two-buttons">
        <button
          type="button"
          className={!cameraOpen ? 'bs-primary' : ''}
          onClick={() => setCameraOpen(false)}
        >
          ▣ &nbsp; Enter Barcode
        </button>
        <button
          type="button"
          className={cameraOpen ? 'bs-primary' : ''}
          onClick={() => setCameraOpen(true)}
        >
          ⌗ &nbsp; Camera Scan
        </button>
      </div>
      <div className="bs-scan-frame">
        <div className="bs-barcode">|||| ||| ||||| || |||||| | |||||</div>
        <span>Center the barcode inside the frame</span>
      </div>
      {cameraOpen &&
        camera((scanned) => {
          setCode(scanned)
          onIdentify(scanned)
        })}
      <div className="bs-input-action">
        <input
          aria-label="Product barcode or SKU"
          value={code}
          placeholder={placeholder}
          onChange={(event) => setCode(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') onIdentify(code)
          }}
        />
        <button type="button" className="bs-primary" onClick={() => onIdentify(code)}>
          Identify Product
        </button>
      </div>
      {error && (
        <p className="bs-error" role="alert">
          {error}
        </p>
      )}
      <small className="bs-muted">{hint}</small>
    </StaffPanel>
  )
}

export function IdentifiedProduct({
  product,
  description,
  children,
}: {
  product?: StaffProduct
  description: string
  children?: ReactNode
}) {
  return (
    <StaffPanel title="Product identified" description={description}>
      {product ? (
        <>
          <div className="bs-product-identity">
            <span>▣</span>
            <div>
              <strong>{product.name}</strong>
              <small>
                {product.sku} · {product.category}
              </small>
            </div>
            <StaffPill status="Verified" />
          </div>
          {[
            ['BARCODE', product.barcode],
            ['SUPPLIER', product.supplier],
            ['CURRENT STOCK', `${product.stock} units`],
            ['BATCH', product.batch],
            ['EXPIRY DATE', product.expiry],
            ['UNIT PRICE', product.price],
          ].map(([label, value]) => (
            <div className="bs-kv" key={label}>
              <small>{label}</small>
              <strong>{value || 'Unavailable'}</strong>
            </div>
          ))}
          {children}
        </>
      ) : (
        <p>No inventory is available to identify.</p>
      )}
    </StaffPanel>
  )
}

const countReasons = ['Stock count correction', 'Stock received', 'Stock issued']

export function StockUpdateForm({
  product,
  quantity,
  onQuantityChange,
  hint,
  onSave,
}: {
  product?: StaffProduct
  quantity: string
  onQuantityChange: (quantity: string) => void
  hint: string
  onSave: (quantity: number, reason: string) => void
}) {
  const [reason, setReason] = useState(countReasons[0])
  const [error, setError] = useState('')
  return (
    <StaffPanel
      title="Update stock quantity"
      description="Confirm physical stock after scanning the product."
    >
      <div className="bs-form-grid">
        <label>
          CURRENT QUANTITY
          <input value={product ? `${product.stock} units` : '—'} readOnly />
        </label>
        <label>
          NEW QUANTITY
          <input
            value={quantity}
            type="number"
            min="0"
            onChange={(event) => onQuantityChange(event.target.value)}
          />
        </label>
        <label className="bs-full">
          EXPIRY DATE
          {product?.expiry ? (
            <input type="date" value={product.expiry} readOnly />
          ) : (
            <input value="Unavailable" readOnly />
          )}
        </label>
        <label className="bs-full">
          REASON
          <select value={reason} onChange={(event) => setReason(event.target.value)}>
            {countReasons.map((text) => (
              <option key={text}>{text}</option>
            ))}
          </select>
        </label>
      </div>
      <div className="bs-info">{hint}</div>
      {error && (
        <p className="bs-error" role="alert">
          {error}
        </p>
      )}
      <button
        type="button"
        className="bs-primary bs-wide"
        disabled={!product}
        onClick={() => {
          const problem = countError(quantity)
          setError(problem)
          if (!problem) onSave(Number(quantity), reason)
        }}
      >
        ✓ &nbsp; Save Stock Update
      </button>
    </StaffPanel>
  )
}

const issues = [
  {
    type: 'Damaged',
    label: 'Damaged Product',
    description: 'Broken packaging, leakage or spoilage',
    icon: '!',
  },
  {
    type: 'Expired',
    label: 'Expired Product',
    description: 'Expired stock must be isolated from sale',
    icon: '!',
  },
  {
    type: 'Near Expiry',
    label: 'Near-Expiry Product',
    description: 'Flag items for priority review',
    icon: '⌛',
  },
] as const
export type IssueType = (typeof issues)[number]['type']

export function ReportIssuePanel({
  disabled,
  actionText,
  onReport,
  children,
}: {
  disabled: boolean
  actionText: (type: IssueType) => string
  onReport: (type: IssueType) => void
  children: ReactNode
}) {
  return (
    <StaffPanel
      title="Report product issues"
      description="Flag damaged, expired or near-expiry stock for review."
    >
      <div className="bs-action-list">
        {issues.map((issue) => (
          <button
            key={issue.type}
            type="button"
            disabled={disabled}
            onClick={() => onReport(issue.type)}
          >
            <i>{issue.icon}</i>
            <span>
              <strong>{issue.label}</strong>
              <small>{issue.description}</small>
            </span>
            <b>{actionText(issue.type)}</b>
          </button>
        ))}
      </div>
      <div className="bs-info">{children}</div>
    </StaffPanel>
  )
}
