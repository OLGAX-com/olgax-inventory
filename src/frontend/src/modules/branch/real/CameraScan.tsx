import { useEffect, useRef, useState } from 'react'

const scanInterval = 200

type Detector = { detect: (video: HTMLVideoElement) => Promise<{ rawValue: string }[]> }

/** Reads barcodes with the camera when the browser supports it. It stops after the first code. */
export function CameraScan({ onScan }: { onScan: (barcode: string) => void }) {
  const [enabled, setEnabled] = useState(false)
  const [message, setMessage] = useState('')
  const video = useRef<HTMLVideoElement>(null)
  const handler = useRef(onScan)
  useEffect(() => {
    handler.current = onScan
  }, [onScan])
  useEffect(() => {
    if (!enabled) return
    let stopped = false
    let stream: MediaStream | undefined
    let timer: number | undefined
    const stop = () => {
      stream?.getTracks().forEach((track) => track.stop())
    }
    async function start() {
      try {
        const BarcodeDetector = (window as Window & { BarcodeDetector?: new () => Detector })
          .BarcodeDetector
        if (!BarcodeDetector || !navigator.mediaDevices?.getUserMedia)
          throw new Error(
            'Camera decoding is unavailable in this browser. Enter a barcode or use a USB scanner.',
          )
        const detector = new BarcodeDetector()
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' } },
          audio: false,
        })
        if (stopped || !video.current) {
          stop()
          return
        }
        video.current.srcObject = stream
        await video.current.play()
        const detect = async () => {
          if (stopped || !video.current) return
          try {
            const result = await detector.detect(video.current)
            if (stopped) return
            if (result[0]) {
              handler.current(result[0].rawValue)
              setEnabled(false)
              return
            }
            timer = window.setTimeout(() => void detect(), scanInterval)
          } catch {
            if (!stopped) {
              setMessage('Camera decoding failed. Enter the barcode below.')
              setEnabled(false)
            }
          }
        }
        await detect()
      } catch (error) {
        stop()
        if (!stopped) {
          setMessage(error instanceof Error ? error.message : 'Camera unavailable.')
          setEnabled(false)
        }
      }
    }
    void start()
    return () => {
      stopped = true
      clearTimeout(timer)
      stop()
    }
  }, [enabled])
  return (
    <div>
      <button
        type="button"
        onClick={() => {
          setMessage('')
          setEnabled(!enabled)
        }}
      >
        {enabled ? 'Stop camera' : 'Scan with camera'}
      </button>
      {enabled && (
        <video
          ref={video}
          muted
          playsInline
          aria-label="Barcode camera"
          style={{ maxWidth: '100%' }}
        />
      )}
      {message && <p role="status">{message}</p>}
    </div>
  )
}
