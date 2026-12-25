type DetectedBarcode = { rawValue?: string }
type BarcodeDetectorInstance = { detect: (source: ImageBitmapSource) => Promise<DetectedBarcode[]> }
type BarcodeDetectorConstructor = new (options?: { formats?: string[] }) => BarcodeDetectorInstance

const supportedFormats = [
  'ean_13',
  'ean_8',
  'upc_a',
  'upc_e',
  'code_128',
  'code_39',
  'qr_code',
  'itf',
]

export type BarcodeReader = (source: ImageBitmapSource) => Promise<string | undefined>

/** Returns undefined in browsers without the BarcodeDetector API (it exists in Chrome and Edge). */
export function createBarcodeReader(): BarcodeReader | undefined {
  const Detector = (window as unknown as { BarcodeDetector?: BarcodeDetectorConstructor })
    .BarcodeDetector
  if (!Detector) return undefined

  const detector = new Detector({ formats: supportedFormats })
  return async (source) => {
    const found = await detector.detect(source)
    return found.find((barcode) => barcode.rawValue?.trim())?.rawValue?.trim()
  }
}
