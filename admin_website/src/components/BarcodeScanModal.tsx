import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Camera, Keyboard, ScanLine, X } from 'lucide-react';

interface BarcodeScanModalProps {
  isOpen: boolean;
  fieldLabel: string;
  onClose: () => void;
  onDetected: (value: string) => void;
}

interface DetectedBarcode {
  rawValue?: string;
}

interface BarcodeDetectorInstance {
  detect: (source: HTMLVideoElement) => Promise<DetectedBarcode[]>;
}

export function BarcodeScanModal({
  isOpen,
  fieldLabel,
  onClose,
  onDetected,
}: BarcodeScanModalProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const manualInputRef = useRef<HTMLInputElement>(null);
  const [manualValue, setManualValue] = useState('');
  const [cameraStatus, setCameraStatus] = useState<string>('Starting camera...');
  const [isCameraActive, setIsCameraActive] = useState(false);

  useEffect(() => {
    if (!isOpen) {
      return;
    }

    setManualValue('');
    let mediaStream: MediaStream | null = null;
    let animationTimer: number | null = null;
    let isCancelled = false;

    const startCameraScanner = async () => {
      const DetectorConstructor = (
        window as unknown as {
          BarcodeDetector?: new (options?: { formats?: string[] }) => BarcodeDetectorInstance;
        }
      ).BarcodeDetector;

      if (!navigator.mediaDevices?.getUserMedia || !DetectorConstructor) {
        setCameraStatus(
          'Live camera barcode detection is unavailable in this browser. Use a USB barcode gun or type manually below.'
        );
        manualInputRef.current?.focus();
        return;
      }

      try {
        mediaStream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'environment' },
        });

        if (isCancelled) {
          mediaStream.getTracks().forEach((track) => track.stop());
          return;
        }

        if (videoRef.current) {
          videoRef.current.srcObject = mediaStream;
          await videoRef.current.play();
        }

        setIsCameraActive(true);
        setCameraStatus('Point camera at the barcode or scan with a USB gun.');

        const detector = new DetectorConstructor({
          formats: ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128', 'code_39', 'qr_code'],
        });

        const scanFrame = async () => {
          if (isCancelled || !videoRef.current) {
            return;
          }

          try {
            const barcodes = await detector.detect(videoRef.current);
            const matchedValue = barcodes.find((item) => item.rawValue)?.rawValue;
            if (matchedValue) {
              onDetected(matchedValue);
              onClose();
              return;
            }
          } catch {
            // Skip transient frame read errors.
          }

          animationTimer = window.setTimeout(() => void scanFrame(), 250);
        };

        void scanFrame();
      } catch {
        setCameraStatus('Camera permission denied. Scan with a USB barcode gun or enter manually below.');
        manualInputRef.current?.focus();
      }
    };

    void startCameraScanner();

    return () => {
      isCancelled = true;
      setIsCameraActive(false);
      if (animationTimer !== null) {
        window.clearTimeout(animationTimer);
      }
      if (mediaStream) {
        mediaStream.getTracks().forEach((track) => track.stop());
      }
    };
  }, [isOpen, onClose, onDetected]);

  if (!isOpen) {
    return null;
  }

  const handleManualSubmit = (event: FormEvent) => {
    event.preventDefault();
    const trimmed = manualValue.trim();
    if (!trimmed) {
      return;
    }

    onDetected(trimmed);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-900/60 p-4">
      <div className="w-full max-w-md overflow-hidden rounded-2xl bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
          <div className="flex items-center gap-2">
            <ScanLine className="h-5 w-5 text-indigo-600" />
            <h3 className="text-base font-semibold text-slate-900">Scan {fieldLabel}</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-500 hover:bg-slate-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-4 p-5">
          <div className="relative overflow-hidden rounded-xl bg-slate-900">
            <video ref={videoRef} playsInline muted className={`h-48 w-full object-cover ${isCameraActive ? 'block' : 'hidden'}`} />
            {!isCameraActive ? (
              <div className="flex h-36 flex-col items-center justify-center gap-2 px-4 text-center text-xs text-slate-300">
                <Camera className="h-6 w-6 text-slate-400" />
                <span>{cameraStatus}</span>
              </div>
            ) : (
              <div className="pointer-events-none absolute inset-x-6 top-1/2 h-0.5 -translate-y-1/2 bg-rose-500 shadow-[0_0_12px_rgba(244,63,94,0.9)]" />
            )}
          </div>

          <form onSubmit={handleManualSubmit} className="space-y-2">
            <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 uppercase">
              <Keyboard className="h-3.5 w-3.5" />
              <span>USB Scanner / Manual Entry</span>
            </label>
            <div className="flex gap-2">
              <input
                ref={manualInputRef}
                type="text"
                value={manualValue}
                onChange={(event) => setManualValue(event.target.value)}
                placeholder={`Scan or type ${fieldLabel}...`}
                className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
              />
              <button
                type="submit"
                className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
              >
                Use
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
