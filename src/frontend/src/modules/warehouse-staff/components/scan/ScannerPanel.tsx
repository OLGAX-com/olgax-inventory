import { useRef, useState } from 'react'
import { useWarehouseStaff } from '../../data/warehouseStaffStore'
import { WarehouseStaffPanel } from '../WarehouseStaffChrome'
import { BarcodeIcon } from './BarcodeIcon'
import { useBarcodeCamera } from './useBarcodeCamera'

type Props = {
  code: string
  notFound: boolean
  onCodeChange: (code: string) => void
  onScanned: (code: string) => void
  onEnterManually: () => void
  onRegister: (code: string) => void
}

/** Reads a product code with the camera, a picture, a barcode reader or the keyboard. */
export function ScannerPanel({
  code,
  notFound,
  onCodeChange,
  onScanned,
  onEnterManually,
  onRegister,
}: Props) {
  const { isRealMode } = useWarehouseStaff()
  const [mode, setMode] = useState<'camera' | 'barcode'>('camera')
  const { videoRef, active, status, stop, toggle, readImage } = useBarcodeCamera(onScanned)
  const barcodeInputRef = useRef<HTMLInputElement | null>(null)
  const imageInputRef = useRef<HTMLInputElement | null>(null)

  return (
    <WarehouseStaffPanel
      title="Scan barcode or QR code"
      description="Scan received cartons or stored products using your device camera or barcode reader."
    >
      <div className="ws-scanner-modes">
        <button
          type="button"
          className={mode === 'camera' ? 'active' : ''}
          onClick={() => setMode('camera')}
        >
          ▣ &nbsp; Camera Scan
        </button>
        <button
          type="button"
          className={mode === 'barcode' ? 'active' : ''}
          onClick={() => {
            stop()
            setMode('barcode')
            window.setTimeout(() => barcodeInputRef.current?.focus(), 0)
          }}
        >
          ⌕ &nbsp; Enter Barcode
        </button>
      </div>

      {mode === 'camera' && (
        <div className={`ws-viewfinder-box ${active ? 'ws-camera-active' : ''}`}>
          {active && (
            <video ref={videoRef} autoPlay playsInline muted className="ws-camera-video" />
          )}
          {active && <div className="ws-laser-line" />}
          <div className="ws-viewfinder-reticle">
            <div className="ws-corner-tl" />
            <div className="ws-corner-tr" />
            <div className="ws-corner-bl" />
            <div className="ws-corner-br" />
            {!active && <BarcodeIcon />}
          </div>
          <span className="ws-viewfinder-hint">
            {active
              ? 'Scanning active... hold barcode steady'
              : 'Center the barcode inside the frame'}
          </span>
        </div>
      )}

      <div className="ws-scan-actions">
        <button
          type="button"
          className={active ? 'ws-btn-secondary' : 'ws-btn-primary'}
          style={{ flex: 1 }}
          onClick={() => {
            setMode('camera')
            void toggle()
          }}
        >
          ▣ &nbsp; {active ? 'Stop Camera' : 'Start Camera'}
        </button>
        <button
          type="button"
          className="ws-btn-secondary"
          style={{ flex: 1 }}
          onClick={onEnterManually}
        >
          ⌕ &nbsp; Enter SKU / Barcode
        </button>
      </div>

      <div className="ws-camera-footer-note">
        <span>Camera permission required for live scanning.</span>
        <input
          ref={imageInputRef}
          type="file"
          accept="image/*"
          hidden
          onChange={(e) => {
            const file = e.target.files?.[0]
            // Clearing the field lets the user choose the same picture again.
            e.target.value = ''
            if (file) void readImage(file)
          }}
        />
        <button
          type="button"
          className="ws-btn-secondary"
          style={{ padding: '4px 10px', fontSize: '11px' }}
          onClick={() => imageInputRef.current?.click()}
        >
          Scan from Image
        </button>
      </div>

      {status && (
        <p
          role="status"
          style={{
            fontSize: '12px',
            color: 'var(--ws-muted)',
            marginTop: '8px',
            marginBottom: 0,
          }}
        >
          {status}
        </p>
      )}

      <div className="ws-barcode-input-row">
        <input
          ref={barcodeInputRef}
          value={code}
          onChange={(e) => onCodeChange(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && onScanned(code)}
          placeholder={isRealMode ? 'SKU or barcode' : 'e.g. 4790123456796 or SKU-R25'}
          aria-label="Barcode input"
        />
        <button type="button" className="ws-btn-primary" onClick={() => onScanned(code)}>
          Identify Product
        </button>
      </div>

      {notFound && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '10px',
            flexWrap: 'wrap',
            marginTop: '8px',
          }}
        >
          <p role="alert" style={{ color: 'var(--ws-red)', margin: 0 }}>
            No unique inventory match. Check the SKU or barcode.
          </p>
          <button
            type="button"
            className="ws-btn-secondary"
            style={{ padding: '5px 10px', fontSize: '11px' }}
            onClick={() => onRegister(code)}
          >
            + Register Scanned Product
          </button>
        </div>
      )}
    </WarehouseStaffPanel>
  )
}
