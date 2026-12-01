import { useState } from 'react';
import { Check, Copy, Phone, PhoneCall } from 'lucide-react';
import { t } from '../data/localization';
import type { AppLanguage } from '../types';

interface PhoneWidgetProps {
  phone: string;
  language: AppLanguage;
  onCopyText?: (text: string, label?: string) => void;
  compact?: boolean;
  showNumber?: boolean;
}

export function PhoneWidget({
  phone,
  language,
  onCopyText,
  compact = false,
  showNumber = false,
}: PhoneWidgetProps) {
  const [copied, setCopied] = useState(false);

  const cleanDigits = phone.replace(/[^\d+]/g, '');
  if (!cleanDigits || cleanDigits.replace(/\D/g, '').length < 7) {
    return null;
  }

  const handleCopy = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (onCopyText) {
      onCopyText(phone, t(language, 'Teléfono copiado', 'Phone copied'));
    } else if (navigator.clipboard?.writeText) {
      void navigator.clipboard.writeText(phone);
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div
      className={`inline-flex items-center gap-1.5 rounded-xl border border-catrin-gold/35 bg-catrin-ink/90 ${
        compact ? 'px-2 py-1 text-[11px]' : 'px-2.5 py-1.5 text-xs'
      }`}
      onClick={(e) => e.stopPropagation()}
    >
      {showNumber && (
        <span className="inline-flex items-center gap-1.5 font-mono font-semibold text-catrin-cream tabular-nums">
          <Phone className={compact ? 'h-3 w-3 text-catrin-gold-bright' : 'h-3.5 w-3.5 text-catrin-gold-bright'} />
          <span>{phone}</span>
        </span>
      )}

      <a
        href={`tel:${cleanDigits}`}
        title={t(language, `Llamar a ${phone}`, `Call ${phone}`)}
        aria-label={t(language, `Llamar a ${phone}`, `Call ${phone}`)}
        className={`inline-flex items-center gap-1 rounded-lg border border-emerald-500/45 bg-emerald-500/15 font-semibold text-emerald-300 transition hover:border-emerald-400 hover:bg-emerald-500/25 ${
          compact ? 'px-2 py-0.5 text-[10px]' : 'px-2.5 py-1 text-[11px]'
        }`}
      >
        <PhoneCall className={compact ? 'h-2.5 w-2.5' : 'h-3 w-3'} />
        <span>{t(language, 'Llamar', 'Call')}</span>
      </a>

      <button
        type="button"
        onClick={handleCopy}
        title={t(language, 'Copiar teléfono', 'Copy phone number')}
        aria-label={t(language, 'Copiar teléfono', 'Copy phone number')}
        className={`inline-flex items-center justify-center rounded-lg border border-white/10 bg-catrin-elevated text-catrin-warm transition hover:border-catrin-gold/45 hover:text-catrin-gold-light ${
          compact ? 'p-1' : 'p-1.5'
        }`}
      >
        {copied ? (
          <Check className={`${compact ? 'h-2.5 w-2.5' : 'h-3 w-3'} text-emerald-400`} />
        ) : (
          <Copy className={compact ? 'h-2.5 w-2.5' : 'h-3 w-3'} />
        )}
      </button>
    </div>
  );
}
