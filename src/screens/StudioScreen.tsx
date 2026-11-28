import { useState } from 'react';
import {
  ArrowRight,
  Calendar,
  ChevronDown,
  ChevronUp,
  Scissors,
  Star,
  X,
  ZoomIn,
} from 'lucide-react';
import { BarbershopCatalog } from '../data/catalog';
import { AppStrings, t } from '../data/localization';
import type { AppLanguage, GalleryWork } from '../types';

interface StudioScreenProps {
  language: AppLanguage;
  onSelectBarberAndBook: (barberName: string) => void;
  onGoToBooking: () => void;
}

export function StudioScreen({
  language,
  onSelectBarberAndBook,
  onGoToBooking,
}: StudioScreenProps) {
  const [activeTab, setActiveTab] = useState<'barbers' | 'gallery'>('barbers');
  const [expandedBarber, setExpandedBarber] = useState<string | null>('Catrin');
  const [lightboxWork, setLightboxWork] = useState<GalleryWork | null>(null);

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
              'Conoce a nuestros 6 barberos especialistas y recorre el estudio en Puerto Peñasco.',
              'Meet our 6 specialist barbers and explore our Puerto Peñasco studio.'
            )}
          </p>
        </div>

        <div className="inline-flex rounded-xl border border-white/15 bg-catrin-panel p-1 text-xs font-semibold">
          <button
            type="button"
            onClick={() => setActiveTab('barbers')}
            className={`rounded-lg px-4 py-2 transition ${
              activeTab === 'barbers'
                ? 'bg-catrin-gold/25 text-catrin-gold-light'
                : 'text-catrin-muted hover:text-catrin-cream'
            }`}
          >
            {t(language, 'Barberos (6)', 'Barbers (6)')}
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('gallery')}
            className={`rounded-lg px-4 py-2 transition ${
              activeTab === 'gallery'
                ? 'bg-catrin-gold/25 text-catrin-gold-light'
                : 'text-catrin-muted hover:text-catrin-cream'
            }`}
          >
            {t(language, 'Galería y Opiniones', 'Gallery & Reviews')}
          </button>
        </div>
      </div>

      {/* Barbers Tab */}
      {activeTab === 'barbers' && (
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
                      <img
                        src={barber.imageUrl}
                        alt={barber.name}
                        className="h-16 w-16 shrink-0 rounded-2xl border border-catrin-gold/30 object-cover"
                      />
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
                          {barber.schedule} · 9:15 AM – 8:00 PM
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
      )}

      {/* Gallery & Reviews Tab */}
      {activeTab === 'gallery' && (
        <div className="space-y-10">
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

          <div className="space-y-4">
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
                className="catrin-gold-btn inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold"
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

      {/* Lightbox Modal */}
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
