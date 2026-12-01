import {
  ArrowRight,
  CalendarClock,
  Check,
  Copy,
  ExternalLink,
  Gift,
  Instagram,
  MapPin,
  Mic,
  Play,
  Scissors,
  Share2,
  Sparkles,
  Star,
} from 'lucide-react';
import { PhoneWidget } from '../components/PhoneWidget';
import { QrCodeCanvas } from '../components/QrCodeCanvas';
import { ShopAnalyticsChart } from '../components/ShopAnalyticsChart';
import { BarbershopCatalog, buildShopMapsUrl, DateUtils } from '../data/catalog';
import { AppStrings, t } from '../data/localization';
import type { AppLanguage, AppRoute, Booking, ReferralProfile } from '../types';

interface HomeScreenProps {
  language: AppLanguage;
  onToggleLanguage: (lang: AppLanguage) => void;
  onNavigate: (route: AppRoute) => void;
  onSelectService: (serviceName: string) => void;
  onOpenLiveVoice: () => void;
  onOpenAssistant: (prompt?: string) => void;
  onOpenVideoPlayer: () => void;
  liveOnlineCount?: number;
  liveUnreadCount?: number;
  referralProfile: ReferralProfile;
  nextPendingBooking: Booking | null;
  bookings?: Booking[];
  onCopyText: (text: string, label?: string) => void;
}

export function HomeScreen({
  language,
  onToggleLanguage,
  onNavigate,
  onSelectService,
  onOpenLiveVoice,
  onOpenAssistant,
  onOpenVideoPlayer,
  liveOnlineCount = 1,
  liveUnreadCount = 0,
  referralProfile,
  nextPendingBooking,
  bookings = [],
  onCopyText,
}: HomeScreenProps) {
  const shop = BarbershopCatalog.flagshipLocations[0];
  const featuredReviews = BarbershopCatalog.reviews.slice(0, 3);

  const handleShareReferral = async () => {
    const shareText = t(
      language,
      `Usa mi código ${referralProfile.inviteCode} en Catrin Men's Barbershop y obtén -$${BarbershopCatalog.REFERRAL_DISCOUNT_MXN} MXN en tu cita.`,
      `Use my code ${referralProfile.inviteCode} at Catrin Men's Barbershop for -$${BarbershopCatalog.REFERRAL_DISCOUNT_MXN} MXN off your booking.`
    );
    if (navigator.share) {
      try {
        await navigator.share({
          title: "Catrin Men's Barbershop",
          text: shareText,
        });
        return;
      } catch {
        // Fallback to copy below
      }
    }
    onCopyText(
      shareText,
      t(language, 'Mensaje de invitación copiado', 'Invite message copied')
    );
  };

  return (
    <div className="space-y-10 pb-8">
      {/* Hero Banner */}
      <section className="relative overflow-hidden rounded-3xl border border-catrin-gold/25 bg-catrin-panel">
        <img
          src="/images/catrin_shop_2.jpg"
          alt="Interior Catrin Men's Barbershop"
          className="absolute inset-0 h-full w-full object-cover opacity-35"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-catrin-ink via-catrin-ink/85 to-catrin-ink/40" />

        <div className="relative z-10 grid gap-8 p-6 sm:p-10 lg:grid-cols-12 lg:items-end">
          <div className="space-y-5 lg:col-span-8">
            <div className="flex flex-wrap items-center gap-3 text-xs uppercase tracking-[0.18em] text-catrin-gold-bright">
              <span>Puerto Peñasco · Sonora</span>
              <span className="text-catrin-muted">·</span>
              <span className="tabular-nums">{shop.ratingLabel}</span>
            </div>

            <h1 className="font-display text-3xl leading-[1.1] text-catrin-cream sm:text-5xl">
              {t(
                language,
                'Cortes limpios, barba a navaja y oficio real.',
                'Sharp cuts, straight-razor craft, zero guesswork.'
              )}
            </h1>

            <p className="max-w-2xl text-sm leading-relaxed text-catrin-warm sm:text-base">
              {t(
                language,
                'Elige servicio, barbero y horario en línea en menos de un minuto. Recibe pase QR inmediato para tu llegada.',
                'Choose your service, barber, and open chair in under a minute. Get an instant check-in QR pass for your visit.'
              )}
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                onClick={() => onNavigate('booking')}
                className="catrin-gold-btn inline-flex items-center gap-2 rounded-xl px-5 py-3 text-sm font-semibold shadow-lg transition"
              >
                {t(language, 'Reservar cita', 'Book appointment')}
                <ArrowRight className="h-4 w-4" />
              </button>

              <button
                type="button"
                onClick={onOpenLiveVoice}
                className="inline-flex items-center gap-2 rounded-xl border border-emerald-400/50 bg-emerald-950/75 px-4 py-3 text-sm font-semibold text-emerald-200 shadow-lg transition hover:border-emerald-300"
              >
                <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
                <Mic className="h-4 w-4 text-emerald-300" />
                <span>
                  {t(language, 'Mensajero de Voz', 'Live Voice Chat')} ({liveOnlineCount})
                </span>
                {liveUnreadCount > 0 && (
                  <span className="rounded-full bg-red-600 px-1.5 py-0.5 text-[10px] font-bold text-white">
                    {liveUnreadCount}
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={onOpenVideoPlayer}
                className="inline-flex items-center gap-2 rounded-xl border border-catrin-gold/45 bg-catrin-ink/85 px-4 py-3 text-sm font-semibold text-catrin-gold-light transition hover:border-catrin-gold hover:bg-catrin-gold/15"
              >
                <span className="flex h-5 w-5 items-center justify-center rounded-full bg-catrin-gold/25 text-catrin-gold-light">
                  <Play className="ml-0.5 h-3 w-3 fill-current" />
                </span>
                <span>{t(language, 'Reproducir video', 'Play Video')}</span>
              </button>

              <button
                type="button"
                onClick={() => onNavigate('studio')}
                className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-catrin-ink/80 px-4 py-3 text-sm font-medium text-catrin-cream transition hover:border-catrin-gold/45"
              >
                <Scissors className="h-4 w-4 text-catrin-gold-bright" />
                {t(language, 'Estudio y equipo', 'Studio & Team')}
              </button>

              <a
                href={BarbershopCatalog.INSTAGRAM_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-catrin-ink/80 px-4 py-3 text-sm font-medium text-catrin-warm transition hover:border-catrin-gold/45 hover:text-catrin-cream"
              >
                <Instagram className="h-4 w-4 text-catrin-gold-bright" />
                {BarbershopCatalog.INSTAGRAM_HANDLE}
              </a>
            </div>
          </div>

          <div className="space-y-3 rounded-2xl border border-white/10 bg-catrin-ink/85 p-4 text-xs lg:col-span-4">
            <div className="flex items-start gap-2.5 text-catrin-warm">
              <CalendarClock className="mt-0.5 h-4 w-4 shrink-0 text-catrin-gold-bright" />
              <div>
                <div className="font-semibold text-catrin-cream">
                  {t(language, 'Horario de atención', 'Opening Hours')}
                </div>
                <p className="mt-0.5 text-catrin-muted">
                  {language === 'ES' ? shop.hoursEs : shop.hoursEn}
                </p>
              </div>
            </div>
            <a
              href={buildShopMapsUrl(shop)}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-start gap-2.5 border-t border-white/10 pt-3 text-catrin-warm transition hover:text-catrin-gold-light"
            >
              <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-catrin-gold-bright" />
              <div className="flex-1">
                <div className="flex items-center justify-between font-semibold text-catrin-cream">
                  <span>Av. Coahuila 444</span>
                  <ExternalLink className="h-3.5 w-3.5 text-catrin-gold-bright" />
                </div>
                <p className="mt-0.5 text-catrin-muted">Benito Juárez, 83554 Puerto Peñasco, Son.</p>
              </div>
            </a>
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-3">
              <a
                href={`tel:${shop.phone.replace(/\s+/g, '')}`}
                className="font-mono font-semibold text-catrin-cream transition hover:text-catrin-gold-light tabular-nums"
              >
                {shop.phone}
              </a>
              <PhoneWidget
                phone={shop.phone}
                language={language}
                onCopyText={onCopyText}
                compact
              />
            </div>
          </div>
        </div>
      </section>

      {/* Services Menu */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <span className="text-[11px] font-semibold uppercase tracking-[0.18em] text-catrin-gold-bright">
              {t(language, 'Menú de servicios', 'Service Menu')}
            </span>
            <h2 className="font-display text-2xl text-catrin-cream sm:text-3xl">
              {t(language, 'Elige tu corte o arreglo', 'Select your cut or grooming')}
            </h2>
          </div>
          <button
            type="button"
            onClick={() =>
              onOpenAssistant(
                t(
                  language,
                  '¿Qué servicio y barbero me recomiendas según mi estilo?',
                  'Which service and barber do you recommend for my style?'
                )
              )
            }
            className="inline-flex items-center gap-1.5 rounded-xl border border-catrin-gold/35 bg-catrin-gold/10 px-3 py-1.5 text-xs font-semibold text-catrin-gold-light transition hover:border-catrin-gold/60 hover:bg-catrin-gold/20"
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span>{t(language, 'Asistente IA', 'Ask AI Assistant')}</span>
          </button>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {BarbershopCatalog.services.map((svc) => (
            <button
              key={svc.name}
              type="button"
              onClick={() => onSelectService(svc.name)}
              className="group flex flex-col overflow-hidden rounded-2xl border border-white/10 bg-catrin-panel text-left transition hover:-translate-y-0.5 hover:border-catrin-gold/45"
            >
              <div className="relative h-44 w-full overflow-hidden bg-catrin-elevated">
                <img
                  src={svc.imageUrl}
                  alt={AppStrings.serviceDisplayName(language, svc.name)}
                  className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-catrin-panel via-transparent to-transparent" />
                <div className="absolute bottom-3 left-3 right-3 flex items-center justify-between">
                  <span className="rounded-lg border border-catrin-gold/35 bg-catrin-ink/85 px-2.5 py-1 text-xs font-semibold text-catrin-gold-light tabular-nums">
                    ${svc.priceMxn} MXN
                  </span>
                  <span className="rounded-lg border border-white/15 bg-catrin-ink/85 px-2 py-1 text-[11px] text-catrin-warm tabular-nums">
                    {svc.durationLabel}
                  </span>
                </div>
              </div>

              <div className="flex flex-1 flex-col justify-between p-4">
                <div>
                  <div className="text-[11px] font-medium uppercase tracking-wider text-catrin-gold-bright">
                    {AppStrings.serviceTagline(language, svc.name)}
                  </div>
                  <h3 className="mt-1 font-display text-lg text-catrin-cream">
                    {AppStrings.serviceDisplayName(language, svc.name)}
                  </h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-catrin-muted">
                    {AppStrings.serviceDescription(language, svc.name)}
                  </p>
                </div>

                <div className="mt-4 inline-flex items-center gap-1 text-xs font-semibold text-catrin-gold-light">
                  {t(language, 'Reservar este servicio', 'Book this service')}
                  <ArrowRight className="h-3.5 w-3.5 transition group-hover:translate-x-0.5" />
                </div>
              </div>
            </button>
          ))}
        </div>
      </section>

      {/* Referral, Share QR & Quick Access Widget Bento */}
      <section className="grid gap-4 lg:grid-cols-3">
        {/* Referral Promo Card */}
        <div className="catrin-glass flex flex-col justify-between rounded-3xl p-5">
          <div>
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.16em] text-catrin-gold-bright">
                <Gift className="h-3.5 w-3.5" />
                {t(language, 'Club y Referidos', 'Loyalty & Referrals')}
              </span>
              <span className="rounded-lg border border-catrin-gold/35 bg-catrin-gold/10 px-2.5 py-1 font-mono text-xs font-semibold text-catrin-gold-light tabular-nums">
                {referralProfile.pointsBalance} pts
              </span>
            </div>

            <h3 className="mt-3 font-display text-xl text-catrin-cream">
              {t(
                language,
                `Regala -$${BarbershopCatalog.REFERRAL_DISCOUNT_MXN} MXN y gana +${BarbershopCatalog.REFERRAL_POINTS_EARNED} pts`,
                `Gift -$${BarbershopCatalog.REFERRAL_DISCOUNT_MXN} MXN & earn +${BarbershopCatalog.REFERRAL_POINTS_EARNED} pts`
              )}
            </h3>
            <p className="mt-1.5 text-xs leading-relaxed text-catrin-muted">
              {t(
                language,
                `Comparte tu código personal. Al juntar ${BarbershopCatalog.POINTS_REDEMPTION_COST} pts canjeas -$${BarbershopCatalog.REFERRAL_DISCOUNT_MXN} MXN en tu cita.`,
                `Share your invite code. Collect ${BarbershopCatalog.POINTS_REDEMPTION_COST} pts to redeem -$${BarbershopCatalog.REFERRAL_DISCOUNT_MXN} MXN off any cut.`
              )}
            </p>
          </div>

          <div className="mt-4 space-y-2.5">
            <div className="flex items-center justify-between rounded-xl border border-catrin-gold/30 bg-catrin-ink px-3.5 py-2.5">
              <span className="font-mono text-sm font-semibold tracking-wider text-catrin-gold-light">
                {referralProfile.inviteCode}
              </span>
              <button
                type="button"
                onClick={() =>
                  onCopyText(
                    referralProfile.inviteCode,
                    t(language, 'Código copiado', 'Code copied')
                  )
                }
                className="inline-flex items-center gap-1 text-xs font-medium text-catrin-warm hover:text-catrin-cream"
              >
                <Copy className="h-3.5 w-3.5" />
                {t(language, 'Copiar', 'Copy')}
              </button>
            </div>

            <button
              type="button"
              onClick={handleShareReferral}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-white/15 bg-catrin-elevated py-2.5 text-xs font-semibold text-catrin-cream transition hover:border-catrin-gold/45"
            >
              <Share2 className="h-3.5 w-3.5 text-catrin-gold-bright" />
              {t(language, 'Compartir invitación', 'Share invite')}
            </button>
          </div>
        </div>

        {/* Share Shop QR Card */}
        <div className="flex flex-col justify-between rounded-3xl border border-white/10 bg-catrin-panel p-5">
          <div>
            <span className="text-[11px] font-semibold uppercase tracking-[0.16em] text-catrin-gold-bright">
              {t(language, 'QR Oficial', 'Official Shop QR')}
            </span>
            <h3 className="mt-2 font-display text-xl text-catrin-cream">
              {BarbershopCatalog.INSTAGRAM_HANDLE}
            </h3>
            <p className="mt-1 text-xs text-catrin-muted">
              {t(
                language,
                'Escanea o comparte para ver cortes recientes y novedades del estudio.',
                'Scan or share to view fresh cuts and studio updates.'
              )}
            </p>
          </div>

          <div className="mt-4 flex items-center gap-4">
            <QrCodeCanvas
              value={BarbershopCatalog.INSTAGRAM_URL}
              size={104}
              label="Catrin Men's Barbershop Instagram QR"
            />
            <div className="space-y-2 text-xs">
              <a
                href={BarbershopCatalog.INSTAGRAM_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 font-semibold text-catrin-gold-light hover:underline"
              >
                {t(language, 'Abrir Instagram', 'Open Instagram')}
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
              <button
                type="button"
                onClick={() =>
                  onCopyText(
                    BarbershopCatalog.INSTAGRAM_URL,
                    t(language, 'Enlace copiado', 'Link copied')
                  )
                }
                className="block text-catrin-muted hover:text-catrin-cream"
              >
                {t(language, 'Copiar enlace', 'Copy link')}
              </button>
            </div>
          </div>
        </div>

        {/* Quick Access Widget Card (port of CatrinGlanceWidget preview) */}
        <div className="flex flex-col justify-between rounded-3xl border border-white/10 bg-catrin-panel p-5">
          <div>
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-[0.16em] text-catrin-gold-bright">
                {t(language, 'Acceso Rápido', 'Quick Access')}
              </span>
              <div className="inline-flex rounded-lg border border-white/10 bg-catrin-ink p-0.5 text-[11px]">
                {(['ES', 'EN'] as const).map((code) => (
                  <button
                    key={code}
                    type="button"
                    onClick={() => onToggleLanguage(code)}
                    className={`rounded-md px-2 py-0.5 font-semibold ${
                      language === code
                        ? 'bg-catrin-gold/20 text-catrin-gold-light'
                        : 'text-catrin-muted'
                    }`}
                  >
                    {code}
                  </button>
                ))}
              </div>
            </div>

            {nextPendingBooking ? (
              <div className="mt-3 rounded-2xl border border-catrin-gold/30 bg-catrin-ink p-3.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="inline-flex items-center gap-1 font-semibold text-catrin-success">
                    <Check className="h-3.5 w-3.5" />
                    {t(language, 'Próxima cita', 'Next appointment')}
                  </span>
                  <span className="font-mono text-catrin-gold-light tabular-nums">
                    {nextPendingBooking.time}
                  </span>
                </div>
                <div className="mt-1.5 font-display text-lg text-catrin-cream">
                  {AppStrings.serviceDisplayName(language, nextPendingBooking.serviceName)}
                </div>
                <div className="mt-0.5 text-xs text-catrin-muted tabular-nums">
                  {DateUtils.formatShortDate(nextPendingBooking.date, language)} ·{' '}
                  {nextPendingBooking.barber}
                </div>
              </div>
            ) : (
              <div className="mt-3 rounded-2xl border border-white/10 bg-catrin-ink p-3.5">
                <div className="text-sm font-semibold text-catrin-cream">
                  {t(language, 'Sin cita activa hoy', 'No active booking yet')}
                </div>
                <p className="mt-1 text-xs text-catrin-muted">
                  {t(
                    language,
                    'Aparta tu horario hoy en Lun – Sáb y recibe pase QR al instante.',
                    'Lock in an open Mon – Sat chair and get your instant QR pass.'
                  )}
                </p>
              </div>
            )}
          </div>

          <div className="mt-4 grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => onNavigate('booking')}
              className="catrin-gold-btn rounded-xl py-2.5 text-xs font-semibold transition"
            >
              {t(language, 'Nueva cita', 'New booking')}
            </button>
            <button
              type="button"
              onClick={() => onNavigate('appointments')}
              className="rounded-xl border border-white/15 bg-catrin-elevated py-2.5 text-xs font-semibold text-catrin-cream transition hover:border-catrin-gold/45"
            >
              {t(language, 'Ver citas', 'View passes')}
            </button>
          </div>
        </div>
      </section>

      {/* Recharts Monthly Appointment Volume & Requested Services Analytics */}
      <ShopAnalyticsChart language={language} bookings={bookings} />

      {/* Top Reviews */}
      <section className="space-y-4">
        <div className="flex items-end justify-between">
          <div>
            <span className="text-[11px] font-semibold uppercase tracking-[0.18em] text-catrin-gold-bright">
              {t(language, 'Reseñas verificadas', 'Client Reviews')}
            </span>
            <h2 className="font-display text-2xl text-catrin-cream">
              {t(language, 'Lo que dicen en Puerto Peñasco', 'What clients say in Puerto Peñasco')}
            </h2>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('studio')}
            className="text-xs font-medium text-catrin-gold-bright hover:text-catrin-gold-light"
          >
            {t(language, 'Ver galería y reseñas', 'View all reviews')}
          </button>
        </div>

        <div className="grid gap-4 md:grid-cols-3">
          {featuredReviews.map((review) => (
            <div
              key={`${review.author}-${review.dateLabel}`}
              className="rounded-2xl border border-white/10 bg-catrin-panel p-5"
            >
              <div className="mb-3 flex items-center justify-between">
                <div className="flex items-center gap-0.5 text-catrin-gold-bright">
                  {Array.from({ length: review.rating }).map((_, idx) => (
                    <Star key={idx} className="h-3.5 w-3.5 fill-current" />
                  ))}
                </div>
                <span className="text-xs text-catrin-muted">{review.dateLabel}</span>
              </div>
              <p className="text-sm leading-relaxed text-catrin-warm">“{review.quote}”</p>
              <div className="mt-3 text-xs font-semibold text-catrin-cream">{review.author}</div>
            </div>
          ))}
        </div>
      </section>

      {/* Footer Contact CTA */}
      <section className="flex flex-col items-start justify-between gap-4 rounded-3xl border border-white/10 bg-catrin-panel p-6 sm:flex-row sm:items-center">
        <div className="space-y-1">
          <div className="text-xs font-semibold uppercase tracking-[0.16em] text-catrin-gold-bright">
            {shop.cityLabel}
          </div>
          <h3 className="font-display text-xl text-catrin-cream">{shop.address}</h3>
          <p className="text-xs text-catrin-muted">
            {language === 'ES' ? shop.amenitiesEs : shop.amenitiesEn}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => onNavigate('contact')}
            className="rounded-xl border border-catrin-gold/40 bg-catrin-ink px-4 py-2.5 text-xs font-semibold text-catrin-gold-light transition hover:border-catrin-gold"
          >
            {t(language, 'Mapa y contacto', 'Map & Contact')}
          </button>
          <PhoneWidget
            phone={shop.phone}
            language={language}
            onCopyText={onCopyText}
            showNumber
          />
        </div>
      </section>
    </div>
  );
}
