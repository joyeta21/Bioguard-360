import React, { useEffect, useRef, useState } from 'react';
import { Html5Qrcode } from 'html5-qrcode';
import { Camera, CameraOff, QrCode, ScanLine } from 'lucide-react';

interface QRScannerBoxProps {
  label: string;
  onScan: (payload: string) => void;
  quickOptions?: { label: string; payload: string; variant?: 'default' | 'danger' | 'warning' }[];
}

export const QRScannerBox: React.FC<QRScannerBoxProps> = ({ label, onScan, quickOptions = [] }) => {
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [manualInput, setManualInput] = useState('');
  const scannerRef = useRef<Html5Qrcode | null>(null);
  const regionId = useRef(`qr-reader-${Math.random().toString(36).slice(2, 8)}`).current;

  useEffect(() => {
    return () => {
      if (scannerRef.current && scannerRef.current.isScanning) {
        scannerRef.current.stop().catch(() => {});
      }
    };
  }, []);

  const toggleCamera = async () => {
    if (cameraActive) {
      if (scannerRef.current?.isScanning) {
        await scannerRef.current.stop().catch(() => {});
      }
      setCameraActive(false);
      return;
    }

    setCameraError(null);
    try {
      const html5Qr = new Html5Qrcode(regionId);
      scannerRef.current = html5Qr;
      await html5Qr.start(
        { facingMode: 'environment' },
        { fps: 10, qrbox: { width: 220, height: 220 } },
        (decodedText) => {
          onScan(decodedText);
          html5Qr.stop().catch(() => {});
          setCameraActive(false);
        },
        () => {}
      );
      setCameraActive(true);
    } catch (err) {
      setCameraError(
        'Camera unavailable or permission denied. Use the quick-scan buttons or paste a QR payload below.'
      );
      setCameraActive(false);
    }
  };

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualInput.trim()) return;
    onScan(manualInput.trim());
    setManualInput('');
  };

  return (
    <div className="bg-white border border-emerald-200 rounded-xl p-4 shadow-sm space-y-3">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-2 font-semibold text-slate-900 text-sm">
          <ScanLine className="w-4 h-4 text-emerald-700" />
          {label}
        </div>
        <button
          type="button"
          onClick={toggleCamera}
          className={`inline-flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-lg font-medium cursor-pointer ${
            cameraActive
              ? 'bg-red-600 hover:bg-red-700 text-white'
              : 'bg-emerald-700 hover:bg-emerald-800 text-white'
          }`}
        >
          {cameraActive ? <CameraOff className="w-3.5 h-3.5" /> : <Camera className="w-3.5 h-3.5" />}
          {cameraActive ? 'Stop Camera' : 'Scan with Camera'}
        </button>
      </div>

      <div
        id={regionId}
        className={`rounded-lg overflow-hidden bg-slate-900 ${cameraActive ? 'min-h-[220px]' : 'hidden'}`}
      />

      {cameraError && (
        <div className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg p-2.5">
          {cameraError}
        </div>
      )}

      <form onSubmit={handleManualSubmit} className="flex gap-2">
        <input
          type="text"
          value={manualInput}
          onChange={(e) => setManualInput(e.target.value)}
          placeholder="Paste QR payload (e.g. BG360:COVER:BG-COV-1041:...)"
          className="flex-1 text-xs px-3 py-2 rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-emerald-600"
        />
        <button
          type="submit"
          className="inline-flex items-center gap-1 text-xs px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-900 text-white font-medium cursor-pointer"
        >
          <QrCode className="w-3.5 h-3.5" />
          Verify
        </button>
      </form>

      {quickOptions.length > 0 && (
        <div className="pt-1">
          <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1.5">
            Quick Demo Scan (No Camera Needed)
          </div>
          <div className="flex flex-wrap gap-1.5">
            {quickOptions.map((opt) => {
              const cls =
                opt.variant === 'danger'
                  ? 'bg-red-50 hover:bg-red-100 text-red-800 border-red-200'
                  : opt.variant === 'warning'
                  ? 'bg-amber-50 hover:bg-amber-100 text-amber-800 border-amber-200'
                  : 'bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border-emerald-200';
              return (
                <button
                  key={opt.label}
                  type="button"
                  onClick={() => onScan(opt.payload)}
                  className={`text-xs px-2.5 py-1 rounded-md border font-medium cursor-pointer ${cls}`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
