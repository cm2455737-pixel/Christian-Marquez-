import { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  Calendar,
  Camera,
  ChevronDown,
  ChevronUp,
  Film,
  Play,
  Scissors,
  Star,
  Upload,
  Video,
  X,
  ZoomIn,
} from 'lucide-react';
import { VideoPlayerCard } from '../components/VideoPlayerCard';
import { BarbershopCatalog } from '../data/catalog';
import { AppStrings, t } from '../data/localization';
import { buildVideoDataUri } from '../hooks/useVoiceMessenger';
import type {
  AiHistoryRecord,
  AppLanguage,
  CompletedHaircutPhoto,
  GalleryWork,
} from '../types';

interface StudioScreenProps {
  language: AppLanguage;
  initialTab?: 'barbers' | 'gallery' | 'video';
  savedVideos?: AiHistoryRecord[];
  onOpenVideoChat?: () => void;
  onSelectBarberAndBook: (barberName: string) => void;
  onSelectServiceAndBook?: (serviceName: string, barberName?: string) => void;
  onGoToBooking: () => void;
}

export function StudioScreen({
  language,
  initialTab = 'barbers',
  savedVideos = [],
  onOpenVideoChat,
  onSelectBarberAndBook,
  onSelectServiceAndBook,
  onGoToBooking,
}: StudioScreenProps) {
  const [activeTab, setActiveTab] = useState<'barbers' | 'gallery' | 'video'>(initialTab);
  const [expandedBarber, setExpandedBarber] = useState<string | null>('Catrin');
  const [lightboxWork, setLightboxWork] = useState<GalleryWork | null>(null);
  const [selectedServiceFilter, setSelectedServiceFilter] = useState<string>('ALL');
  const [tappedCutId, setTappedCutId] = useState<string | null>(null);
  const [activeCutModal, setActiveCutModal] = useState<CompletedHaircutPhoto | null>(null);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});
  const [localVideo, setLocalVideo] = useState<{ url: string; name: string } | null>(null);
  const [selectedSavedId, setSelectedSavedId] = useState<string | null>(null);
  const localVideoInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    if (!activeCutModal && !lightboxWork) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setActiveCutModal(null);
        setLightboxWork(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [activeCutModal, lightboxWork]);

  useEffect(() => {
    return () => {
      if (localVideo?.url) {
        URL.revokeObjectURL(localVideo.url);
      }
    };
  }, [localVideo]);

  const handleLoadLocalVideo = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (localVideo?.url) {
      URL.revokeObjectURL(localVideo.url);
    }
    const url = URL.createObjectURL(file);
    setLocalVideo({ url, name: file.name });
    setSelectedSavedId(null);
  };

  const handleTapHaircutPhoto = (cut: CompletedHaircutPhoto) => {
    setTappedCutId(cut.id);
    setActiveCutModal(cut);
  };

  const handleBookFromCut = (cut: CompletedHaircutPhoto) => {
    setActiveCutModal(null);
    if (onSelectServiceAndBook) {
      onSelectServiceAndBook(cut.serviceName, cut.barberName);
    } else {
      onSelectBarberAndBook(cut.barberName);
    }
  };

  const markImageFailed = (id: string) => {
    setFailedImages((prev) => ({ ...prev, [id]: true }));
  };

  const filteredCompletedHaircuts =
    selectedServiceFilter === 'ALL'
      ? BarbershopCatalog.completedHaircuts
      : BarbershopCatalog.completedHaircuts.filter(
          (item) => item.serviceName === selectedServiceFilter
        );

  const activeSavedVideo =
    savedVideos.find((v) => v.id === selectedSavedId) ?? savedVideos[0] ?? null;
  const activeSavedSrc = activeSavedVideo?.videoBase64
    ? buildVideoDataUri(activeSavedVideo.videoBase64, activeSavedVideo.videoMimeType)
    : undefined;

  const renderCompletedHaircutsGallery = () => (
    <section className="space-y-5" aria-labelledby="completed-haircuts-heading">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <span className="text-[11px] font-semibold uppercase tracking-[0.18em] text-catrin-gold-bright">
            {t(language, 'Cortes realizados', 'Completed Haircuts')}
          </span>
          <h2
            id="completed-haircuts-heading"
            className="mt-1 font-display text-2xl text-catrin-cream sm:text-3xl"
          >
            {t(language, 'Galería de Trabajos Terminados', 'Finished Cuts & Style Gallery')}
          </h2>
          <p className="mt-1 text-sm text-catrin-muted">
            {t(
              language,
              'Toca cualquier fotografía para descubrir el nombre exacto del servicio, su duración y reservarlo al instante.',
              'Tap any photograph to reveal the specific service name, duration, and book the exact look.'
            )}
          </p>
        </div>

        {/* Interactive service filter buttons */}
        <div
          className="flex flex-wrap items-center gap-1.5 rounded-xl border border-white/10 bg-catrin-panel p-1 text-xs"
          role="tablist"
          aria-label={t(language, 'Filtrar por servicio', 'Filter by service')}
        >
          <button
            type="button"
            onClick={() => setSelectedServiceFilter('ALL')}
            className={`whitespace-nowrap shrink-0 rounded-lg px-3 py-1.5 font-semibold transition ${
              selectedServiceFilter === 'ALL'
                ? 'bg-catrin-gold/25 text-catrin-gold-light'
                : 'text-catrin-muted hover:text-catrin-cream'
            }`}
          >
            {t(language, 'Todos', 'All')} ({BarbershopCatalog.completedHaircuts.length})
          </button>
          {BarbershopCatalog.services.map((svc) => (
            <button
              key={svc.name}
              type="button"
              onClick={() => setSelectedServiceFilter(svc.name)}
              className={`whitespace-nowrap shrink-0 rounded-lg px-3 py-1.5 font-semibold transition ${
                selectedServiceFilter === svc.name
                  ? 'bg-catrin-gold/25 text-catrin-gold-light'
                  : 'text-catrin-muted hover:text-catrin-cream'
              }`}
            >
              {AppStrings.serviceDisplayName(language, svc.name)}
            </button>
          ))}
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {filteredCompletedHaircuts.map((cut) => {
          const isTapped = tappedCutId === cut.id;
          const serviceInfo = BarbershopCatalog.serviceByName(cut.serviceName);
          const localizedServiceName = AppStrings.serviceDisplayName(language, cut.serviceName);
          const lookTitle = language === 'ES' ? cut.lookTitleEs : cut.lookTitleEn;
          const hasFailed = Boolean(failedImages[cut.id]);

          return (
            <div
              key={cut.id}
              className={`group flex flex-col overflow-hidden rounded-2xl border bg-catrin-panel transition duration-200 ${
                isTapped
                  ? 'border-catrin-gold/70 shadow-lg shadow-catrin-gold/10'
                  : 'border-white/10 hover:border-catrin-gold/40'
              }`}
            >
              <button
                type="button"
                onClick={() => handleTapHaircutPhoto(cut)}
                aria-label={t(
                  language,
                  `Ver servicio de ${lookTitle}`,
                  `View service for ${lookTitle}`
                )}
                className="relative aspect-[4/3] w-full overflow-hidden bg-catrin-ink text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-catrin-gold"
              >
                {hasFailed ? (
                  <div className="flex h-full w-full flex-col items-center justify-center gap-2 bg-gradient-to-br from-catrin-elevated to-catrin-ink p-4 text-center">
                    <Scissors className="h-6 w-6 text-catrin-gold-bright" />
                    <span className="font-display text-sm text-catrin-cream">{lookTitle}</span>
                  </div>
                ) : (
                  <img
                    src={cut.imageUrl}
                    alt={`${lookTitle} — ${localizedServiceName}`}
                    referrerPolicy="no-referrer"
                    onError={() => markImageFailed(cut.id)}
                    className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.03]"
                  />
                )}
                <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/80 via-black/25 to-transparent" />

                <span className="absolute right-2.5 top-2.5 inline-flex h-8 w-8 items-center justify-center rounded-lg border border-white/20 bg-catrin-ink/80 text-catrin-cream opacity-85 transition group-hover:border-catrin-gold/50 group-hover:opacity-100">
                  <ZoomIn className="h-3.5 w-3.5" />
                </span>

                <div className="absolute inset-x-0 bottom-0 p-3">
                  <div className="font-display text-base leading-snug text-catrin-cream">
                    {lookTitle}
                  </div>
                  <div className="mt-1 flex items-center gap-1.5 text-[11px] text-catrin-warm">
                    <Camera className="h-3 w-3 text-catrin-gold-bright" />
                    <span>
                      {isTapped
                        ? localizedServiceName
                        : t(language, 'Toca para ver el servicio', 'Tap to see service')}
                    </span>
                  </div>
                </div>
              </button>

              {/* Inline revealed service panel after tap */}
              {isTapped ? (
                <div className="flex flex-1 flex-col justify-between gap-3 border-t border-catrin-gold/25 bg-catrin-elevated/70 p-3.5">
                  <div>
                    <div className="text-[10px] font-semibold uppercase tracking-[0.16em] text-catrin-gold-bright">
                      {t(language, 'Servicio seleccionado', 'Service Revealed')}
                    </div>
                    <div className="mt-0.5 font-display text-base text-catrin-cream">
                      {localizedServiceName}
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-catrin-muted tabular-nums">
                      {serviceInfo && <span>${serviceInfo.priceMxn} MXN</span>}
                      {serviceInfo && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>{serviceInfo.durationLabel}</span>
                        </>
                      )}
                      <span aria-hidden="true">·</span>
                      <span>{cut.barberName}</span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleBookFromCut(cut)}
                    className="catrin-gold-btn inline-flex w-full items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-2 text-xs font-semibold"
                  >
                    <Scissors className="h-3.5 w-3.5" />
                    <span>{t(language, 'Reservar este servicio', 'Book this service')}</span>
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => handleTapHaircutPhoto(cut)}
                  className="flex items-center justify-between border-t border-white/10 px-3.5 py-2.5 text-left text-xs text-catrin-muted transition hover:text-catrin-gold-light"
                >
                  <span>{t(language, `Barbero: ${cut.barberName}`, `Barber: ${cut.barberName}`)}</span>
                  <span className="font-medium text-catrin-gold-bright">
                    {t(language, 'Ver servicio', 'See service')}
                  </span>
                </button>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );

  return (
    <div className="space-y-8 pb-8">
      {/* Header + Tabs */}
      <div className="flex flex-col justify-between gap-4 border-b border-white/10 pb-5 sm:flex-row sm:items-end">
        <div>
          <span className="text-[11px] font-semibold uppercase tracking-[0.18em] text-catrin-gold-bright">
            {t(language, 'Estudio y Oficio', 'Craft & Studio')}
          </span>
          <h1 className="mt-1 font-display text-3xl text-catrin-cream">
            {t(language, 'Barberos, Galería y Reseñas', 'Team, Gallery & Reviews')}
          </h1>
          <p className="mt-1 text-sm text-catrin-muted">
            {t(
              language,
              `Conoce a nuestros ${BarbershopCatalog.barbers.length} barberos especialistas, explora cortes terminados y recorre el estudio en Puerto Peñasco.`,
              `Meet our ${BarbershopCatalog.barbers.length} specialist barbers, browse completed haircuts, and explore our Puerto Peñasco studio.`
            )}
          </p>
        </div>

        <div className="inline-flex flex-wrap rounded-xl border border-white/15 bg-catrin-panel p-1 text-xs font-semibold">
          <button
            type="button"
            onClick={() => setActiveTab('barbers')}
            className={`whitespace-nowrap shrink-0 rounded-lg px-4 py-2 transition ${
              activeTab === 'barbers'
                ? 'bg-catrin-gold/25 text-catrin-gold-light'
                : 'text-catrin-muted hover:text-catrin-cream'
            }`}
          >
            {t(
              language,
              `Barberos (${BarbershopCatalog.barbers.length})`,
              `Barbers (${BarbershopCatalog.barbers.length})`
            )}
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('gallery')}
            className={`whitespace-nowrap shrink-0 rounded-lg px-4 py-2 transition ${
              activeTab === 'gallery'
                ? 'bg-catrin-gold/25 text-catrin-gold-light'
                : 'text-catrin-muted hover:text-catrin-cream'
            }`}
          >
            {t(language, 'Galería y Opiniones', 'Gallery & Reviews')}
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('video')}
            className={`inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg px-4 py-2 transition ${
              activeTab === 'video'
                ? 'bg-catrin-gold/25 text-catrin-gold-light'
                : 'text-catrin-muted hover:text-catrin-cream'
            }`}
          >
            <Film className="h-3.5 w-3.5" />
            <span>{t(language, 'Reproducción Video', 'Video Playback')}</span>
          </button>
        </div>
      </div>

      {/* Barbers Tab + Completed Haircuts Showcase */}
      {activeTab === 'barbers' && (
        <div className="space-y-12">
          <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
            {BarbershopCatalog.barbers.map((barber) => {
              const expanded = expandedBarber === barber.name;
              return (
                <div
                  key={barber.name}
                  className="flex flex-col justify-between rounded-3xl border border-white/10 bg-catrin-panel p-5 transition hover:border-catrin-gold/35"
                >
                  <div>
                    <div className="flex items-center gap-4">
                      {barber.imageUrl ? (
                        <div className="relative h-16 w-16 shrink-0 overflow-hidden rounded-2xl border border-catrin-gold/35 bg-catrin-elevated">
                          <img
                            src={barber.imageUrl}
                            alt={`${barber.name} — ${AppStrings.barberRole(language, barber.name)}`}
                            referrerPolicy="no-referrer"
                            className="h-full w-full object-cover"
                            onError={(e) => {
                              e.currentTarget.style.display = 'none';
                            }}
                          />
                        </div>
                      ) : (
                        <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl border border-catrin-gold/35 bg-catrin-elevated font-display text-xl font-semibold text-catrin-gold-light">
                          {barber.initials}
                        </div>
                      )}
                      <div>
                        <h2 className="font-display text-xl text-catrin-cream">{barber.name}</h2>
                        <p className="text-xs font-medium text-catrin-gold-bright">
                          {AppStrings.barberRole(language, barber.name)}
                        </p>
                        <span className="mt-1 inline-block text-[11px] text-catrin-muted tabular-nums">
                          {barber.experience} · {barber.schedule}
                        </span>
                      </div>
                    </div>

                    <p className="mt-4 text-sm leading-relaxed text-catrin-warm">
                      {AppStrings.barberBio(language, barber.name)}
                    </p>

                    <button
                      type="button"
                      onClick={() => setExpandedBarber(expanded ? null : barber.name)}
                      className="mt-3 inline-flex items-center gap-1 text-xs font-medium text-catrin-muted hover:text-catrin-gold-light"
                    >
                      {expanded ? (
                        <ChevronUp className="h-3.5 w-3.5" />
                      ) : (
                        <ChevronDown className="h-3.5 w-3.5" />
                      )}
                      {expanded
                        ? t(language, 'Ocultar ficha', 'Hide profile specs')
                        : t(language, 'Ver especialidad y horario', 'View specialty & hours')}
                    </button>

                    {expanded && (
                      <div className="mt-3 grid grid-cols-2 gap-2 rounded-2xl border border-white/10 bg-catrin-ink p-3 text-xs">
                        <div>
                          <span className="block text-[10px] uppercase tracking-wider text-catrin-muted">
                            {t(language, 'Especialidad', 'Specialty')}
                          </span>
                          <span className="font-medium text-catrin-cream">{barber.specialty}</span>
                        </div>
                        <div>
                          <span className="block text-[10px] uppercase tracking-wider text-catrin-muted">
                            {t(language, 'Experiencia', 'Experience')}
                          </span>
                          <span className="font-medium text-catrin-cream tabular-nums">
                            {barber.experience}
                          </span>
                        </div>
                        <div className="col-span-2 border-t border-white/10 pt-2">
                          <span className="inline-flex items-center gap-1.5 text-catrin-warm">
                            <Calendar className="h-3.5 w-3.5 text-catrin-gold-bright" />
                            {barber.schedule} · 09:15 – 20:00
                          </span>
                        </div>
                      </div>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => onSelectBarberAndBook(barber.name)}
                    className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-xl border border-catrin-gold/40 bg-catrin-ink py-2.5 text-xs font-semibold text-catrin-gold-light transition hover:bg-catrin-gold/15"
                  >
                    <Scissors className="h-3.5 w-3.5" />
                    {t(language, `Reservar con ${barber.name}`, `Book with ${barber.name}`)}
                  </button>
                </div>
              );
            })}
          </div>

          <div className="border-t border-white/10 pt-10">{renderCompletedHaircutsGallery()}</div>
        </div>
      )}

      {/* Gallery & Reviews Tab */}
      {activeTab === 'gallery' && (
        <div className="space-y-12">
          {renderCompletedHaircutsGallery()}

          <div className="space-y-4 border-t border-white/10 pt-8">
            <div>
              <span className="text-[11px] font-semibold uppercase tracking-[0.18em] text-catrin-gold-bright">
                {t(language, 'El Estudio', 'The Space')}
              </span>
              <h2 className="mt-1 font-display text-2xl text-catrin-cream">
                {t(language, 'Ambiente e Instalaciones', 'Studio & Facilities')}
              </h2>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              {BarbershopCatalog.galleryWorks.map((work) => (
                <button
                  key={work.title}
                  type="button"
                  onClick={() => setLightboxWork(work)}
                  className="group relative overflow-hidden rounded-3xl border border-white/10 bg-catrin-panel text-left transition hover:border-catrin-gold/45"
                >
                  <div className="relative h-64 w-full overflow-hidden">
                    <img
                      src={work.imageUrl}
                      alt={work.title}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-catrin-ink via-catrin-ink/25 to-transparent" />
                    <span className="absolute right-3 top-3 rounded-xl border border-white/20 bg-catrin-ink/80 p-2 text-catrin-cream opacity-80 transition group-hover:opacity-100">
                      <ZoomIn className="h-4 w-4" />
                    </span>
                  </div>
                  <div className="p-4">
                    <h3 className="font-display text-lg text-catrin-cream">{work.title}</h3>
                    <p className="mt-1 text-xs text-catrin-muted">{work.subtitle}</p>
                  </div>
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-4 border-t border-white/10 pt-8">
            <div className="flex items-end justify-between">
              <div>
                <span className="text-[11px] font-semibold uppercase tracking-[0.18em] text-catrin-gold-bright">
                  {t(language, 'Opiniones reales', 'Client Reviews')}
                </span>
                <h2 className="font-display text-2xl text-catrin-cream">
                  {BarbershopCatalog.flagshipLocations[0].ratingLabel} · Puerto Peñasco
                </h2>
              </div>
              <button
                type="button"
                onClick={onGoToBooking}
                className="catrin-gold-btn inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl px-4 py-2 text-xs font-semibold"
              >
                {t(language, 'Reservar cita', 'Book appointment')}
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>

            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {BarbershopCatalog.reviews.map((review) => (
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
                  <div className="mt-3 text-xs font-semibold text-catrin-cream">
                    {review.author}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Video Playback Tab */}
      {activeTab === 'video' && (
        <div className="grid gap-6 lg:grid-cols-12">
          <div className="space-y-4 rounded-3xl border border-white/10 bg-catrin-panel p-5 lg:col-span-8">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <span className="text-[11px] font-semibold uppercase tracking-[0.18em] text-catrin-gold-bright">
                  {t(language, 'Reproductor del Estudio', 'Studio Video Player')}
                </span>
                <h2 className="mt-0.5 font-display text-2xl text-catrin-cream">
                  {localVideo
                    ? localVideo.name
                    : activeSavedVideo
                      ? activeSavedVideo.prompt
                      : t(
                          language,
                          'Reproduce clips de estilo o notas de video',
                          'Play style clips or video notes'
                        )}
                </h2>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <input
                  ref={localVideoInputRef}
                  type="file"
                  accept="video/*"
                  className="hidden"
                  onChange={handleLoadLocalVideo}
                />
                <button
                  type="button"
                  onClick={() => localVideoInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-catrin-gold/45 bg-catrin-ink px-3.5 py-2 text-xs font-semibold text-catrin-gold-light transition hover:bg-catrin-gold/15"
                >
                  <Upload className="h-3.5 w-3.5" />
                  <span>{t(language, 'Abrir archivo de video', 'Open video file')}</span>
                </button>
                {onOpenVideoChat && (
                  <button
                    type="button"
                    onClick={onOpenVideoChat}
                    className="catrin-gold-btn inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold"
                  >
                    <Video className="h-3.5 w-3.5" />
                    <span>{t(language, 'Grabar video nota', 'Record video note')}</span>
                  </button>
                )}
              </div>
            </div>

            {localVideo ? (
              <VideoPlayerCard
                src={localVideo.url}
                language={language}
                title={localVideo.name}
                downloadName={localVideo.name}
              />
            ) : activeSavedSrc ? (
              <VideoPlayerCard
                src={activeSavedSrc}
                language={language}
                title={activeSavedVideo?.prompt}
                durationSec={activeSavedVideo?.videoDurationSec}
                downloadName={`catrin-${activeSavedVideo?.id || 'clip'}.webm`}
              />
            ) : (
              <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-white/15 bg-catrin-ink px-6 py-14 text-center">
                <button
                  type="button"
                  onClick={() => localVideoInputRef.current?.click()}
                  aria-label={t(language, 'Seleccionar video para reproducir', 'Choose video to play')}
                  className="mb-4 flex h-16 w-16 items-center justify-center rounded-full border-2 border-catrin-gold bg-catrin-elevated text-catrin-gold-light shadow-lg transition hover:scale-105 hover:bg-catrin-gold hover:text-catrin-ink"
                >
                  <Play className="ml-0.5 h-7 w-7 fill-current" />
                </button>
                <p className="font-display text-lg text-catrin-cream">
                  {t(language, 'Sin clips seleccionados todavía', 'No video clip loaded yet')}
                </p>
                <p className="mt-1 max-w-md text-xs leading-relaxed text-catrin-muted">
                  {t(
                    language,
                    'Carga cualquier video (.mp4, .webm, .mov) desde tu dispositivo o graba una video nota en el chat para reproducirlo con control de velocidad (0.5x–2x), bucle y modo teatro.',
                    'Load any local video (.mp4, .webm, .mov) from your device or record a video note in chat to play it back with speed control (0.5x–2x), loop, and theater mode.'
                  )}
                </p>
                <button
                  type="button"
                  onClick={() => localVideoInputRef.current?.click()}
                  className="catrin-gold-btn mt-4 inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold"
                >
                  <Play className="h-3.5 w-3.5 fill-current" />
                  <span>{t(language, 'Seleccionar y reproducir video', 'Choose & Play Video')}</span>
                </button>
              </div>
            )}
          </div>

          {/* Saved Video Notes Queue */}
          <div className="rounded-3xl border border-white/10 bg-catrin-panel p-5 lg:col-span-4">
            <h3 className="font-display text-lg text-catrin-cream">
              {t(language, 'Clips guardados', 'Saved Clips')} ({savedVideos.length})
            </h3>
            <p className="mt-1 text-xs text-catrin-muted">
              {t(
                language,
                'Selecciona cualquier video nota grabada para reproducirla al instante.',
                'Select any recorded video note to play it back instantly.'
              )}
            </p>

            {savedVideos.length === 0 ? (
              <div className="mt-4 rounded-2xl border border-white/10 bg-catrin-ink p-4 text-xs text-catrin-muted">
                {t(
                  language,
                  'Las video notas enviadas en Voz & Citas aparecerán aquí para reproducción rápida.',
                  'Video notes sent in Voice & Book will appear here for quick playback.'
                )}
              </div>
            ) : (
              <div className="mt-4 max-h-80 space-y-2 overflow-y-auto pr-1">
                {savedVideos.map((vid) => {
                  const isSelected = !localVideo && activeSavedVideo?.id === vid.id;
                  return (
                    <button
                      key={vid.id}
                      type="button"
                      onClick={() => {
                        setLocalVideo(null);
                        setSelectedSavedId(vid.id);
                      }}
                      className={`flex w-full items-center justify-between gap-2 rounded-2xl border px-3.5 py-2.5 text-left text-xs transition ${
                        isSelected
                          ? 'border-catrin-gold bg-catrin-gold/15 text-catrin-gold-light'
                          : 'border-white/10 bg-catrin-ink text-catrin-warm hover:border-catrin-gold/40'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="truncate font-semibold">{vid.prompt}</div>
                        <div className="mt-0.5 text-[10px] text-catrin-muted tabular-nums">
                          {new Date(vid.createdAt).toLocaleString([], { hour12: false })}
                        </div>
                      </div>
                      <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-emerald-400/40 bg-emerald-500/15 px-2.5 py-1 text-[10px] font-semibold text-emerald-300">
                        <Play className="h-3 w-3 fill-current" />
                        <span>{t(language, 'Ver', 'Play')}</span>
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Completed Haircut Service Detail Lightbox */}
      {activeCutModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="cut-modal-service-name"
          onClick={() => setActiveCutModal(null)}
        >
          <div
            className="catrin-glass relative w-full max-w-2xl overflow-hidden rounded-3xl"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setActiveCutModal(null)}
              aria-label={t(language, 'Cerrar vista', 'Close preview')}
              className="absolute right-3.5 top-3.5 z-10 inline-flex h-10 w-10 items-center justify-center rounded-full border border-white/25 bg-catrin-ink/90 text-catrin-cream transition hover:border-catrin-gold/60"
            >
              <X className="h-4 w-4" />
            </button>

            <div className="relative aspect-[4/3] w-full overflow-hidden bg-catrin-ink">
              {failedImages[activeCutModal.id] ? (
                <div className="flex h-full w-full flex-col items-center justify-center gap-3 bg-gradient-to-br from-catrin-elevated to-catrin-ink p-8 text-center">
                  <Scissors className="h-10 w-10 text-catrin-gold-bright" />
                  <span className="font-display text-2xl text-catrin-cream">
                    {AppStrings.serviceDisplayName(language, activeCutModal.serviceName)}
                  </span>
                </div>
              ) : (
                <img
                  src={activeCutModal.imageUrl}
                  alt={AppStrings.serviceDisplayName(language, activeCutModal.serviceName)}
                  referrerPolicy="no-referrer"
                  onError={() => markImageFailed(activeCutModal.id)}
                  className="h-full w-full object-cover"
                />
              )}
              <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-catrin-ink via-transparent to-transparent" />
            </div>

            <div className="space-y-4 p-6">
              {(() => {
                const svc = BarbershopCatalog.serviceByName(activeCutModal.serviceName);
                const serviceTitle = AppStrings.serviceDisplayName(
                  language,
                  activeCutModal.serviceName
                );
                const lookTitle =
                  language === 'ES' ? activeCutModal.lookTitleEs : activeCutModal.lookTitleEn;
                const detailNote =
                  language === 'ES' ? activeCutModal.detailNoteEs : activeCutModal.detailNoteEn;

                return (
                  <>
                    <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
                      <div>
                        <span className="text-[11px] font-semibold uppercase tracking-[0.18em] text-catrin-gold-bright">
                          {t(language, 'Nombre del servicio', 'Service Name')}
                        </span>
                        <h3
                          id="cut-modal-service-name"
                          className="mt-1 font-display text-2xl text-catrin-cream sm:text-3xl"
                        >
                          {serviceTitle}
                        </h3>
                        <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-catrin-muted tabular-nums">
                          <span className="font-medium text-catrin-warm">{lookTitle}</span>
                          <span aria-hidden="true">·</span>
                          <span>
                            {t(language, 'Barbero', 'Barber')}: {activeCutModal.barberName}
                          </span>
                          {svc && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="font-semibold text-catrin-gold-light">
                                ${svc.priceMxn} MXN
                              </span>
                              <span aria-hidden="true">·</span>
                              <span>{svc.durationLabel}</span>
                            </>
                          )}
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => handleBookFromCut(activeCutModal)}
                        className="catrin-gold-btn inline-flex shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-xl px-5 py-2.5 text-xs font-semibold"
                      >
                        <Scissors className="h-3.5 w-3.5" />
                        <span>{t(language, 'Reservar este servicio', 'Book this service')}</span>
                      </button>
                    </div>

                    <p className="border-t border-white/10 pt-3 text-sm leading-relaxed text-catrin-warm">
                      {detailNote}
                    </p>
                  </>
                );
              })()}
            </div>
          </div>
        </div>
      )}

      {/* Studio Interior Lightbox Modal */}
      {lightboxWork && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          onClick={() => setLightboxWork(null)}
        >
          <div
            className="catrin-glass relative max-w-3xl overflow-hidden rounded-3xl"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setLightboxWork(null)}
              aria-label={t(language, 'Cerrar vista', 'Close preview')}
              className="absolute right-3 top-3 z-10 rounded-full border border-white/20 bg-catrin-ink/85 p-2 text-catrin-cream hover:border-catrin-gold/50"
            >
              <X className="h-4 w-4" />
            </button>
            <img
              src={lightboxWork.imageUrl}
              alt={lightboxWork.title}
              referrerPolicy="no-referrer"
              className="max-h-[72vh] w-full object-cover"
            />
            <div className="p-5">
              <h3 className="font-display text-xl text-catrin-cream">{lightboxWork.title}</h3>
              <p className="mt-1 text-xs text-catrin-muted">{lightboxWork.subtitle}</p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
