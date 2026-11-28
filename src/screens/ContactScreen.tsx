import { useState } from 'react';
import {
  Clock,
  Copy,
  Crosshair,
  ExternalLink,
  Gift,
  Instagram,
  Loader2,
  MapPin,
  Navigation,
  Phone,
  Share2,
  ShieldAlert,
  Sparkles,
  X,
} from 'lucide-react';
import { ShopGoogleMap } from '../components/ShopGoogleMap';
import {
  BarbershopCatalog,
  buildGoogleMapsDirectionsUrl,
  buildShopMapsUrl,
} from '../data/catalog';
import { t } from '../data/localization';
import type { AppLanguage, ReferralEvent, ReferralProfile } from '../types';

interface ContactScreenProps {
  language: AppLanguage;
  userCoords: [number, number] | null;
  onUpdateUserCoords: (coords: [number, number]) => void;
  onAskDanielMaps: () => void;
  onGoToBooking: () => void;
  referralProfile: ReferralProfile;
  referralEvents: ReferralEvent[];
  onCopyText: (text: string, label?: string) => void;
}

export function ContactScreen({
  language,
  userCoords,
  onUpdateUserCoords,
  onAskDanielMaps,
  onGoToBooking,
  referralProfile,
  referralEvents,
  onCopyText,
}: ContactScreenProps) {
  const shop = BarbershopCatalog.flagshipLocations[0];
  const [locating, setLocating] = useState(false);
  const [gpsStatus, setGpsStatus] = useState<string | null>(null);
  const [zoomedPhoto, setZoomedPhoto] = useState<string | null>(null);

  const requestUserLocation = () => {
    if (!navigator.geolocation) {
      setGpsStatus(
        t(
          language,
          'Geolocalización no disponible en este navegador.',
          'Geolocation is unavailable in this browser.'
        )
      );
      return;
    }
    setLocating(true);
    setGpsStatus(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const coords: [number, number] = [pos.coords.latitude, pos.coords.longitude];
        onUpdateUserCoords(coords);
        setGpsStatus(
          `${t(language, 'Ubicación detectada:', 'Location detected:')} ${coords[0].toFixed(
            4
          )}, ${coords[1].toFixed(4)}`
        );
        setLocating(false);
      },
      () => {
        setGpsStatus(
          t(
            language,
            'Permiso de ubicación denegado. Puedes abrir rutas directas a Av. Coahuila 444.',
            'Location permission denied. You can still launch directions directly to Av. Coahuila 444.'
          )
        );
        setLocating(false);
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  };

  const handleShareReferral = async () => {
    const shareText = t(
      language,
      `Usa mi código ${referralProfile.inviteCode} en Catrin Men's Barbershop y recibe -$${BarbershopCatalog.REFERRAL_DISCOUNT_USD} USD en tu cita.`,
      `Use my code ${referralProfile.inviteCode} at Catrin Men's Barbershop for -$${BarbershopCatalog.REFERRAL_DISCOUNT_USD} USD off.`
    );
    if (navigator.share) {
      try {
        await navigator.share({ title: "Catrin Men's Barbershop", text: shareText });
        return;
      } catch {
        // Fallback to copy
      }
    }
    onCopyText(
      shareText,
      t(language, 'Invitación copiada', 'Referral invite copied')
    );
  };

  return (
    <div className="space-y-8 pb-8">
      {/* Header */}
      <div className="border-b border-white/10 pb-5">
        <span className="text-[11px] font-semibold uppercase tracking-[0.18em] text-catrin-gold-bright">
          {t(language, 'Ubicación y Programa de Lealtad', 'Location & Loyalty')}
        </span>
        <h1 className="mt-1 font-display text-3xl text-catrin-cream">
          {t(language, 'Contacto, Mapa y Referidos', 'Contact, Map & Referrals')}
        </h1>
        <p className="mt-1 text-sm text-catrin-muted">
          {shop.titleEs} · {shop.ratingLabel}
        </p>
      </div>

      {/* Location & GPS Card + Studio Info */}
      <div className="grid gap-6 lg:grid-cols-12">
        <section className="catrin-glass space-y-5 rounded-3xl p-6 lg:col-span-7">
          <div className="flex items-start justify-between gap-4">
            <div>
              <span className="text-[11px] font-semibold uppercase tracking-[0.16em] text-catrin-gold-bright">
                {language === 'ES' ? shop.countryEs : shop.countryEn} · {shop.cityLabel}
              </span>
              <h2 className="mt-1 font-display text-2xl text-catrin-cream">{shop.address}</h2>
            </div>
            <span className="rounded-xl border border-catrin-gold/30 bg-catrin-ink px-3 py-1.5 font-mono text-xs text-catrin-gold-light tabular-nums">
              {shop.latitude.toFixed(4)}, {shop.longitude.toFixed(4)}
            </span>
          </div>

          {/* Interactive Google Map */}
          <ShopGoogleMap shop={shop} language={language} userCoords={userCoords} />

          {/* Live GPS Bar */}
          <div className="flex flex-col justify-between gap-3 rounded-2xl border border-white/10 bg-catrin-ink px-4 py-3 sm:flex-row sm:items-center">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-catrin-gold/40 bg-catrin-panel text-catrin-gold-bright">
                <MapPin className="h-5 w-5" />
              </div>
              <div>
                <div className="text-sm font-semibold text-catrin-cream">
                  Catrin Men’s Barber Shop
                </div>
                <div className="text-xs text-catrin-warm">
                  Av. Coahuila 444 · Col. Benito Juárez
                </div>
                {userCoords && (
                  <div className="mt-0.5 font-mono text-[11px] text-catrin-success tabular-nums">
                    GPS: {userCoords[0].toFixed(4)}, {userCoords[1].toFixed(4)}
                  </div>
                )}
              </div>
            </div>

            <button
              type="button"
              onClick={requestUserLocation}
              disabled={locating}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-catrin-gold/40 bg-catrin-panel px-3.5 py-2 text-xs font-semibold text-catrin-gold-light transition hover:border-catrin-gold"
            >
              {locating ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Crosshair className="h-3.5 w-3.5" />
              )}
              {t(language, 'Mi GPS', 'My GPS')}
            </button>
          </div>

          {gpsStatus && <p className="text-xs text-catrin-warm">{gpsStatus}</p>}

          <div className="flex flex-wrap gap-2.5">
            <a
              href={buildGoogleMapsDirectionsUrl(shop, userCoords)}
              target="_blank"
              rel="noopener noreferrer"
              className="catrin-gold-btn inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-semibold transition"
            >
              <Navigation className="h-3.5 w-3.5" />
              {t(language, 'Obtener direcciones', 'Get Directions')}
            </a>

            <a
              href={buildShopMapsUrl(shop)}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-catrin-panel px-4 py-2.5 text-xs font-semibold text-catrin-cream transition hover:border-catrin-gold/45"
            >
              <ExternalLink className="h-3.5 w-3.5 text-catrin-gold-bright" />
              {t(language, 'Ficha Google Maps', 'Google Maps Listing')}
            </a>

            <button
              type="button"
              onClick={onAskDanielMaps}
              className="inline-flex items-center gap-2 rounded-xl border border-catrin-gold/35 bg-catrin-ink px-4 py-2.5 text-xs font-semibold text-catrin-gold-light transition hover:border-catrin-gold"
            >
              <Sparkles className="h-3.5 w-3.5" />
              Daniel + Maps
            </button>
          </div>
        </section>

        {/* Studio Details */}
        <section className="flex flex-col justify-between rounded-3xl border border-white/10 bg-catrin-panel p-6 lg:col-span-5">
          <div className="space-y-4">
            <h2 className="font-display text-2xl text-catrin-cream">
              {t(language, 'Información de la barbería', 'Barbershop Information')}
            </h2>

            <div className="space-y-3 text-sm">
              <a
                href={`tel:${shop.phone.replace(/\s+/g, '')}`}
                className="flex items-center gap-3 rounded-2xl border border-white/10 bg-catrin-ink p-3.5 transition hover:border-catrin-gold/40"
              >
                <Phone className="h-4 w-4 shrink-0 text-catrin-gold-bright" />
                <div>
                  <div className="text-[11px] uppercase tracking-wider text-catrin-muted">
                    {t(language, 'Teléfono directo', 'Direct Phone')}
                  </div>
                  <div className="font-mono font-semibold text-catrin-cream tabular-nums">
                    {shop.phone}
                  </div>
                </div>
              </a>

              <div className="flex items-start gap-3 rounded-2xl border border-white/10 bg-catrin-ink p-3.5">
                <Clock className="mt-0.5 h-4 w-4 shrink-0 text-catrin-gold-bright" />
                <div>
                  <div className="text-[11px] uppercase tracking-wider text-catrin-muted">
                    {t(language, 'Horario', 'Hours')}
                  </div>
                  <div className="text-xs leading-relaxed text-catrin-warm">
                    {language === 'ES' ? shop.hoursEs : shop.hoursEn}
                  </div>
                </div>
              </div>

              <div className="rounded-2xl border border-white/10 bg-catrin-ink p-3.5 text-xs leading-relaxed text-catrin-muted">
                {language === 'ES' ? shop.amenitiesEs : shop.amenitiesEn}
              </div>
            </div>
          </div>

          <div className="mt-5 flex gap-2.5">
            <button
              type="button"
              onClick={onGoToBooking}
              className="catrin-gold-btn flex-1 rounded-xl py-2.5 text-xs font-semibold"
            >
              {t(language, 'Reservar cita', 'Book appointment')}
            </button>
            <a
              href={BarbershopCatalog.INSTAGRAM_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-catrin-elevated py-2.5 text-xs font-semibold text-catrin-cream transition hover:border-catrin-gold/45"
            >
              <Instagram className="h-3.5 w-3.5 text-catrin-gold-bright" />
              Instagram
            </a>
          </div>
        </section>
      </div>

      {/* Shop Photos Strip */}
      <section className="space-y-3">
        <h2 className="font-display text-xl text-catrin-cream">
          {t(language, 'Fotos del estudio', 'Inside the Barbershop')}
        </h2>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {BarbershopCatalog.shopPhotos.map((photo, index) => (
            <button
              key={photo}
              type="button"
              onClick={() => setZoomedPhoto(photo)}
              className="group overflow-hidden rounded-2xl border border-white/10 bg-catrin-panel"
            >
              <img
                src={photo}
                alt={`Catrin Men's Barbershop ${index + 1}`}
                className="h-36 w-full object-cover transition duration-500 group-hover:scale-105"
              />
            </button>
          ))}
        </div>
      </section>

      {/* Referral & Loyalty + 3-Hour Policy */}
      <div className="grid gap-6 lg:grid-cols-12">
        <section className="rounded-3xl border border-white/10 bg-catrin-panel p-6 lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.16em] text-catrin-gold-bright">
              <Gift className="h-4 w-4" />
              {t(language, 'Programa de Referidos y Puntos', 'Referral & Points Program')}
            </div>
            <span className="rounded-lg border border-catrin-gold/30 bg-catrin-ink px-2.5 py-1 font-mono text-xs text-catrin-gold-light tabular-nums">
              {referralProfile.pointsBalance} pts · {referralProfile.totalInvites}{' '}
              {t(language, 'invitados', 'invites')}
            </span>
          </div>

          <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center">
            <div className="flex flex-1 items-center justify-between rounded-xl border border-catrin-gold/35 bg-catrin-ink px-4 py-3">
              <div>
                <span className="block text-[10px] uppercase tracking-wider text-catrin-muted">
                  {t(language, 'Tu código personal', 'Your invite code')}
                </span>
                <span className="font-mono text-base font-bold text-catrin-gold-light">
                  {referralProfile.inviteCode}
                </span>
              </div>
              <button
                type="button"
                onClick={() =>
                  onCopyText(
                    referralProfile.inviteCode,
                    t(language, 'Código copiado', 'Invite code copied')
                  )
                }
                className="inline-flex items-center gap-1 text-xs font-semibold text-catrin-warm hover:text-catrin-cream"
              >
                <Copy className="h-3.5 w-3.5" />
                {t(language, 'Copiar', 'Copy')}
              </button>
            </div>

            <button
              type="button"
              onClick={handleShareReferral}
              className="catrin-gold-btn inline-flex items-center justify-center gap-2 rounded-xl px-5 py-3.5 text-xs font-semibold"
            >
              <Share2 className="h-3.5 w-3.5" />
              {t(language, 'Invitar amigo', 'Invite a friend')}
            </button>
          </div>

          {referralEvents.length > 0 && (
            <div className="mt-5 space-y-2 border-t border-white/10 pt-4">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-catrin-muted">
                {t(language, 'Movimientos recientes', 'Recent Points Activity')}
              </div>
              <div className="max-h-40 space-y-1.5 overflow-y-auto pr-1 text-xs">
                {referralEvents.map((ev) => (
                  <div
                    key={ev.id}
                    className="flex items-center justify-between rounded-xl border border-white/5 bg-catrin-ink px-3 py-2"
                  >
                    <span className="text-catrin-warm">{ev.summary}</span>
                    <span
                      className={`font-mono font-semibold tabular-nums ${
                        ev.pointsDelta >= 0 ? 'text-catrin-success' : 'text-catrin-gold-light'
                      }`}
                    >
                      {ev.pointsDelta >= 0 ? `+${ev.pointsDelta}` : ev.pointsDelta} pts
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>

        <section className="rounded-3xl border border-white/10 bg-catrin-panel p-6 lg:col-span-5">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.16em] text-catrin-gold-bright">
            <ShieldAlert className="h-4 w-4" />
            {t(language, 'Política de cancelación', 'Cancellation Policy')}
          </div>
          <h3 className="mt-3 font-display text-xl text-catrin-cream">
            {t(language, 'Aviso de 3 horas de anticipación', '3-Hour Advance Notice')}
          </h3>
          <p className="mt-2 text-sm leading-relaxed text-catrin-warm">
            {t(
              language,
              'Te pedimos cancelar o reprogramar al menos 3 horas antes de tu cita desde Mis Citas. Las ausencias sin aviso generan cargo completo del servicio.',
              'Please cancel or reschedule at least 3 hours prior from My Appointments. No-shows without notice are subject to the full service fee.'
            )}
          </p>
        </section>
      </div>

      {/* Photo Zoom Lightbox */}
      {zoomedPhoto && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          onClick={() => setZoomedPhoto(null)}
        >
          <div
            className="catrin-glass relative max-w-3xl overflow-hidden rounded-3xl"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setZoomedPhoto(null)}
              aria-label={t(language, 'Cerrar foto', 'Close photo')}
              className="absolute right-3 top-3 rounded-full border border-white/20 bg-catrin-ink/85 p-2 text-catrin-cream"
            >
              <X className="h-4 w-4" />
            </button>
            <img src={zoomedPhoto} alt="Catrin Barbershop" className="max-h-[80vh] w-full object-cover" />
          </div>
        </div>
      )}
    </div>
  );
}
