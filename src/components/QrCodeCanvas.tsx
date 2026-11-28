import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { QrCode } from 'lucide-react';

interface QrCodeCanvasProps {
  value: string;
  size?: number;
  label?: string;
}

export function QrCodeCanvas({ value, size = 152, label }: QrCodeCanvasProps) {
  const [dataUrl, setDataUrl] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    QRCode.toDataURL(value, {
      width: size * 2,
      margin: 2,
      color: {
        dark: '#09090B',
        light: '#FAF7F0',
      },
      errorCorrectionLevel: 'M',
    })
      .then((url) => {
        if (active) setDataUrl(url);
      })
      .catch(() => {
        if (active) setDataUrl(null);
      });

    return () => {
      active = false;
    };
  }, [value, size]);

  if (!dataUrl) {
    return (
      <div
        style={{ width: size, height: size }}
        className="d-flex align-items-center justify-content-center rounded-3 border bg-light text-dark"
      >
        <QrCode size={32} />
      </div>
    );
  }

  return (
    <img
      src={dataUrl}
      alt={label || 'QR Code'}
      width={size}
      height={size}
      className="rounded-3 bg-light p-1 shadow"
      style={{ border: '1px solid rgba(201, 166, 84, 0.45)' }}
    />
  );
}

interface QrPassCardProps {
  payload: string;
  title: string;
  subtitle: string;
  folio?: string;
}

export function QrPassCard({ payload, title, subtitle, folio }: QrPassCardProps) {
  return (
    <div
      className="card border rounded-4"
      data-bs-theme="dark"
      style={{
        backgroundColor: 'rgba(9, 9, 11, 0.88)',
        borderColor: 'rgba(201, 166, 84, 0.3)',
      }}
    >
      <div className="card-body d-flex flex-column flex-sm-row align-items-center gap-3 text-center text-sm-start p-3">
        <div className="flex-shrink-0">
          <QrCodeCanvas value={payload} size={124} label={title} />
        </div>
        <div className="flex-grow-1" style={{ minWidth: 0 }}>
          <div className="catrin-eyebrow mb-1">{title}</div>
          <p className="small mb-2" style={{ color: '#d6d1c7' }}>
            {subtitle}
          </p>
          {folio && (
            <span
              className="badge font-mono px-2 py-2 tabular-nums"
              style={{
                backgroundColor: '#141419',
                border: '1px solid rgba(201, 166, 84, 0.3)',
                color: '#f3e3b8',
              }}
            >
              FOLIO · {folio}
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
