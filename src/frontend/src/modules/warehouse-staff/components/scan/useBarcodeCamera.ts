import { useEffect, useRef, useState } from 'react'
import { createBarcodeReader } from './barcodeDetector'

const SCAN_INTERVAL_MS = 350

/** Reads barcodes from the device camera or from an uploaded picture. */
export function useBarcodeCamera(onScanned: (code: string) => void) {
  const [active, setActive] = useState(false)
  const [status, setStatus] = useState('')
  const videoRef = useRef<HTMLVideoElement | null>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const timerRef = useRef<number | null>(null)

  function releaseCamera() {
    if (timerRef.current !== null) window.clearInterval(timerRef.current)
    timerRef.current = null
    for (const track of streamRef.current?.getTracks() ?? []) track.stop()
    streamRef.current = null
  }

  // The camera light must go off when the user leaves the page.
  useEffect(() => releaseCamera, [])

  function stop() {
    releaseCamera()
    if (videoRef.current) videoRef.current.srcObject = null
    setActive(false)
  }

  function showPreview(stream: MediaStream) {
    streamRef.current = stream
    setActive(true)
    // The video element appears only after the next render.
    window.setTimeout(() => {
      if (!videoRef.current) return
      videoRef.current.srcObject = stream
      void videoRef.current.play().catch(() => {})
    }, 0)
  }

  function scanContinuously() {
    const readBarcode = createBarcodeReader()
    if (!readBarcode) {
      setStatus(
        'Camera preview active. Auto-decode requires Chromium BarcodeDetector; type or paste scanned digits below.',
      )
      return
    }
    setStatus('Live scanner ready — hold the barcode steady inside the frame.')
    timerRef.current = window.setInterval(async () => {
      const video = videoRef.current
      if (!video || video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA) return
      try {
        const code = await readBarcode(video)
        // A slow read can finish after the camera was stopped, or after another read found the code.
        if (!code || timerRef.current === null) return
        stop()
        setStatus(`Scanned code: ${code}`)
        onScanned(code)
      } catch {
        // One frame may fail while the camera focuses. The next frame is tried.
      }
    }, SCAN_INTERVAL_MS)
  }

  async function toggle() {
    setStatus('')
    if (active) {
      stop()
      return
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      setStatus(
        'Camera access is not available in this browser. Upload a barcode image or enter the code below.',
      )
      return
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' } },
        audio: false,
      })
      showPreview(stream)
      scanContinuously()
    } catch {
      stop()
      setStatus(
        'Camera permission denied or no camera device detected. You can upload a barcode image or enter the SKU/barcode below.',
      )
    }
  }

  async function readImage(file: File) {
    const readBarcode = createBarcodeReader()
    if (!readBarcode) {
      setStatus(
        'Barcode image decoding requires a browser with BarcodeDetector support (Chrome or Edge). Enter the code manually below.',
      )
      return
    }
    try {
      const picture = await createImageBitmap(file)
      const code = await readBarcode(picture)
      picture.close?.()
      if (!code) {
        setStatus(
          'No readable barcode or QR code was found in that image. Try a clearer photo or enter the code manually.',
        )
        return
      }
      setStatus(`Read barcode from image: ${code}`)
      onScanned(code)
    } catch {
      setStatus('Unable to read that image file. Try a clear PNG or JPEG photo of the barcode.')
    }
  }

  return { active, status, videoRef, stop, toggle, readImage }
}
