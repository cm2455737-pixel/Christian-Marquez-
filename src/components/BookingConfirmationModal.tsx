import { CalendarCheck2, CheckCircle2, Copy, ExternalLink, X } from 'lucide-react';
import { BarbershopCatalog, DateUtils, formatInstagramSummary } from '../data/catalog';
import { AppStrings, t } from '../data/localization';
import type { AppLanguage, Booking } from '../types';
import { QrPassCard } from './QrCodeCanvas';

interface BookingConfirmationModalProps {
  booking: Booking;
  language: AppLanguage;
  onCopySummary: (text: string) => void;
  onViewAppointments: () => void;
  onClose: () => void;
}

export function BookingConfirmationModal({
  booking,
  language,
  onCopySummary,
  onViewAppointments,
  onClose,
}: BookingConfirmationModalProps) {
  const summaryText = formatInstagramSummary(booking);
  const qrPayload = `catrin://checkin?folio=${encodeURIComponent(booking.id)}&service=${encodeURIComponent(
    booking.serviceName
  )}&barber=${encodeURIComponent(booking.barber)}&date=${encodeURIComponent(
    booking.date
  )}&time=${encodeURIComponent(booking.time)}`;

  return (
    <div
      className="modal show d-block catrin-bs-modal"
      data-bs-theme="dark"
      tabIndex={-1}
      role="dialog"
      aria-modal="true"
      aria-labelledby="booking-confirmed-title"
      style={{
        backgroundColor: 'rgba(0, 0, 0, 0.78)',
        backdropFilter: 'blur(6px)',
        zIndex: 1055,
      }}
    >
      <div className="modal-dialog modal-dialog-centered modal-dialog-scrollable modal-lg">
        <div className="modal-content">
          <div className="modal-header border-bottom border-secondary border-opacity-25 px-4 pt-4 pb-3">
            <div className="d-flex align-items-center gap-3">
              <div
                className="d-flex align-items-center justify-content-center rounded-3 flex-shrink-0"
                style={{
                  width: 44,
                  height: 44,
                  backgroundColor: 'rgba(107, 191, 142, 0.12)',
                  border: '1px solid rgba(107, 191, 142, 0.4)',
                  color: '#6bbf8e',
                }}
              >
                <CheckCircle2 size={22} />
              </div>
              <div>
                <div className="catrin-eyebrow">
                  {t(language, 'Pase de Cita Confirmado', 'Confirmed Booking Pass')}
                </div>
                <h2 id="booking-confirmed-title" className="modal-title font-display fs-3 mb-0">
                  {t(language, '¡Reserva lista!', 'Booking confirmed!')}
                </h2>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label={t(language, 'Cerrar', 'Close')}
              className="btn btn-sm btn-outline-secondary rounded-circle d-inline-flex align-items-center justify-content-center"
              style={{ width: 34, height: 34 }}
            >
              <X size={16} />
            </button>
          </div>

          <div className="modal-body px-4 py-4">
            <div
              className="card rounded-4 mb-3"
              style={{
                backgroundColor: 'rgba(20, 20, 25, 0.92)',
                borderColor: 'rgba(255, 255, 255, 0.1)',
              }}
            >
              <div className="card-body p-3">
                <div className="row g-3 small">
                  <div className="col-6">
                    <div className="text-uppercase" style={{ fontSize: '0.68rem', color: '#969084' }}>
                      {t(language, 'Servicio', 'Service')}
                    </div>
                    <div className="fw-semibold" style={{ color: '#faf7f0' }}>
                      {AppStrings.serviceDisplayName(language, booking.serviceName)}
                    </div>
                  </div>
                  <div className="col-6">
                    <div className="text-uppercase" style={{ fontSize: '0.68rem', color: '#969084' }}>
                      {t(language, 'Barbero', 'Barber')}
                    </div>
                    <div className="fw-semibold" style={{ color: '#faf7f0' }}>
                      {booking.anyBarber
                        ? `${t(language, 'Asignado', 'Assigned')}: ${booking.barber}`
                        : booking.barber}
                    </div>
                  </div>
                  <div className="col-6">
                    <div className="text-uppercase" style={{ fontSize: '0.68rem', color: '#969084' }}>
                      {t(language, 'Fecha y hora', 'Date & Time')}
                    </div>
                    <div className="fw-semibold tabular-nums" style={{ color: '#faf7f0' }}>
                      {DateUtils.formatShortDate(booking.date, language)} · {booking.time}
                    </div>
                  </div>
                  <div className="col-6">
                    <div className="text-uppercase" style={{ fontSize: '0.68rem', color: '#969084' }}>
                      {t(language, 'Total estimado', 'Estimated Total')}
                    </div>
                    <div className="d-flex align-items-center gap-2">
                      <span className="fw-semibold tabular-nums" style={{ color: '#f3e3b8' }}>
                        ${booking.price} MXN
                      </span>
                      {booking.discountUsd > 0 && (
                        <span
                          className="badge tabular-nums"
                          style={{
                            backgroundColor: 'rgba(107, 191, 142, 0.14)',
                            border: '1px solid rgba(107, 191, 142, 0.4)',
                            color: '#6bbf8e',
                          }}
                        >
                          -${booking.discountUsd} MXN
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <QrPassCard
              payload={qrPayload}
              title={t(language, 'QR Check-In en Barbería', 'Shop Check-In QR')}
              subtitle={t(
                language,
                'Presenta este código al llegar a Av. Coahuila 444 para agilizar tu turno.',
                'Show this code upon arrival at Av. Coahuila 444 for fast check-in.'
              )}
              folio={booking.id}
            />

            <div
              className="card rounded-4 mt-3"
              style={{
                backgroundColor: 'rgba(9, 9, 11, 0.92)',
                borderColor: 'rgba(255, 255, 255, 0.1)',
              }}
            >
              <div className="card-body p-3">
                <div className="d-flex align-items-center justify-content-between mb-2">
                  <span className="text-uppercase fw-semibold" style={{ fontSize: '0.68rem', color: '#969084' }}>
                    {t(language, 'Resumen para Instagram', 'Instagram DM Summary')}
                  </span>
                  <button
                    type="button"
                    onClick={() => onCopySummary(summaryText)}
                    className="btn btn-sm btn-link text-decoration-none p-0 d-inline-flex align-items-center gap-1"
                    style={{ color: '#dfbe76' }}
                  >
                    <Copy size={13} />
                    {t(language, 'Copiar resumen', 'Copy summary')}
                  </button>
                </div>
                <pre
                  className="mb-0 small"
                  style={{ whiteSpace: 'pre-wrap', fontFamily: 'inherit', color: '#d6d1c7' }}
                >
                  {summaryText}
                </pre>
              </div>
            </div>
          </div>

          <div className="modal-footer border-top border-secondary border-opacity-25 px-4 py-3 d-flex flex-column flex-sm-row gap-2">
            <button
              type="button"
              onClick={onViewAppointments}
              className="btn btn-catrin-gold flex-fill py-2 d-inline-flex align-items-center justify-content-center gap-2"
            >
              <CalendarCheck2 size={16} />
              {t(language, 'Ver mis citas', 'View Appointments')}
            </button>
            <a
              href={BarbershopCatalog.INSTAGRAM_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="btn btn-outline-secondary flex-fill py-2 d-inline-flex align-items-center justify-content-center gap-2 rounded-3"
              style={{ color: '#faf7f0', borderColor: 'rgba(201, 166, 84, 0.4)' }}
            >
              <ExternalLink size={16} style={{ color: '#dfbe76' }} />
              {t(language, 'Abrir Instagram', 'Open Instagram')}
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}
