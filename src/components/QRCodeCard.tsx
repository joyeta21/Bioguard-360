import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Download, Copy, Check } from 'lucide-react';

interface QRCodeCardProps {
  value: string;
  title: string;
  subtitle?: string;
  badgeText?: string;
  badgeColor?: 'emerald' | 'red' | 'amber';
  size?: number;
}

export const QRCodeCard: React.FC<QRCodeCardProps> = ({
  value,
  title,
  subtitle,
  badgeText,
  badgeColor = 'emerald',
  size = 168,
}) => {
  const [dataUrl, setDataUrl] = useState<string>('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let active = true;
    QRCode.toDataURL(value, {
      width: size,
      margin: 2,
      color: {
        dark: '#064e3b',
        light: '#ffffff',
      },
    })
      .then((url) => {
        if (active) setDataUrl(url);
      })
      .catch(() => {
        if (active) setDataUrl('');
      });
    return () => {
      active = false;
    };
  }, [value, size]);

  const handleCopy = () => {
    navigator.clipboard?.writeText(value);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  const handleDownload = () => {
    if (!dataUrl) return;
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = `${title.replace(/\s+/g, '_').toLowerCase()}.png`;
    a.click();
  };

  const badgeClasses =
    badgeColor === 'red'
      ? 'bg-red-100 text-red-800 border-red-300'
      : badgeColor === 'amber'
      ? 'bg-amber-100 text-amber-800 border-amber-300'
      : 'bg-emerald-100 text-emerald-800 border-emerald-300';

  return (
    <div className="bg-white border border-emerald-200 rounded-xl p-4 shadow-sm flex flex-col items-center text-center gap-2">
      {badgeText && (
        <span className={`text-[11px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full border ${badgeClasses}`}>
          {badgeText}
        </span>
      )}
      <div className="font-semibold text-slate-900 text-sm">{title}</div>
      {subtitle && <div className="text-xs text-slate-500">{subtitle}</div>}

      <div className="p-2 bg-white border border-slate-200 rounded-lg">
        {dataUrl ? (
          <img src={dataUrl} alt={`QR code for ${title}`} width={size} height={size} className="block" />
        ) : (
          <div style={{ width: size, height: size }} className="flex items-center justify-center text-xs text-slate-400">
            Generating QR...
          </div>
        )}
      </div>

      <code className="text-[11px] bg-slate-100 text-slate-700 px-2 py-1 rounded max-w-full overflow-x-auto break-all">
        {value}
      </code>

      <div className="flex gap-2 mt-1">
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex items-center gap-1 text-xs px-2.5 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-700 font-medium cursor-pointer"
        >
          {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
          {copied ? 'Copied' : 'Copy Payload'}
        </button>
        <button
          type="button"
          onClick={handleDownload}
          className="inline-flex items-center gap-1 text-xs px-2.5 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white font-medium cursor-pointer"
        >
          <Download className="w-3.5 h-3.5" />
          Save PNG
        </button>
      </div>
    </div>
  );
};
