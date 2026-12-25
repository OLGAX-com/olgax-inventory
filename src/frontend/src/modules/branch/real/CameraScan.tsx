import { useEffect, useRef, useState } from 'react'

type Detector = { detect: (video: HTMLVideoElement) => Promise<{ rawValue: string }[]> }
export function CameraScan({ onScan }: { onScan: (barcode: string) => void }) {
  const [enabled, setEnabled] = useState(false),
    [message, setMessage] = useState('')
  const video = useRef<HTMLVideoElement>(null),
    handler = useRef(onScan)
  useEffect(() => {
    handler.current = onScan
  }, [onScan])
  useEffect(() => {
    if (!enabled) return
    let stopped = false,
      stream: MediaStream | undefined,
      timer: number | undefined
    const stop = () => {
      stream?.getTracks().forEach((track) => track.stop())
    }
    async function start() {
      try {
        const ctor = (window as Window & { BarcodeDetector?: new () => Detector }).BarcodeDetector
        if (!ctor || !navigator.mediaDevices?.getUserMedia)
          throw new Error(
            'Camera decoding is unavailable in this browser. Enter a barcode or use a USB scanner.',
          )
        const detector = new ctor()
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
            timer = window.setTimeout(() => void detect(), 200)
          } catch {
            if (!stopped) {
              setMessage('Camera decoding failed. Enter the barcode below.')
              setEnabled(false)
            }
          }
        }
        await detect()
      } catch (e) {
        stop()
        if (!stopped) {
          setMessage(e instanceof Error ? e.message : 'Camera unavailable.')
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
