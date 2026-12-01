import { useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  ExternalLink,
  MapPin,
  Mic,
  Phone,
  QrCode,
  Scissors,
  ShieldCheck,
  User,
} from 'lucide-react';
import { BarbershopCatalog, buildShopMapsUrl } from '../data/catalog';
import { t } from '../data/localization';
import type { AppLanguage } from '../types';

interface AuthScreenProps {
  language: AppLanguage;
  onToggleLanguage: (lang: AppLanguage) => void;
  initialPhone: string;
  initialName: string;
  onSignIn: (phone: string, name: string) => void;
  onQuickVoiceEnter: (asOwner: boolean) => void;
}

export function AuthScreen({
  language,
  onToggleLanguage,
  initialPhone,
  initialName,
  onSignIn,
  onQuickVoiceEnter,
}: AuthScreenProps) {
  const [phone, setPhone] = useState(initialPhone);
  const [name, setName] = useState(initialName);
  const [showNameInput, setShowNameInput] = useState(Boolean(initialName.trim()));
  const [error, setError] = useState<string | null>(null);

  const shop = BarbershopCatalog.flagshipLocations[0];
  const digits = phone.replace(/\D/g, '');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (digits.length < 7) {
      setError(
        t(
          language,
          'Ingresa un número de teléfono válido (mínimo 7 dígitos).',
          'Enter a valid phone number (at least 7 digits).'
        )
      );
      return;
    }
    setError(null);
    onSignIn(phone.trim(), name.trim());
  };

  return (
    <div className="relative flex min-h-screen flex-col justify-between overflow-hidden bg-catrin-ink text-catrin-cream">
      {/* Backdrop */}
      <div className="pointer-events-none absolute inset-0">
        <img
          src="/images/catrin_shop_3.jpg"
          alt="Catrin Men's Barbershop"
          className="h-full w-full object-cover opacity-25"
        />
        <div className="absolute inset-0 bg-gradient-to-b from-catrin-ink/85 via-catrin-ink/80 to-catrin-ink" />
      </div>

      {/* Top Bar */}
      <header className="relative z-10 mx-auto flex w-full max-w-6xl items-center justify-between px-5 py-5">
        <div className="flex items-center gap-3">
          <img
            src="/images/img_catrin_logo.png"
            alt="Catrin Barber"
            className="h-10 w-10 rounded-xl border border-catrin-gold/40 bg-catrin-panel object-cover"
          />
          <div>
            <span className="font-display text-lg tracking-wide text-catrin-cream">
              Catrin Men’s Barbershop
            </span>
            <p className="text-[11px] uppercase tracking-[0.16em] text-catrin-gold-bright">
              Puerto Peñasco · Sonora
            </p>
          </div>
        </div>

        <div className="inline-flex rounded-xl border border-white/15 bg-catrin-panel/90 p-1 text-xs">
          {(['ES', 'EN'] as const).map((code) => (
            <button
              key={code}
              type="button"
              onClick={() => onToggleLanguage(code)}
              className={`rounded-lg px-2.5 py-1 font-semibold transition ${
                language === code
                  ? 'bg-catrin-gold/25 text-catrin-gold-light'
                  : 'text-catrin-muted hover:text-catrin-cream'
              }`}
            >
              {code}
            </button>
          ))}
        </div>
      </header>

      {/* Main Content */}
      <main className="relative z-10 mx-auto grid w-full max-w-6xl items-center gap-10 px-5 py-8 lg:grid-cols-12">
        <div className="space-y-6 lg:col-span-6">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-catrin-gold-bright">
            {t(language, 'Tradición y precisión masculina', 'Classic Craft & Modern Precision')}
          </p>
          <h1 className="font-display text-4xl leading-tight text-catrin-cream sm:text-5xl">
            {t(
              language,
              'Tu silla lista en segundos, sin filas ni llamadas.',
              'Your chair reserved in seconds, no calls needed.'
            )}
          </h1>
          <p className="max-w-xl text-base leading-relaxed text-catrin-warm">
            {t(
              language,
              'Reserva cortes clásicos, fades y perfilado de barba con tu teléfono. Conserva tu pase QR, acumula puntos de lealtad y escribe por el chat en vivo.',
              'Book classic cuts, precision fades, and beard detailing with your phone number. Keep your QR check-in pass, earn loyalty points, and connect via Live Chat.'
            )}
          </p>

          <div className="grid gap-3 sm:grid-cols-3">
            <div className="rounded-2xl border border-white/10 bg-catrin-panel/80 p-3.5">
              <QrCode className="mb-2 h-5 w-5 text-catrin-gold-bright" />
              <div className="text-sm font-semibold text-catrin-cream">
                {t(language, 'Pase QR rápido', 'Instant QR Pass')}
              </div>
              <p className="mt-0.5 text-xs text-catrin-muted">
                {t(language, 'Check-in directo en silla.', 'Fast check-in at arrival.')}
              </p>
            </div>
            <div className="rounded-2xl border border-white/10 bg-catrin-panel/80 p-3.5">
              <Scissors className="mb-2 h-5 w-5 text-catrin-gold-bright" />
              <div className="text-sm font-semibold text-catrin-cream">
                {t(language, '6 maestros', '6 Master Barbers')}
              </div>
              <p className="mt-0.5 text-xs text-catrin-muted">
                {t(language, 'Agenda en tiempo real.', 'Real-time chair availability.')}
              </p>
            </div>
            <a
              href={buildShopMapsUrl(shop)}
              target="_blank"
              rel="noopener noreferrer"
              className="group rounded-2xl border border-white/10 bg-catrin-panel/80 p-3.5 transition hover:border-catrin-gold/45"
            >
              <div className="mb-2 flex items-center justify-between">
                <MapPin className="h-5 w-5 text-catrin-gold-bright" />
                <ExternalLink className="h-3.5 w-3.5 text-catrin-muted group-hover:text-catrin-gold-bright" />
              </div>
              <div className="text-sm font-semibold text-catrin-cream">Av. Coahuila 444</div>
              <p className="mt-0.5 text-xs text-catrin-muted">
                Puerto Peñasco · {shop.ratingLabel}
              </p>
            </a>
          </div>
        </div>

        {/* Sign-in Card */}
        <div className="lg:col-span-6 lg:pl-8">
          <form
            onSubmit={handleSubmit}
            className="catrin-glass mx-auto w-full max-w-md rounded-3xl p-6 sm:p-8"
          >
            <div className="mb-6">
              <span className="text-[11px] font-semibold uppercase tracking-[0.18em] text-catrin-gold-bright">
                {t(language, 'Acceso de cliente', 'Client Access')}
              </span>
              <h2 className="mt-1 font-display text-2xl text-catrin-cream">
                {t(language, 'Inicia sesión con tu teléfono', 'Sign in with your phone')}
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-catrin-muted">
                {t(
                  language,
                  'Tu número vincula tus citas, pase QR y código personal de referidos.',
                  'Your phone links your bookings, check-in QR pass, and referral code.'
                )}
              </p>
            </div>

            <div className="space-y-4">
              <div>
                <label
                  htmlFor="auth-phone"
                  className="mb-1.5 block text-xs font-medium text-catrin-warm"
                >
                  {t(language, 'Número de teléfono', 'Phone number')}
                </label>
                <div className="relative">
                  <Phone className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-catrin-gold-bright" />
                  <input
                    id="auth-phone"
                    type="tel"
                    autoComplete="tel"
                    value={phone}
                    onChange={(e) => {
                      setPhone(e.target.value);
                      if (error) setError(null);
                    }}
                    placeholder="+52 638 000 0000"
                    className="w-full rounded-xl border border-white/15 bg-catrin-input py-3 pl-10 pr-4 text-sm text-catrin-cream placeholder:text-catrin-muted focus:border-catrin-gold/60 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <button
                  type="button"
                  onClick={() => setShowNameInput((v) => !v)}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-catrin-gold-bright hover:text-catrin-gold-light"
                >
                  {showNameInput ? (
                    <ChevronUp className="h-3.5 w-3.5" />
                  ) : (
                    <ChevronDown className="h-3.5 w-3.5" />
                  )}
                  {showNameInput
                    ? t(language, 'Ocultar nombre opcional', 'Hide optional name')
                    : t(language, '+ Agregar tu nombre (opcional)', '+ Add your name (optional)')}
                </button>

                {showNameInput && (
                  <div className="relative mt-2.5">
                    <User className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-catrin-muted" />
                    <input
                      type="text"
                      autoComplete="name"
                      maxLength={70}
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder={t(language, 'Ej. Carlos Méndez', 'e.g. Carlos Mendez')}
                      className="w-full rounded-xl border border-white/15 bg-catrin-input py-3 pl-10 pr-4 text-sm text-catrin-cream placeholder:text-catrin-muted focus:border-catrin-gold/60 focus:outline-none"
                    />
                  </div>
                )}
              </div>

              {error && (
                <div className="rounded-xl border border-catrin-error/45 bg-catrin-error/10 px-3.5 py-2.5 text-xs text-catrin-error">
                  {error}
                </div>
              )}

              <button
                type="submit"
                className="catrin-gold-btn w-full rounded-xl py-3.5 text-sm font-semibold shadow-lg transition"
              >
                {t(language, 'Entrar con teléfono', 'Sign in with phone')}
              </button>

              <div className="pt-2">
                <div className="mb-2 text-center text-[11px] uppercase tracking-wider text-catrin-muted">
                  {t(language, 'O entra directo al mensajero de voz', 'Or jump straight into Live Voice Chat')}
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => onQuickVoiceEnter(false)}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-catrin-gold/40 bg-catrin-ink/80 px-3 py-2.5 text-xs font-semibold text-catrin-gold-light transition hover:border-catrin-gold"
                  >
                    <Mic className="h-3.5 w-3.5" />
                    <span>{t(language, 'Voz Cliente', 'Client Voice')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onQuickVoiceEnter(true)}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-emerald-500/40 bg-emerald-950/50 px-3 py-2.5 text-xs font-semibold text-emerald-300 transition hover:border-emerald-400"
                  >
                    <ShieldCheck className="h-3.5 w-3.5" />
                    <span>{t(language, 'Control Barbería', 'Shop Control')}</span>
                  </button>
                </div>
              </div>
            </div>

            <div className="mt-5 border-t border-white/10 pt-4 text-center text-[11px] text-catrin-muted">
              {language === 'ES' ? shop.hoursEs : shop.hoursEn}
            </div>
          </form>
        </div>
      </main>

      <footer className="relative z-10 mx-auto w-full max-w-6xl px-5 pb-6 text-xs text-catrin-muted">
        <span>Catrin Men’s Barbershop · {shop.address}</span>
      </footer>
    </div>
  );
}
