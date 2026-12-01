import { useMemo } from 'react';
import {
  AlertCircle,
  Calendar,
  CheckCircle2,
  Clock,
  Flame,
  Gift,
  Heart,
  Loader2,
  Scissors,
  Sparkles,
  Tag,
  TrendingUp,
  UserCheck,
} from 'lucide-react';
import { PhoneWidget } from '../components/PhoneWidget';
import { BarbershopCatalog, DateUtils } from '../data/catalog';
import { AppStrings, t } from '../data/localization';
import type {
  AppLanguage,
  BarberService,
  BookedSlot,
  Booking,
  BookingFormState,
  ReferralProfile,
} from '../types';

interface BookingScreenProps {
  language: AppLanguage;
  form: BookingFormState;
  onUpdateForm: (patch: Partial<BookingFormState>) => void;
  slotsForDate: BookedSlot[];
  isLoadingSlots: boolean;
  referralProfile: ReferralProfile;
  bookings?: Booking[];
  onApplyReferralCode: () => void;
  onClearReferralCode: () => void;
  onToggleRedeemPoints: () => void;
  onSubmitBooking: () => void;
}

export function BookingScreen({
  language,
  form,
  onUpdateForm,
  slotsForDate,
  isLoadingSlots,
  referralProfile,
  bookings = [],
  onApplyReferralCode,
  onClearReferralCode,
  onToggleRedeemPoints,
  onSubmitBooking,
}: BookingScreenProps) {
  const selectedSvc =
    BarbershopCatalog.serviceByName(form.selectedService) ?? BarbershopCatalog.services[0];
  const upcomingDates = useMemo(() => DateUtils.upcomingOpenDates(14, language), [language]);
  const isSunday = DateUtils.isSunday(form.selectedDate);
  const validDate = DateUtils.isValidBookableDate(form.selectedDate);
  const availableTimes = useMemo(
    () => DateUtils.availableTimesForDate(form.selectedDate),
    [form.selectedDate]
  );

  const completionSteps = [
    Boolean(form.selectedService),
    Boolean(form.selectedBarber),
    validDate,
    Boolean(form.selectedTime),
  ].filter(Boolean).length;
  const progressPercent = Math.round((completionSteps / 4) * 100);

  const canRedeemPoints = referralProfile.pointsBalance >= BarbershopCatalog.POINTS_REDEMPTION_COST;
  const finalPrice = Math.max(0, selectedSvc.priceMxn - form.discountUsd);

  const slotStatusForTime = (time: string) => {
    const taken = new Set(slotsForDate.filter((s) => s.time === time).map((s) => s.barber));
    if (form.selectedBarber === BarbershopCatalog.BARBER_ANY) {
      const openCount = Math.max(0, BarbershopCatalog.barbers.length - taken.size);
      return {
        available: openCount > 0,
        badge:
          openCount > 0
            ? `${openCount} ${t(language, 'sillas', 'open')}`
            : t(language, 'Lleno', 'Full'),
      };
    }
    const free = !taken.has(form.selectedBarber);
    return {
      available: free,
      badge: free ? t(language, 'Libre', 'Open') : t(language, 'Ocupado', 'Booked'),
    };
  };

  // Recommendation engine based on user history and popular services
  const recommendations = useMemo(() => {
    const allServices = BarbershopCatalog.services;
    const serviceMap = new Map<string, BarberService>(allServices.map((s) => [s.name, s]));

    const validBookings = bookings.filter((b) => b.status !== 'cancelled');
    const serviceCounts = new Map<string, number>();
    const barberCounts = new Map<string, number>();
    let lastService: string | null = null;
    let lastBarber: string | null = null;

    for (const b of validBookings) {
      if (b.serviceName) {
        serviceCounts.set(b.serviceName, (serviceCounts.get(b.serviceName) || 0) + 1);
      }
      if (b.barber && b.barber !== BarbershopCatalog.BARBER_ANY) {
        barberCounts.set(b.barber, (barberCounts.get(b.barber) || 0) + 1);
      }
      if (!lastService && b.serviceName) {
        lastService = b.serviceName;
        lastBarber = b.barber;
      }
    }

    const sortedUserServices = Array.from(serviceCounts.entries()).sort((a, b) => b[1] - a[1]);
    const favoriteBarber =
      Array.from(barberCounts.entries()).sort((a, b) => b[1] - a[1])[0]?.[0] || lastBarber;

    interface ServiceRecommendation {
      service: BarberService;
      badge: string;
      reason: string;
      badgeType: 'favorite' | 'upgrade' | 'popular' | 'maintenance';
      suggestedBarber?: string;
    }

    const result: ServiceRecommendation[] = [];
    const addedNames = new Set<string>();

    if (sortedUserServices.length > 0) {
      // 1. User's top regular service
      const [topServiceName, count] = sortedUserServices[0];
      const topService = serviceMap.get(topServiceName);
      if (topService) {
        const barberText = favoriteBarber ? ` · con ${favoriteBarber}` : '';
        result.push({
          service: topService,
          badge:
            count >= 2
              ? t(language, `Tu favorito (${count} citas)`, `Your favorite (${count} bookings)`)
              : t(language, 'Último elegido', 'Last booked'),
          reason:
            count >= 2
              ? t(
                  language,
                  `Tu servicio habitual en Catrin${barberText}. Estilo probado y garantía de corte impecable.`,
                  `Your regular haircut at Catrin${barberText}. Proven quality and consistently sharp finish.`
                )
              : t(
                  language,
                  `Repite tu última experiencia en Catrin${barberText}.`,
                  `Repeat your last service experience at Catrin${barberText}.`
                ),
          badgeType: 'favorite',
          suggestedBarber: favoriteBarber || undefined,
        });
        addedNames.add(topService.name);
      }

      // 2. Personalized upgrade or complement
      if (topServiceName === 'Corte clásico') {
        const upgrade = serviceMap.get('Corte + barba');
        if (upgrade && !addedNames.has(upgrade.name)) {
          result.push({
            service: upgrade,
            badge: t(language, 'Upgrade recomendado', 'Recommended upgrade'),
            reason: t(
              language,
              'Eleva tu corte clásico con perfilado a navaja, toalla tibia y aceite para barba.',
              'Elevate your classic cut with razor beard sculpting, warm towel, and conditioning oil.'
            ),
            badgeType: 'upgrade',
            suggestedBarber: favoriteBarber || undefined,
          });
          addedNames.add(upgrade.name);
        }
      } else if (topServiceName === 'Corte + barba') {
        const maintenance = serviceMap.get('Arreglo de barba');
        if (maintenance && !addedNames.has(maintenance.name)) {
          result.push({
            service: maintenance,
            badge: t(language, 'Mantenimiento rápido', 'Quick maintenance'),
            reason: t(
              language,
              'Mantén tu barba perfilada y limpia entre cortes completos.',
              'Keep your beard line neat and contoured between full cuts.'
            ),
            badgeType: 'maintenance',
            suggestedBarber: favoriteBarber || undefined,
          });
          addedNames.add(maintenance.name);
        }
      } else if (topServiceName === 'Arreglo de barba') {
        const combo = serviceMap.get('Corte + barba');
        if (combo && !addedNames.has(combo.name)) {
          result.push({
            service: combo,
            badge: t(language, 'Combo completo', 'Full combo'),
            reason: t(
              language,
              'Combina tu arreglo de barba con corte completo y fade para un look renovado.',
              'Pair your beard shaping with a full skin fade or trim for a complete reset.'
            ),
            badgeType: 'upgrade',
            suggestedBarber: favoriteBarber || undefined,
          });
          addedNames.add(combo.name);
        }
      }

      // 3. Fallback popular recommendation if needed
      if (result.length < 2) {
        const popular = serviceMap.get('Corte + barba') || serviceMap.get('Corte clásico');
        if (popular && !addedNames.has(popular.name)) {
          result.push({
            service: popular,
            badge: t(language, 'Más popular', 'Most popular'),
            reason: t(
              language,
              'El servicio preferido por los clientes de Catrin en Puerto Peñasco.',
              'The top-rated service preferred by Catrin clients in Puerto Peñasco.'
            ),
            badgeType: 'popular',
          });
          addedNames.add(popular.name);
        }
      }
    } else {
      // New user with no history: highlight top popular services
      const fullService = serviceMap.get('Corte + barba');
      if (fullService) {
        result.push({
          service: fullService,
          badge: t(language, 'Más popular · Servicio completo', 'Most popular · Full service'),
          reason: t(
            language,
            'El servicio estrella de Catrin: corte a la medida con perfilado de barba y toalla caliente.',
            'Catrin flagship package: custom haircut with razor beard shaping and warm towel finish.'
          ),
          badgeType: 'popular',
        });
        addedNames.add(fullService.name);
      }

      const classic = serviceMap.get('Corte clásico');
      if (classic && !addedNames.has(classic.name)) {
        result.push({
          service: classic,
          badge: t(language, 'Firma Catrín', 'Catrín Signature'),
          reason: t(
            language,
            'Elegancia atemporal y precisión moderna. El corte esencial de la casa.',
            'Timeless elegance and razor precision. The house signature essential cut.'
          ),
          badgeType: 'popular',
        });
        addedNames.add(classic.name);
      }
    }

    return result;
  }, [bookings, language]);

  const recommendedServiceNames = useMemo(
    () => new Set(recommendations.map((r) => r.service.name)),
    [recommendations]
  );
  const hasUserHistory = bookings.some((b) => b.status !== 'cancelled');

  const handleSelectRecommendation = (serviceName: string, suggestedBarber?: string) => {
    onUpdateForm({
      selectedService: serviceName,
      ...(suggestedBarber && form.selectedBarber === BarbershopCatalog.BARBER_ANY
        ? { selectedBarber: suggestedBarber, selectedTime: '' }
        : {}),
    });
  };

  return (
    <div className="catrin-bs-page container-fluid px-0 pb-4" data-bs-theme="dark">
      {/* Header & Bootstrap Progress */}
      <div className="d-flex flex-column flex-md-row justify-content-between align-items-md-end gap-3 border-bottom border-secondary border-opacity-25 pb-4 mb-4">
        <div>
          <span className="catrin-eyebrow">
            {t(language, 'Reserva en línea', 'Online Reservation')}
          </span>
          <h1 className="font-display fs-2 mb-1 mt-1" style={{ color: '#faf7f0' }}>
            {t(language, 'Agenda tu cita en Catrin', 'Book your Catrin appointment')}
          </h1>
          <p className="small mb-0" style={{ color: '#969084' }}>
            {t(
              language,
              'Disponibilidad real por barbero · Lun – Sáb 09:15 – 20:00',
              'Real-time barber availability · Mon – Sat 09:15 – 20:00.'
            )}
          </p>
        </div>

        <div className="w-100" style={{ maxWidth: 280 }}>
          <div className="d-flex justify-content-between align-items-center small mb-1">
            <span style={{ color: '#969084' }}>
              {t(language, 'Progreso de reserva', 'Booking progress')}
            </span>
            <span className="font-mono fw-semibold tabular-nums" style={{ color: '#f3e3b8' }}>
              {progressPercent}%
            </span>
          </div>
          <div
            className="progress"
            role="progressbar"
            aria-valuenow={progressPercent}
            aria-valuemin={0}
            aria-valuemax={100}
            style={{ height: 8, backgroundColor: '#1c1c23' }}
          >
            <div
              className="progress-bar"
              style={{
                width: `${progressPercent}%`,
                background: 'linear-gradient(90deg, #c9a654 0%, #f3e3b8 100%)',
              }}
            />
          </div>
        </div>
      </div>

      <div className="row g-4">
        {/* Left Form Steps */}
        <div className="col-12 col-lg-8 d-flex flex-column gap-4">
          {/* Recommended For You Card */}
          <section
            className="card catrin-bs-card border border-warning border-opacity-25 shadow-sm overflow-hidden"
            style={{
              background: 'linear-gradient(180deg, rgba(34, 29, 21, 0.95) 0%, rgba(18, 18, 24, 0.98) 100%)',
            }}
          >
            <div className="card-body p-4">
              <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-3">
                <div className="d-flex align-items-center gap-2.5">
                  <span
                    className="d-inline-flex align-items-center justify-content-center rounded-circle flex-shrink-0"
                    style={{
                      width: 34,
                      height: 34,
                      backgroundColor: 'rgba(201, 166, 84, 0.18)',
                      border: '1px solid rgba(201, 166, 84, 0.45)',
                      color: '#f3e3b8',
                    }}
                  >
                    <Sparkles size={17} />
                  </span>
                  <div>
                    <div className="d-flex align-items-center gap-2">
                      <h2 className="font-display fs-5 mb-0" style={{ color: '#faf7f0' }}>
                        {t(language, 'Recomendado para ti', 'Recommended for you')}
                      </h2>
                      <span
                        className="badge rounded-pill font-mono text-uppercase"
                        style={{
                          fontSize: '0.65rem',
                          backgroundColor: 'rgba(201, 166, 84, 0.2)',
                          color: '#f3e3b8',
                          border: '1px solid rgba(201, 166, 84, 0.4)',
                        }}
                      >
                        {hasUserHistory
                          ? t(language, 'Personalizado', 'Personalized')
                          : t(language, 'Tendencia', 'Trending')}
                      </span>
                    </div>
                    <p className="small mb-0 mt-0.5" style={{ color: '#b5ad9e', fontSize: '0.8rem' }}>
                      {hasUserHistory
                        ? t(
                            language,
                            'Sugerencias basadas en tu historial de citas y los servicios favoritos en Catrin',
                            'Suggestions based on your booking history and popular services at Catrin'
                          )
                        : t(
                            language,
                            'Los servicios más solicitados y mejor valorados por nuestros clientes en Puerto Peñasco',
                            'Our most requested and highest-rated services in Puerto Peñasco'
                          )}
                    </p>
                  </div>
                </div>
              </div>

              <div className="row g-3">
                {recommendations.map((rec) => {
                  const isSelected = form.selectedService === rec.service.name;
                  return (
                    <div key={rec.service.name} className="col-12 col-md-6">
                      <div
                        onClick={() => handleSelectRecommendation(rec.service.name, rec.suggestedBarber)}
                        className={`p-3 rounded-4 h-100 d-flex flex-column justify-content-between transition-all position-relative cursor-pointer ${
                          isSelected
                            ? 'border border-warning shadow-lg'
                            : 'border border-secondary border-opacity-25'
                        }`}
                        style={{
                          backgroundColor: isSelected
                            ? 'rgba(201, 166, 84, 0.14)'
                            : 'rgba(28, 28, 35, 0.85)',
                          borderColor: isSelected ? '#c9a654' : 'rgba(255, 255, 255, 0.08)',
                          cursor: 'pointer',
                        }}
                        role="button"
                        tabIndex={0}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            handleSelectRecommendation(rec.service.name, rec.suggestedBarber);
                          }
                        }}
                      >
                        {/* Top: badge & selection indicator */}
                        <div className="d-flex align-items-center justify-content-between gap-2 mb-2">
                          <span
                            className="badge d-inline-flex align-items-center gap-1.5 text-truncate"
                            style={{
                              backgroundColor:
                                rec.badgeType === 'favorite'
                                  ? 'rgba(107, 191, 142, 0.18)'
                                  : 'rgba(201, 166, 84, 0.18)',
                              color: rec.badgeType === 'favorite' ? '#7ed8a4' : '#f3e3b8',
                              border:
                                rec.badgeType === 'favorite'
                                  ? '1px solid rgba(107, 191, 142, 0.4)'
                                  : '1px solid rgba(201, 166, 84, 0.4)',
                              fontSize: '0.72rem',
                              padding: '4px 8px',
                            }}
                          >
                            {rec.badgeType === 'favorite' && <Heart size={11} fill="currentColor" />}
                            {rec.badgeType === 'upgrade' && <Sparkles size={11} />}
                            {rec.badgeType === 'popular' && <Flame size={11} />}
                            {rec.badgeType === 'maintenance' && <TrendingUp size={11} />}
                            <span className="text-truncate">{rec.badge}</span>
                          </span>

                          {isSelected ? (
                            <span
                              className="d-inline-flex align-items-center gap-1 small fw-semibold font-mono"
                              style={{ color: '#f3e3b8', fontSize: '0.75rem' }}
                            >
                              <CheckCircle2 size={14} className="text-warning" />
                              {t(language, 'Elegido', 'Selected')}
                            </span>
                          ) : (
                            <span className="small text-muted" style={{ fontSize: '0.74rem' }}>
                              {t(language, 'Toca para elegir', 'Tap to select')}
                            </span>
                          )}
                        </div>

                        {/* Mid: Image, title, price, duration */}
                        <div className="d-flex align-items-center gap-3 my-2">
                          <img
                            src={rec.service.imageUrl}
                            alt={rec.service.name}
                            className="rounded-3 flex-shrink-0 object-fit-cover shadow-sm"
                            style={{
                              width: 58,
                              height: 58,
                              border: isSelected
                                ? '2px solid #c9a654'
                                : '1px solid rgba(255, 255, 255, 0.12)',
                            }}
                          />
                          <div className="flex-grow-1" style={{ minWidth: 0 }}>
                            <div className="d-flex align-items-baseline justify-content-between gap-2">
                              <h3
                                className="fs-6 fw-semibold text-truncate mb-0"
                                style={{ color: '#faf7f0' }}
                              >
                                {AppStrings.serviceDisplayName(language, rec.service.name)}
                              </h3>
                              <span
                                className="font-mono fw-bold small flex-shrink-0 tabular-nums"
                                style={{ color: '#f3e3b8' }}
                              >
                                ${rec.service.priceMxn} MXN
                              </span>
                            </div>
                            <div
                              className="small text-muted text-truncate mt-0.5"
                              style={{ fontSize: '0.75rem' }}
                            >
                              {rec.service.durationLabel} ·{' '}
                              {AppStrings.serviceTagline(language, rec.service.name)}
                            </div>
                          </div>
                        </div>

                        {/* Footer: reason snippet + button */}
                        <div className="mt-2 pt-2 border-top border-secondary border-opacity-10 d-flex align-items-center justify-content-between gap-2">
                          <p
                            className="small mb-0"
                            style={{
                              color: '#969084',
                              fontSize: '0.76rem',
                              lineHeight: '1.25',
                              display: '-webkit-box',
                              WebkitLineClamp: 2,
                              WebkitBoxOrient: 'vertical',
                              overflow: 'hidden',
                            }}
                          >
                            {rec.reason}
                          </p>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleSelectRecommendation(rec.service.name, rec.suggestedBarber);
                            }}
                            className={`btn btn-sm px-2.5 py-1 rounded-2 text-nowrap flex-shrink-0 font-medium ${
                              isSelected ? 'btn-warning text-dark fw-bold' : 'btn-outline-warning'
                            }`}
                            style={{ fontSize: '0.72rem' }}
                          >
                            {isSelected
                              ? t(language, '✓ Activo', '✓ Active')
                              : t(language, 'Seleccionar', 'Select')}
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </section>

          {/* Step 1: Service */}
          <section className="card catrin-bs-card">
            <div className="card-body p-4">
              <div className="d-flex align-items-center gap-2 mb-3">
                <span className="catrin-step-badge">1</span>
                <h2 className="font-display fs-4 mb-0" style={{ color: '#faf7f0' }}>
                  {t(language, 'Elige el servicio', 'Choose a service')}
                </h2>
              </div>

              <div className="row g-3">
                {BarbershopCatalog.services.map((svc) => {
                  const active = form.selectedService === svc.name;
                  const isRec = recommendedServiceNames.has(svc.name);
                  return (
                    <div key={svc.name} className="col-12 col-sm-6">
                      <button
                        type="button"
                        onClick={() => onUpdateForm({ selectedService: svc.name })}
                        className={`btn btn-catrin-option w-100 p-3 d-flex align-items-center gap-3 text-start position-relative ${
                          active ? 'active' : ''
                        }`}
                      >
                        <img
                          src={svc.imageUrl}
                          alt={svc.name}
                          className="rounded-3 flex-shrink-0 object-fit-cover"
                          style={{ width: 56, height: 56 }}
                        />
                        <div className="flex-grow-1" style={{ minWidth: 0 }}>
                          <div className="d-flex align-items-center justify-content-between gap-2">
                            <span className="fw-semibold small text-truncate d-flex align-items-center gap-1.5">
                              <span>{AppStrings.serviceDisplayName(language, svc.name)}</span>
                              {isRec && (
                                <span
                                  className="badge rounded-pill font-mono"
                                  style={{
                                    fontSize: '0.62rem',
                                    backgroundColor: 'rgba(201, 166, 84, 0.22)',
                                    color: '#f3e3b8',
                                    border: '1px solid rgba(201, 166, 84, 0.4)',
                                    padding: '2px 5px',
                                  }}
                                  title={t(language, 'Servicio recomendado', 'Recommended service')}
                                >
                                  <Sparkles size={9} className="me-0.5" />
                                  {t(language, 'Para ti', 'For you')}
                                </span>
                              )}
                            </span>
                            <span
                              className="font-mono fw-semibold small flex-shrink-0 tabular-nums"
                              style={{ color: '#f3e3b8' }}
                            >
                              ${svc.priceMxn} MXN
                            </span>
                          </div>
                          <div className="small text-truncate" style={{ color: '#969084', fontSize: '0.75rem' }}>
                            {svc.durationLabel} · {AppStrings.serviceTagline(language, svc.name)}
                          </div>
                        </div>
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          </section>

          {/* Step 2: Barber */}
          <section className="card catrin-bs-card">
            <div className="card-body p-4">
              <div className="d-flex align-items-center gap-2 mb-3">
                <span className="catrin-step-badge">2</span>
                <h2 className="font-display fs-4 mb-0" style={{ color: '#faf7f0' }}>
                  {t(language, 'Selecciona tu barbero', 'Select your barber')}
                </h2>
              </div>

              <div className="row g-2">
                <div className="col-12 col-sm-6 col-md-4">
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateForm({ selectedBarber: BarbershopCatalog.BARBER_ANY, selectedTime: '' })
                    }
                    className={`btn btn-catrin-option w-100 p-2 d-flex align-items-center gap-2 text-start ${
                      form.selectedBarber === BarbershopCatalog.BARBER_ANY ? 'active' : ''
                    }`}
                  >
                    <div
                      className="d-flex align-items-center justify-content-center rounded-3 flex-shrink-0"
                      style={{
                        width: 42,
                        height: 42,
                        backgroundColor: '#1c1c23',
                        border: '1px solid rgba(201, 166, 84, 0.35)',
                        color: '#dfbe76',
                      }}
                    >
                      <Sparkles size={18} />
                    </div>
                    <div style={{ minWidth: 0 }}>
                      <div className="fw-semibold small text-truncate">
                        {t(language, 'Sin preferencia', 'No preference')}
                      </div>
                      <div style={{ fontSize: '0.7rem', color: '#969084' }}>
                        {t(language, 'Asigna silla libre', 'Auto-assign open chair')}
                      </div>
                    </div>
                  </button>
                </div>

                {BarbershopCatalog.barbers.map((barber) => {
                  const active = form.selectedBarber === barber.name;
                  return (
                    <div key={barber.name} className="col-12 col-sm-6 col-md-4">
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateForm({ selectedBarber: barber.name, selectedTime: '' })
                        }
                        className={`btn btn-catrin-option w-100 p-2 d-flex align-items-center gap-2 text-start ${
                          active ? 'active' : ''
                        }`}
                      >
                        {barber.imageUrl ? (
                          <img
                            src={barber.imageUrl}
                            alt={`${barber.name} — ${AppStrings.barberRole(language, barber.name)}`}
                            referrerPolicy="no-referrer"
                            className="rounded-3 flex-shrink-0 object-cover"
                            style={{ width: 44, height: 44, border: '1px solid rgba(201, 166, 84, 0.35)' }}
                            onError={(e) => {
                              e.currentTarget.style.display = 'none';
                            }}
                          />
                        ) : (
                          <div
                            className="d-flex align-items-center justify-content-center rounded-3 flex-shrink-0 font-display fw-semibold small"
                            style={{
                              width: 44,
                              height: 44,
                              backgroundColor: '#1c1c23',
                              border: '1px solid rgba(201, 166, 84, 0.35)',
                              color: '#f3e3b8',
                            }}
                          >
                            {barber.initials}
                          </div>
                        )}
                        <div style={{ minWidth: 0 }}>
                          <div className="fw-semibold small text-truncate">{barber.name}</div>
                          <div className="text-truncate" style={{ fontSize: '0.7rem', color: '#969084' }}>
                            {AppStrings.barberRole(language, barber.name)}
                          </div>
                        </div>
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          </section>

          {/* Step 3: Date */}
          <section className="card catrin-bs-card">
            <div className="card-body p-4">
              <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-3">
                <div className="d-flex align-items-center gap-2">
                  <span className="catrin-step-badge">3</span>
                  <h2 className="font-display fs-4 mb-0" style={{ color: '#faf7f0' }}>
                    {t(language, 'Fecha de la cita', 'Appointment date')}
                  </h2>
                </div>

                <div className="input-group input-group-sm" style={{ width: 'auto' }}>
                  <span
                    className="input-group-text"
                    style={{
                      backgroundColor: '#111116',
                      borderColor: 'rgba(255, 255, 255, 0.16)',
                      color: '#dfbe76',
                    }}
                  >
                    <Calendar size={14} />
                  </span>
                  <input
                    type="date"
                    min={DateUtils.todayIso()}
                    value={form.selectedDate}
                    onChange={(e) =>
                      onUpdateForm({ selectedDate: e.target.value, selectedTime: '' })
                    }
                    className="form-control form-control-sm"
                  />
                </div>
              </div>

              <div className="d-flex gap-2 overflow-auto pb-2">
                {upcomingDates.map((d) => {
                  const active = form.selectedDate === d.iso;
                  return (
                    <button
                      key={d.iso}
                      type="button"
                      onClick={() => onUpdateForm({ selectedDate: d.iso, selectedTime: '' })}
                      className={`btn btn-sm btn-catrin-option flex-shrink-0 px-3 py-2 fw-semibold ${
                        active ? 'active' : ''
                      }`}
                    >
                      {d.label}
                    </button>
                  );
                })}
              </div>

              {isSunday && (
                <div
                  className="alert alert-danger d-flex align-items-center gap-2 small mt-3 mb-0 py-2 px-3 rounded-3"
                  role="alert"
                  style={{
                    backgroundColor: 'rgba(224, 115, 123, 0.12)',
                    borderColor: 'rgba(224, 115, 123, 0.45)',
                    color: '#e0737b',
                  }}
                >
                  <AlertCircle size={16} className="flex-shrink-0" />
                  <span>
                    {t(
                      language,
                      'Los domingos la barbería permanece cerrada. Elige un día de lunes a sábado.',
                      'The barbershop is closed on Sundays. Please pick Monday through Saturday.'
                    )}
                  </span>
                </div>
              )}
            </div>
          </section>

          {/* Step 4: Time Slots */}
          <section className="card catrin-bs-card">
            <div className="card-body p-4">
              <div className="d-flex align-items-center justify-content-between mb-3">
                <div className="d-flex align-items-center gap-2">
                  <span className="catrin-step-badge">4</span>
                  <h2 className="font-display fs-4 mb-0" style={{ color: '#faf7f0' }}>
                    {t(language, 'Horario disponible', 'Available time slots')}
                  </h2>
                </div>

                {isLoadingSlots && (
                  <span className="d-inline-flex align-items-center gap-1 small" style={{ color: '#969084' }}>
                    <Loader2 size={14} className="animate-spin" style={{ color: '#dfbe76' }} />
                    {t(language, 'Sincronizando...', 'Syncing...')}
                  </span>
                )}
              </div>

              {!validDate ? (
                <p className="small mb-0" style={{ color: '#969084' }}>
                  {t(
                    language,
                    'Selecciona una fecha válida (Lun – Sáb) para ver horarios.',
                    'Pick a valid date (Mon – Sat) to view open slots.'
                  )}
                </p>
              ) : availableTimes.length === 0 ? (
                <p className="small mb-0" style={{ color: '#969084' }}>
                  {t(
                    language,
                    'Ya no quedan horarios disponibles para hoy. Prueba seleccionando mañana.',
                    'No remaining slots for today. Try picking tomorrow.'
                  )}
                </p>
              ) : (
                <div className="row g-2">
                  {availableTimes.map((time) => {
                    const status = slotStatusForTime(time);
                    const active = form.selectedTime === time;
                    return (
                      <div key={time} className="col-4 col-sm-3">
                        <button
                          type="button"
                          disabled={!status.available}
                          onClick={() => onUpdateForm({ selectedTime: time })}
                          className={`btn btn-catrin-option w-100 py-2 px-2 d-flex flex-column align-items-center justify-content-center ${
                            active ? 'active' : ''
                          }`}
                          style={!status.available ? { opacity: 0.45 } : undefined}
                        >
                          <span className="font-mono fw-semibold small tabular-nums">{time}</span>
                          <span
                            style={{
                              fontSize: '0.68rem',
                              color: !status.available
                                ? '#e0737b'
                                : active
                                  ? '#f3e3b8'
                                  : '#6bbf8e',
                            }}
                          >
                            {status.badge}
                          </span>
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </section>

          {/* Step 5: Contact & Referral */}
          <section className="card catrin-bs-card">
            <div className="card-body p-4">
              <div className="d-flex align-items-center gap-2 mb-3">
                <span className="catrin-step-badge">5</span>
                <h2 className="font-display fs-4 mb-0" style={{ color: '#faf7f0' }}>
                  {t(language, 'Tus datos y notas', 'Your details & notes')}
                </h2>
              </div>

              <div className="row g-3">
                <div className="col-12 col-sm-6">
                  <label htmlFor="booking-name" className="form-label small fw-medium" style={{ color: '#d6d1c7' }}>
                    {t(language, 'Nombre completo', 'Full name')}
                  </label>
                  <input
                    id="booking-name"
                    type="text"
                    maxLength={70}
                    value={form.clientName}
                    onChange={(e) => onUpdateForm({ clientName: e.target.value })}
                    placeholder={t(language, 'Tu nombre', 'Your name')}
                    className="form-control py-2"
                  />
                </div>

                <div className="col-12 col-sm-6">
                  <div className="d-flex align-items-center justify-content-between gap-2 mb-1">
                    <label htmlFor="booking-phone" className="form-label small fw-medium mb-0" style={{ color: '#d6d1c7' }}>
                      {t(language, 'Teléfono de contacto', 'Phone number')}
                    </label>
                    <PhoneWidget phone={form.clientPhone} language={language} compact />
                  </div>
                  <input
                    id="booking-phone"
                    type="tel"
                    maxLength={25}
                    value={form.clientPhone}
                    onChange={(e) => onUpdateForm({ clientPhone: e.target.value })}
                    placeholder="+52 638 000 0000"
                    className="form-control py-2"
                  />
                </div>

                <div className="col-12">
                  <div className="d-flex justify-content-between align-items-center mb-1">
                    <label htmlFor="booking-notes" className="form-label small fw-medium mb-0" style={{ color: '#d6d1c7' }}>
                      {t(language, 'Notas de estilo (opcional)', 'Styling notes (optional)')}
                    </label>
                    <span className="font-mono small tabular-nums" style={{ color: '#969084' }}>
                      {form.notes.length}/200
                    </span>
                  </div>
                  <textarea
                    id="booking-notes"
                    rows={2}
                    maxLength={200}
                    value={form.notes}
                    onChange={(e) => onUpdateForm({ notes: e.target.value })}
                    placeholder={t(
                      language,
                      'Ej. Mid fade con navaja, textura ligera arriba...',
                      'e.g. Mid skin fade, textured crop on top...'
                    )}
                    className="form-control"
                  />
                </div>
              </div>

              {/* Referral / Loyalty Box */}
              <div
                className="card rounded-4 mt-4"
                style={{
                  backgroundColor: 'rgba(9, 9, 11, 0.9)',
                  borderColor: 'rgba(201, 166, 84, 0.3)',
                }}
              >
                <div className="card-body p-3">
                  <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-2">
                    <span className="d-inline-flex align-items-center gap-2 small fw-semibold" style={{ color: '#dfbe76' }}>
                      <Gift size={15} />
                      {t(language, 'Código de amigo o puntos', 'Friend code or loyalty points')}
                    </span>
                    <span className="badge font-mono tabular-nums" style={{ backgroundColor: '#1c1c23', color: '#faf7f0' }}>
                      {t(language, 'Saldo:', 'Balance:')} {referralProfile.pointsBalance} pts
                    </span>
                  </div>

                  <div className="input-group input-group-sm">
                    <input
                      type="text"
                      value={form.referralCodeInput}
                      onChange={(e) =>
                        onUpdateForm({
                          referralCodeInput: e.target.value.toUpperCase(),
                          referralError: null,
                        })
                      }
                      disabled={Boolean(form.appliedReferralCode) || form.redeemPointsSelected}
                      placeholder="CATRIN-1234"
                      className="form-control font-mono"
                    />
                    {form.appliedReferralCode ? (
                      <button
                        type="button"
                        onClick={onClearReferralCode}
                        className="btn btn-outline-secondary px-3"
                      >
                        {t(language, 'Quitar código', 'Remove code')}
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={onApplyReferralCode}
                        disabled={form.redeemPointsSelected}
                        className="btn btn-outline-warning px-3 fw-semibold"
                        style={{ borderColor: 'rgba(201, 166, 84, 0.45)', color: '#f3e3b8' }}
                      >
                        {t(
                          language,
                          `Aplicar (-$${BarbershopCatalog.REFERRAL_DISCOUNT_MXN} MXN)`,
                          `Apply (-$${BarbershopCatalog.REFERRAL_DISCOUNT_MXN} MXN)`
                        )}
                      </button>
                    )}
                  </div>

                  {canRedeemPoints && (
                    <button
                      type="button"
                      onClick={onToggleRedeemPoints}
                      className={`btn btn-sm w-100 mt-2 d-flex align-items-center justify-content-between px-3 py-2 rounded-3 ${
                        form.redeemPointsSelected ? 'btn-outline-success' : 'btn-catrin-option'
                      }`}
                    >
                      <span className="d-inline-flex align-items-center gap-1">
                        <Tag size={13} />
                        {t(
                          language,
                          `Canjear ${BarbershopCatalog.POINTS_REDEMPTION_COST} pts (-$${BarbershopCatalog.REFERRAL_DISCOUNT_MXN} MXN)`,
                          `Redeem ${BarbershopCatalog.POINTS_REDEMPTION_COST} pts (-$${BarbershopCatalog.REFERRAL_DISCOUNT_MXN} MXN)`
                        )}
                      </span>
                      <span className="fw-semibold">
                        {form.redeemPointsSelected
                          ? t(language, 'Activo', 'Active')
                          : t(language, 'Usar puntos', 'Use points')}
                      </span>
                    </button>
                  )}

                  {form.referralFeedback && (
                    <div className="d-flex align-items-center gap-1 small mt-2" style={{ color: '#6bbf8e' }}>
                      <CheckCircle2 size={14} />
                      <span>{form.referralFeedback}</span>
                    </div>
                  )}
                  {form.referralError && (
                    <div className="d-flex align-items-center gap-1 small mt-2" style={{ color: '#e0737b' }}>
                      <AlertCircle size={14} />
                      <span>{form.referralError}</span>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </section>
        </div>

        {/* Sticky Bootstrap Summary Card */}
        <aside className="col-12 col-lg-4">
          <div className="card catrin-bs-summary-card position-sticky" style={{ top: '5.5rem' }}>
            <div className="card-body p-4">
              <div className="mb-3">
                <span className="catrin-eyebrow">
                  {t(language, 'Resumen de reserva', 'Booking Summary')}
                </span>
                <h3 className="font-display fs-3 mt-1 mb-0" style={{ color: '#faf7f0' }}>
                  {AppStrings.serviceDisplayName(language, selectedSvc.name)}
                </h3>
              </div>

              <div className="border-top border-bottom border-secondary border-opacity-25 py-3 mb-3 d-flex flex-column gap-2 small">
                <div className="d-flex align-items-center justify-content-between">
                  <span className="d-inline-flex align-items-center gap-2" style={{ color: '#969084' }}>
                    <Scissors size={15} style={{ color: '#dfbe76' }} />
                    {t(language, 'Duración', 'Duration')}
                  </span>
                  <span className="fw-medium tabular-nums">{selectedSvc.durationLabel}</span>
                </div>
                <div className="d-flex align-items-center justify-content-between">
                  <span className="d-inline-flex align-items-center gap-2" style={{ color: '#969084' }}>
                    <UserCheck size={15} style={{ color: '#dfbe76' }} />
                    {t(language, 'Barbero', 'Barber')}
                  </span>
                  <span className="d-inline-flex align-items-center gap-2 fw-medium">
                    {(() => {
                      const matched = BarbershopCatalog.barbers.find((b) => b.name === form.selectedBarber);
                      if (matched?.imageUrl) {
                        return (
                          <img
                            src={matched.imageUrl}
                            alt={matched.name}
                            referrerPolicy="no-referrer"
                            className="rounded-circle object-fit-cover"
                            style={{ width: 22, height: 22, border: '1px solid rgba(201, 166, 84, 0.45)' }}
                          />
                        );
                      }
                      return null;
                    })()}
                    {form.selectedBarber}
                  </span>
                </div>
                <div className="d-flex align-items-center justify-content-between">
                  <span className="d-inline-flex align-items-center gap-2" style={{ color: '#969084' }}>
                    <Calendar size={15} style={{ color: '#dfbe76' }} />
                    {t(language, 'Fecha', 'Date')}
                  </span>
                  <span className="fw-medium">
                    {DateUtils.formatShortDate(form.selectedDate, language)}
                  </span>
                </div>
                <div className="d-flex align-items-center justify-content-between">
                  <span className="d-inline-flex align-items-center gap-2" style={{ color: '#969084' }}>
                    <Clock size={15} style={{ color: '#dfbe76' }} />
                    {t(language, 'Hora', 'Time')}
                  </span>
                  <span className="font-mono fw-medium tabular-nums">
                    {form.selectedTime || t(language, 'Por elegir', 'Select time')}
                  </span>
                </div>
              </div>

              <div className="mb-3 small">
                <div className="d-flex justify-content-between mb-1" style={{ color: '#969084' }}>
                  <span>{t(language, 'Precio base', 'Base price')}</span>
                  <span className="tabular-nums">${selectedSvc.priceMxn} MXN</span>
                </div>
                {form.discountUsd > 0 && (
                  <div className="d-flex justify-content-between mb-1" style={{ color: '#6bbf8e' }}>
                    <span>{t(language, 'Descuento promo', 'Promo discount')}</span>
                    <span className="tabular-nums">-${form.discountUsd} MXN</span>
                  </div>
                )}
                <div className="d-flex align-items-center justify-content-between pt-2 fw-semibold fs-6">
                  <span>{t(language, 'Total estimado', 'Estimated total')}</span>
                  <span className="font-display fs-3 tabular-nums" style={{ color: '#f3e3b8' }}>
                    ${finalPrice} MXN
                  </span>
                </div>
                <div className="mt-1" style={{ fontSize: '0.72rem', color: '#969084' }}>
                  {t(
                    language,
                    `+ ${BarbershopCatalog.BOOKING_LOYALTY_POINTS} pts de lealtad al confirmar.`,
                    `+ ${BarbershopCatalog.BOOKING_LOYALTY_POINTS} loyalty points upon confirmation.`
                  )}
                </div>
              </div>

              {form.errorMessage && (
                <div
                  className="alert alert-danger py-2 px-3 small rounded-3 mb-3"
                  role="alert"
                  style={{
                    backgroundColor: 'rgba(224, 115, 123, 0.12)',
                    borderColor: 'rgba(224, 115, 123, 0.45)',
                    color: '#e0737b',
                  }}
                >
                  {form.errorMessage}
                </div>
              )}

              <button
                type="button"
                disabled={form.isSubmitting}
                onClick={onSubmitBooking}
                className="btn btn-catrin-gold w-100 py-3 d-flex align-items-center justify-content-center gap-2 shadow"
              >
                {form.isSubmitting && <Loader2 size={16} className="animate-spin" />}
                {form.isSubmitting
                  ? t(language, 'Confirmando reserva...', 'Confirming booking...')
                  : t(language, 'Confirmar cita y generar QR', 'Confirm & get QR pass')}
              </button>

              <p className="text-center mb-0 mt-3" style={{ fontSize: '0.72rem', color: '#969084' }}>
                {t(
                  language,
                  'Puedes cancelar hasta 3 horas antes desde la pestaña Mis Citas.',
                  'Free cancellation up to 3 hours before arrival from My Appointments.'
                )}
              </p>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
