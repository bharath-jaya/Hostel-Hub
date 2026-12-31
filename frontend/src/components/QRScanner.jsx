
import { useEffect, useRef, useState } from 'react'
import { Html5Qrcode } from 'html5-qrcode'

function QRScanner({ onScan, onClose }) {
  const scannerRef = useRef(null)
  const callbacksRef = useRef({ onScan, onClose })
  const processingRef = useRef(false)
  const cleanupRef = useRef(null)

  const [cameraError, setCameraError] = useState('')

  const [scanError, setScanError] = useState('')

  // Keep the latest callbacks without restarting the camera
  callbacksRef.current = { onScan, onClose }

  const stopScanner = async () => {
    if (cleanupRef.current) {
      return cleanupRef.current
    }

    const scanner = scannerRef.current

    if (!scanner) return

    cleanupRef.current = (async () => {
      try {
        if (scanner.isScanning) {
          await scanner.stop()
        }
      } catch (error) {
        console.error('Scanner stop error:', error)
      }

      try {
        await scanner.clear()
      } catch (error) {
        console.error('Scanner clear error:', error)
      }

      if (scannerRef.current === scanner) {
        scannerRef.current = null
      }
    })()

    await cleanupRef.current
  }

  useEffect(() => {
    let cancelled = false

    const startScanner = async () => {
      const scanner = new Html5Qrcode('qr-reader')
      scannerRef.current = scanner

      try {
        await scanner.start(
          { facingMode: 'environment' },
          {
  fps: 10,
  qrbox: (viewWidth, viewHeight) => {
    const size = Math.floor(
      Math.min(viewWidth, viewHeight, 250)
    )

    return {
      width: size,
      height: size
    }
  },
  aspectRatio: 1
},
          async (decodedText) => {
            if (cancelled || processingRef.current) return

            let data

            try {
              data = JSON.parse(decodedText)
            } catch (error) {
              setScanError('This is not a HostelHub QR code.')
              return
            }

            if (
              !['OUTPASS', 'LEAVE'].includes(data.type) ||
              !data.token
            ) {
              setScanError('This QR code is not a valid outpass or leave pass.')
              return
            }

            processingRef.current = true

            await stopScanner()

            if (!cancelled) {
              callbacksRef.current.onScan(data)
            }
          },
          () => {}
        )

        if (cancelled) {
          await stopScanner()
        }
      } catch (error) {
        console.error('Camera start error:', error)

        if (!cancelled) {
          setCameraError(
            'Unable to open camera. Please allow camera permission and try again.'
          )
        }
      }
    }

    startScanner()

    return () => {
      cancelled = true
      stopScanner()
    }
  }, [])

  const handleStop = async () => {
    await stopScanner()
    callbacksRef.current.onClose()
  }

  return (
    <div className="qr-scanner-container">
      <h2>Scan Student QR Code</h2>

      <p>
        Ask the student to show their approved Leave or Outpass QR.
      </p>

      {scanError && <p className="hh-scan-error" role="alert">{scanError}</p>}

      {cameraError ? (
        <p className="qr-camera-error">{cameraError}</p>
      ) : (
        <div id="qr-reader"></div>
      )}

      <button
        type="button"
        className="qr-stop-button"
        onClick={handleStop}
      >
        Stop Scanner
      </button>
    </div>
  )
}

export default QRScanner
