import { useState } from 'react';
import {
  CalendarCheck2,
  ChevronDown,
  ChevronUp,
  Copy,
  Database,
  ExternalLink,
  Instagram,
  QrCode,
  RefreshCw,
  Server,
  Trash2,
  Video,
  XCircle,
} from 'lucide-react';
import { PhoneWidget } from '../components/PhoneWidget';
import { QrPassCard } from '../components/QrCodeCanvas';
import { VideoPlayerCard } from '../components/VideoPlayerCard';
import { BarbershopCatalog, DateUtils, formatInstagramSummary } from '../data/catalog';
import { AppStrings, t } from '../data/localization';
import { LocalBookingsStore } from '../data/storage';
import { buildAudioDataUri, buildVideoDataUri } from '../hooks/useVoiceMessenger';
import type { AiHistoryRecord, AppLanguage, Booking } from '../types';

interface AppointmentsScreenProps {
  language: AppLanguage;
  bookings: Booking[];
  aiHistory: AiHistoryRecord[];
  onCancelBooking: (booking: Booking) => Promise<void>;
  onSyncPendingToServer: (booking: Booking) => Promise<boolean>;
  onClearAiHistory: () => void;
  onGoToBooking: () => void;
  onCopyText: (text: string, label?: string) => void;
}

export function AppointmentsScreen({
  language,
  bookings,
  aiHistory,
  onCancelBooking,
  onSyncPendingToServer,
  onClearAiHistory,
  onGoToBooking,
  onCopyText,
}: AppointmentsScreenProps) {
  const [expandedQrId, setExpandedQrId] = useState<string | null>(null);
  const [confirmCancelId, setConfirmCancelId] = useState<string | null>(null);
  const [cancellingId, setCancellingId] = useState<string | null>(null);

  const [serverPanelOpen, setServerPanelOpen] = useState(false);
  const [serverStatus, setServerStatus] = useState<string | null>(null);
  const [isCheckingServer, setIsCheckingServer] = useState(false);

  const [cachePanelOpen, setCachePanelOpen] = useState(false);

  const checkServerHealth = async () => {
    setIsCheckingServer(true);
    try {
      const res = await fetch('/api/health');
      const data = (await res.json()) as { ok?: boolean; service?: string; uptime?: number };
      if (res.ok && data.ok) {
        setServerStatus(
          t(
            language,
            `Servidor activo (${data.service}) · tiempo en línea ${data.uptime ?? 0}s`,
            `Server online (${data.service}) · uptime ${data.uptime ?? 0}s`
          )
        );
      } else {
        setServerStatus(
          t(language, 'Respuesta inesperada del servidor.', 'Unexpected server response.')
        );
      }
    } catch {
      setServerStatus(
        t(language, 'No se pudo contactar /api/health.', 'Could not reach /api/health.')
      );
    } finally {
      setIsCheckingServer(false);
    }
  };

  const handleConfirmCancel = async (booking: Booking) => {
    setCancellingId(booking.id);
    try {
      await onCancelBooking(booking);
      setConfirmCancelId(null);
    } finally {
      setCancellingId(null);
    }
  };

  const pendingBookings = bookings.filter((b) => b.status === 'pending');

  return (
    <div className="catrin-bs-page container-fluid px-0 pb-4" data-bs-theme="dark">
      {/* Header */}
      <div className="d-flex flex-column flex-sm-row justify-content-between align-items-sm-end gap-3 border-bottom border-secondary border-opacity-25 pb-4 mb-4">
        <div>
          <span className="catrin-eyebrow">
            {t(language, 'Mis citas y pases QR', 'Appointments & QR Passes')}
          </span>
          <h1 className="font-display fs-2 mb-1 mt-1" style={{ color: '#faf7f0' }}>
            {t(language, 'Historial de reservas', 'Your Booking Passes')}
          </h1>
          <p className="small mb-0" style={{ color: '#969084' }}>
            {t(
              language,
              'Muestra tu pase QR al llegar o cancela con al menos 3 horas de anticipación.',
              'Present your QR pass on arrival or cancel at least 3 hours in advance.'
            )}
          </p>
        </div>

        <button
          type="button"
          onClick={onGoToBooking}
          className="btn btn-catrin-gold d-inline-flex align-items-center justify-content-center gap-2 px-3 py-2 small"
        >
          <CalendarCheck2 size={16} />
          {t(language, 'Agendar nueva cita', 'Book another cut')}
        </button>
      </div>

      {/* Bookings List */}
      {bookings.length === 0 ? (
        <div className="card catrin-bs-card mb-4">
          <div className="card-body p-5 text-center">
            <QrCode size={40} className="mb-3" style={{ color: '#dfbe76', opacity: 0.85 }} />
            <h2 className="font-display fs-4" style={{ color: '#faf7f0' }}>
              {t(language, 'Aún no tienes citas registradas', 'No appointments yet')}
            </h2>
            <p className="small mx-auto mb-4" style={{ maxWidth: 420, color: '#969084' }}>
              {t(
                language,
                'Cuando reserves un corte o arreglo de barba, aparecerá aquí junto con tu código QR de check-in.',
                'Once you book a haircut or beard trim, it will appear here with your check-in QR pass.'
              )}
            </p>
            <button
              type="button"
              onClick={onGoToBooking}
              className="btn btn-catrin-gold px-4 py-2 small"
            >
              {t(language, 'Reservar ahora', 'Book now')}
            </button>
          </div>
        </div>
      ) : (
        <div className="d-flex flex-column gap-3 mb-4">
          {bookings.map((booking) => {
            const isPending = booking.status === 'pending';
            const showQr = expandedQrId === booking.id;
            const summaryText = formatInstagramSummary(booking);
            const qrPayload = `catrin://checkin?folio=${encodeURIComponent(
              booking.id
            )}&service=${encodeURIComponent(booking.serviceName)}&barber=${encodeURIComponent(
              booking.barber
            )}&date=${encodeURIComponent(booking.date)}&time=${encodeURIComponent(booking.time)}`;

            return (
              <div key={booking.id} className="card catrin-bs-card">
                <div className="card-body p-4">
                  <div className="row g-3 align-items-start justify-content-between">
                    <div className="col-12 col-sm-8">
                      <div className="d-flex flex-wrap align-items-center gap-2 mb-2">
                        <span
                          className="badge text-uppercase px-2 py-1"
                          style={{
                            letterSpacing: '0.08em',
                            backgroundColor: isPending
                              ? 'rgba(107, 191, 142, 0.14)'
                              : 'rgba(224, 115, 123, 0.14)',
                            border: isPending
                              ? '1px solid rgba(107, 191, 142, 0.45)'
                              : '1px solid rgba(224, 115, 123, 0.45)',
                            color: isPending ? '#6bbf8e' : '#e0737b',
                          }}
                        >
                          {isPending
                            ? t(language, 'Pendiente', 'Pending')
                            : t(language, 'Cancelada', 'Cancelled')}
                        </span>
                        <span className="font-mono small tabular-nums" style={{ color: '#969084' }}>
                          {booking.id}
                        </span>
                      </div>

                      <h3 className="font-display fs-4 mb-1" style={{ color: '#faf7f0' }}>
                        {AppStrings.serviceDisplayName(language, booking.serviceName)}
                      </h3>

                      <div className="d-flex flex-wrap align-items-center gap-2 small tabular-nums" style={{ color: '#d6d1c7' }}>
                        <span>{DateUtils.formatShortDate(booking.date, language)}</span>
                        <span style={{ color: '#969084' }}>·</span>
                        <span className="font-mono fw-semibold" style={{ color: '#f3e3b8' }}>
                          {booking.time}
                        </span>
                        <span style={{ color: '#969084' }}>·</span>
                        <span>
                          {booking.anyBarber
                            ? `${t(language, 'Barbero asignado', 'Assigned')}: ${booking.barber}`
                            : `${t(language, 'Barbero', 'Barber')}: ${booking.barber}`}
                        </span>
                      </div>

                      {booking.clientPhone && (
                        <div className="mt-2">
                          <PhoneWidget
                            phone={booking.clientPhone}
                            language={language}
                            onCopyText={onCopyText}
                            compact
                            showNumber
                          />
                        </div>
                      )}

                      {booking.notes && (
                        <p className="small fst-italic mt-2 mb-0" style={{ color: '#969084' }}>
                          “{booking.notes}”
                        </p>
                      )}
                    </div>

                    <div className="col-12 col-sm-4 text-sm-end">
                      <div className="d-inline-flex align-items-center gap-2">
                        <span className="font-display fs-3 tabular-nums" style={{ color: '#f3e3b8' }}>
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
                      <div className="small tabular-nums" style={{ color: '#969084' }}>
                        {booking.duration}
                      </div>
                    </div>
                  </div>

                  {/* Bootstrap Action Buttons */}
                  <div className="d-flex flex-wrap align-items-center gap-2 border-top border-secondary border-opacity-25 pt-3 mt-3">
                    <button
                      type="button"
                      onClick={() => setExpandedQrId(showQr ? null : booking.id)}
                      className="btn btn-sm d-inline-flex align-items-center gap-1 rounded-3 px-3 py-2 fw-semibold"
                      style={{
                        backgroundColor: '#09090b',
                        borderColor: 'rgba(201, 166, 84, 0.4)',
                        color: '#f3e3b8',
                      }}
                    >
                      <QrCode size={14} />
                      {showQr
                        ? t(language, 'Ocultar QR', 'Hide QR Pass')
                        : t(language, 'Ver QR Pass', 'Show QR Pass')}
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        onCopyText(
                          summaryText,
                          t(language, 'Resumen copiado', 'Booking summary copied')
                        )
                      }
                      className="btn btn-sm btn-catrin-option d-inline-flex align-items-center gap-1 px-3 py-2"
                    >
                      <Copy size={14} />
                      {t(language, 'Copiar resumen IG', 'Copy IG Summary')}
                    </button>

                    <a
                      href={BarbershopCatalog.INSTAGRAM_URL}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="btn btn-sm btn-catrin-option d-inline-flex align-items-center gap-1 px-3 py-2 text-decoration-none"
                    >
                      <Instagram size={14} style={{ color: '#dfbe76' }} />
                      Instagram
                      <ExternalLink size={12} style={{ opacity: 0.7 }} />
                    </a>

                    {isPending && (
                      <button
                        type="button"
                        onClick={() =>
                          setConfirmCancelId(confirmCancelId === booking.id ? null : booking.id)
                        }
                        className="btn btn-sm ms-auto d-inline-flex align-items-center gap-1 rounded-3 px-3 py-2 fw-semibold"
                        style={{
                          backgroundColor: 'rgba(224, 115, 123, 0.12)',
                          borderColor: 'rgba(224, 115, 123, 0.4)',
                          color: '#e0737b',
                        }}
                      >
                        <XCircle size={14} />
                        {t(language, 'Cancelar cita', 'Cancel')}
                      </button>
                    )}
                  </div>

                  {/* Inline Bootstrap Cancel Alert */}
                  {confirmCancelId === booking.id && isPending && (
                    <div
                      className="alert alert-danger d-flex flex-wrap align-items-center justify-content-between gap-2 small mt-3 mb-0 rounded-4"
                      role="alert"
                      style={{
                        backgroundColor: 'rgba(224, 115, 123, 0.12)',
                        borderColor: 'rgba(224, 115, 123, 0.45)',
                        color: '#faf7f0',
                      }}
                    >
                      <span>
                        {t(
                          language,
                          '¿Confirmas cancelar esta cita? El horario volverá a quedar libre.',
                          'Confirm cancelling this appointment? The time slot will be released.'
                        )}
                      </span>
                      <div className="d-flex align-items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setConfirmCancelId(null)}
                          className="btn btn-sm btn-outline-secondary rounded-3 px-3"
                        >
                          {t(language, 'Mantener', 'Keep')}
                        </button>
                        <button
                          type="button"
                          disabled={cancellingId === booking.id}
                          onClick={() => void handleConfirmCancel(booking)}
                          className="btn btn-sm btn-danger rounded-3 px-3 fw-semibold"
                        >
                          {cancellingId === booking.id
                            ? t(language, 'Cancelando...', 'Cancelling...')
                            : t(language, 'Sí, cancelar', 'Yes, cancel')}
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Expandable QR Pass */}
                  {showQr && (
                    <div className="mt-3">
                      <QrPassCard
                        payload={qrPayload}
                        title={t(language, 'Pase de Entrada Catrin', 'Catrin Check-In Pass')}
                        subtitle={t(
                          language,
                          'Presenta este QR al barbero al llegar para registrar tu cita.',
                          'Show this QR pass to your barber on arrival for check-in.'
                        )}
                        folio={booking.id}
                      />
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Expandable Companion REST API & JSON Export */}
      <section className="card catrin-bs-card mb-3">
        <button
          type="button"
          onClick={() => setServerPanelOpen((v) => !v)}
          className="btn w-100 d-flex align-items-center justify-content-between p-4 text-start border-0"
        >
          <div className="d-flex align-items-center gap-3">
            <Server size={20} style={{ color: '#dfbe76' }} />
            <div>
              <h2 className="font-display fs-5 mb-0" style={{ color: '#faf7f0' }}>
                {t(language, 'Sincronización API y Exportación JSON', 'API Sync & JSON Export')}
              </h2>
              <p className="small mb-0" style={{ color: '#969084' }}>
                {t(
                  language,
                  'Verifica el servidor Express, sincroniza reservas o copia bookings.json.',
                  'Check the Express backend, sync pending bookings, or copy bookings.json.'
                )}
              </p>
            </div>
          </div>
          {serverPanelOpen ? (
            <ChevronUp size={16} style={{ color: '#969084' }} />
          ) : (
            <ChevronDown size={16} style={{ color: '#969084' }} />
          )}
        </button>

        {serverPanelOpen && (
          <div className="card-body border-top border-secondary border-opacity-25 p-4 small">
            <div className="d-flex flex-wrap gap-2">
              <button
                type="button"
                onClick={checkServerHealth}
                disabled={isCheckingServer}
                className="btn btn-sm d-inline-flex align-items-center gap-2 rounded-3 px-3 py-2 fw-semibold"
                style={{
                  backgroundColor: '#09090b',
                  borderColor: 'rgba(201, 166, 84, 0.4)',
                  color: '#f3e3b8',
                }}
              >
                <RefreshCw size={14} className={isCheckingServer ? 'animate-spin' : ''} />
                {t(language, 'Probar /api/health', 'Check /api/health')}
              </button>

              {pendingBookings.length > 0 && (
                <button
                  type="button"
                  onClick={async () => {
                    let synced = 0;
                    for (const b of pendingBookings) {
                      if (await onSyncPendingToServer(b)) synced++;
                    }
                    setServerStatus(
                      t(
                        language,
                        `${synced} de ${pendingBookings.length} citas sincronizadas con /api/bookings.`,
                        `${synced} of ${pendingBookings.length} bookings synced with /api/bookings.`
                      )
                    );
                  }}
                  className="btn btn-sm btn-catrin-option px-3 py-2 fw-semibold"
                >
                  {t(language, 'Sincronizar pendientes', 'Sync pending')} ({pendingBookings.length})
                </button>
              )}

              <button
                type="button"
                onClick={() =>
                  onCopyText(
                    LocalBookingsStore.exportCompanionJson(bookings),
                    t(language, 'JSON bookings.json copiado', 'bookings.json copied')
                  )
                }
                className="btn btn-sm btn-catrin-option d-inline-flex align-items-center gap-2 px-3 py-2 fw-semibold"
              >
                <Copy size={14} />
                {t(language, 'Copiar bookings.json', 'Copy bookings.json')}
              </button>
            </div>

            {serverStatus && (
              <div
                className="alert mt-3 mb-0 py-2 px-3 rounded-3 small"
                style={{
                  backgroundColor: '#09090b',
                  borderColor: 'rgba(201, 166, 84, 0.3)',
                  color: '#d6d1c7',
                }}
              >
                {serverStatus}
              </div>
            )}
          </div>
        )}
      </section>

      {/* Expandable Local Cache & Chat History */}
      <section className="card catrin-bs-card">
        <button
          type="button"
          onClick={() => setCachePanelOpen((v) => !v)}
          className="btn w-100 d-flex align-items-center justify-content-between p-4 text-start border-0"
        >
          <div className="d-flex align-items-center gap-3">
            <Database size={20} style={{ color: '#dfbe76' }} />
            <div>
              <h2 className="font-display fs-5 mb-0" style={{ color: '#faf7f0' }}>
                {t(language, 'Historial de Chat y Caché Local', 'Chat History & Local Cache')}
              </h2>
              <p className="small mb-0 tabular-nums" style={{ color: '#969084' }}>
                {bookings.length} {t(language, 'citas locales', 'cached bookings')} · {aiHistory.length}{' '}
                {t(language, 'notas guardadas', 'saved notes')}
              </p>
            </div>
          </div>
          {cachePanelOpen ? (
            <ChevronUp size={16} style={{ color: '#969084' }} />
          ) : (
            <ChevronDown size={16} style={{ color: '#969084' }} />
          )}
        </button>

        {cachePanelOpen && (
          <div className="card-body border-top border-secondary border-opacity-25 p-4 small">
            <div className="d-flex align-items-center justify-content-between mb-3">
              <span className="text-uppercase fw-semibold" style={{ fontSize: '0.7rem', color: '#969084' }}>
                {t(language, 'Últimos mensajes de voz y video', 'Recent Voice & Video Notes')}
              </span>
              {aiHistory.length > 0 && (
                <button
                  type="button"
                  onClick={onClearAiHistory}
                  className="btn btn-sm d-inline-flex align-items-center gap-1 rounded-3 px-2 py-1"
                  style={{
                    backgroundColor: 'rgba(224, 115, 123, 0.12)',
                    borderColor: 'rgba(224, 115, 123, 0.4)',
                    color: '#e0737b',
                  }}
                >
                  <Trash2 size={12} />
                  {t(language, 'Limpiar historial', 'Clear history')}
                </button>
              )}
            </div>

            {aiHistory.length === 0 ? (
              <p className="mb-0" style={{ color: '#969084' }}>
                {t(
                  language,
                  'Aún no hay mensajes de voz o video guardados en caché local.',
                  'No saved voice or video messages in local cache yet.'
                )}
              </p>
            ) : (
              <div className="list-group gap-2 overflow-auto" style={{ maxHeight: 420 }}>
                {aiHistory.map((item) => {
                  const videoSrc =
                    item.videoBase64
                      ? buildVideoDataUri(item.videoBase64, item.videoMimeType)
                      : undefined;
                  const audioSrc =
                    !videoSrc && item.audioBase64
                      ? buildAudioDataUri(item.audioBase64, item.mimeType)
                      : undefined;

                  return (
                    <div
                      key={item.id}
                      className="list-group-item rounded-4 p-3 text-start border"
                    >
                      <div
                        className="d-flex align-items-center justify-content-between mb-1"
                        style={{ fontSize: '0.72rem', color: '#969084' }}
                      >
                        <span
                          className="d-inline-flex align-items-center gap-1 fw-semibold"
                          style={{ color: '#dfbe76' }}
                        >
                          <Video size={12} />
                          {item.kind} · {item.modelId}
                        </span>
                        <div className="d-flex align-items-center gap-2">
                          <span className="tabular-nums">
                            {new Date(item.createdAt).toLocaleDateString()}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              onCopyText(
                                item.response,
                                t(language, 'Respuesta copiada', 'Response copied')
                              )
                            }
                            title={t(language, 'Copiar texto', 'Copy text')}
                            className="btn btn-sm p-1 border-0"
                            style={{ color: '#969084' }}
                          >
                            <Copy size={12} />
                          </button>
                        </div>
                      </div>
                      <div className="fw-semibold mb-1" style={{ color: '#faf7f0' }}>
                        {item.prompt}
                      </div>
                      {videoSrc && (
                        <div className="my-2">
                          <VideoPlayerCard
                            src={videoSrc}
                            language={language}
                            compact
                            title={item.prompt}
                            durationSec={item.videoDurationSec}
                            downloadName={`catrin-${item.id}.webm`}
                          />
                        </div>
                      )}
                      {audioSrc && (
                        <div className="my-2">
                          <audio
                            controls
                            preload="metadata"
                            src={audioSrc}
                            className="w-100"
                            style={{ height: 36 }}
                          />
                        </div>
                      )}
                      <p className="mb-0 small text-truncate" style={{ color: '#d6d1c7' }}>
                        {item.response}
                      </p>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
