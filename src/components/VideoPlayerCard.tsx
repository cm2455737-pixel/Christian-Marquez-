import { useEffect, useRef, useState } from 'react';
import {
  Download,
  Maximize2,
  Pause,
  PictureInPicture2,
  Play,
  Repeat,
  Video,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { t } from '../data/localization';
import type { AppLanguage } from '../types';

interface VideoPlayerCardProps {
  src: string;
  language: AppLanguage;
  title?: string;
  durationSec?: number;
  compact?: boolean;
  downloadName?: string;
}

const SPEED_OPTIONS = [0.5, 1, 1.25, 1.5, 2] as const;

function formatDuration(sec?: number): string {
  const s = Math.max(0, Math.round(sec || 0));
  const mins = Math.floor(s / 60);
  const rem = s % 60;
  return `${mins}:${String(rem).padStart(2, '0')}`;
}

export function VideoPlayerCard({
  src,
  language,
  title,
  durationSec,
  compact = false,
  downloadName = 'catrin-video.webm',
}: VideoPlayerCardProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const theaterVideoRef = useRef<HTMLVideoElement | null>(null);

  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [isLoop, setIsLoop] = useState(false);
  const [playbackRate, setPlaybackRate] = useState<number>(1);
  const [isTheaterOpen, setIsTheaterOpen] = useState(false);
  const [supportsPip, setSupportsPip] = useState(false);

  useEffect(() => {
    setSupportsPip(
      typeof document !== 'undefined' &&
        'pictureInPictureEnabled' in document &&
        Boolean(document.pictureInPictureEnabled)
    );
  }, []);

  useEffect(() => {
    if (videoRef.current) {
      videoRef.current.playbackRate = playbackRate;
      videoRef.current.loop = isLoop;
      videoRef.current.muted = isMuted;
    }
    if (theaterVideoRef.current) {
      theaterVideoRef.current.playbackRate = playbackRate;
      theaterVideoRef.current.loop = isLoop;
      theaterVideoRef.current.muted = isMuted;
    }
  }, [playbackRate, isLoop, isMuted, isTheaterOpen]);

  const togglePlay = async () => {
    const el = isTheaterOpen ? theaterVideoRef.current : videoRef.current;
    if (!el) return;
    if (el.paused) {
      try {
        await el.play();
        setIsPlaying(true);
      } catch {
        setIsPlaying(false);
      }
    } else {
      el.pause();
      setIsPlaying(false);
    }
  };

  const cycleSpeed = () => {
    const idx = SPEED_OPTIONS.indexOf(playbackRate as (typeof SPEED_OPTIONS)[number]);
    const next = SPEED_OPTIONS[(idx + 1) % SPEED_OPTIONS.length];
    setPlaybackRate(next);
  };

  const handlePip = async () => {
    const el = isTheaterOpen ? theaterVideoRef.current : videoRef.current;
    if (!el || !supportsPip) return;
    try {
      if (document.pictureInPictureElement) {
        await document.exitPictureInPicture();
      } else if (typeof el.requestPictureInPicture === 'function') {
        await el.requestPictureInPicture();
      }
    } catch {
      // Ignore PiP rejection
    }
  };

  const handleOpenTheater = () => {
    if (videoRef.current && !videoRef.current.paused) {
      videoRef.current.pause();
      setIsPlaying(false);
    }
    setIsTheaterOpen(true);
  };

  return (
    <>
      <div
        className={`w-full overflow-hidden rounded-xl border border-white/10 bg-black/55 shadow-inner ${
          compact ? 'min-w-[220px] max-w-[320px]' : ''
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Metadata Bar */}
        <div className="flex items-center justify-between gap-2 border-b border-white/5 bg-[#12181d] px-2.5 py-1.5 text-[10px] text-[#8696a0]">
          <span className="flex min-w-0 items-center gap-1.5 font-medium text-emerald-300">
            <Video className="h-3 w-3 shrink-0" />
            <span className="truncate">
              {title || t(language, 'Video mensaje', 'Video clip')}
            </span>
          </span>
          <div className="flex shrink-0 items-center gap-2">
            {typeof durationSec === 'number' && durationSec > 0 && (
              <span className="font-mono tabular-nums text-[#aebac1]">
                {formatDuration(durationSec)}
              </span>
            )}
            <button
              type="button"
              onClick={handleOpenTheater}
              title={t(language, 'Pantalla completa', 'Theater view')}
              aria-label={t(language, 'Pantalla completa', 'Theater view')}
              className="rounded p-0.5 text-[#aebac1] transition hover:bg-white/10 hover:text-white"
            >
              <Maximize2 className="h-3 w-3" />
            </button>
          </div>
        </div>

        {/* Standard HTML5 Video Element with Center Play Button Overlay */}
        <div className="relative bg-black">
          <video
            ref={videoRef}
            controls
            playsInline
            preload="metadata"
            src={src}
            onPlay={() => setIsPlaying(true)}
            onPause={() => setIsPlaying(false)}
            onEnded={() => setIsPlaying(false)}
            className={`w-full bg-black object-contain ${compact ? 'max-h-60' : 'max-h-[420px]'}`}
          />
          {!isPlaying && (
            <button
              type="button"
              onClick={() => void togglePlay()}
              aria-label={t(language, 'Reproducir video', 'Play video')}
              className="group absolute inset-0 flex items-center justify-center bg-black/30 transition hover:bg-black/20"
            >
              <span className="flex h-14 w-14 items-center justify-center rounded-full border-2 border-catrin-gold bg-catrin-ink/90 text-catrin-gold-light shadow-2xl transition duration-200 group-hover:scale-110 group-hover:bg-catrin-gold group-hover:text-catrin-ink">
                <Play className="ml-0.5 h-6 w-6 fill-current" />
              </span>
            </button>
          )}
        </div>

        {/* Playback Options Bar */}
        <div className="flex flex-wrap items-center justify-between gap-1.5 border-t border-white/5 bg-[#12181d] px-2 py-1.5 text-[10px]">
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => void togglePlay()}
              className="inline-flex items-center gap-1 rounded-md border border-white/10 bg-[#1c262e] px-2 py-0.5 font-semibold text-[#e9edef] transition hover:border-emerald-400/50 hover:text-emerald-300"
            >
              {isPlaying ? <Pause className="h-2.5 w-2.5" /> : <Play className="h-2.5 w-2.5" />}
              <span>{isPlaying ? t(language, 'Pausar', 'Pause') : t(language, 'Reproducir', 'Play')}</span>
            </button>

            <button
              type="button"
              onClick={cycleSpeed}
              title={t(language, 'Velocidad de reproducción', 'Playback speed')}
              className="rounded-md border border-white/10 bg-[#1c262e] px-1.5 py-0.5 font-mono font-semibold tabular-nums text-catrin-gold-light transition hover:border-catrin-gold/50"
            >
              {playbackRate}x
            </button>

            <button
              type="button"
              onClick={() => setIsLoop((v) => !v)}
              title={t(language, 'Repetir en bucle', 'Loop playback')}
              className={`inline-flex items-center gap-0.5 rounded-md border px-1.5 py-0.5 font-medium transition ${
                isLoop
                  ? 'border-emerald-500/45 bg-emerald-500/15 text-emerald-300'
                  : 'border-white/10 bg-[#1c262e] text-[#8696a0] hover:text-[#e9edef]'
              }`}
            >
              <Repeat className="h-2.5 w-2.5" />
            </button>

            <button
              type="button"
              onClick={() => setIsMuted((v) => !v)}
              title={isMuted ? t(language, 'Activar sonido', 'Unmute') : t(language, 'Silenciar', 'Mute')}
              className={`rounded-md border p-1 transition ${
                isMuted
                  ? 'border-amber-500/40 bg-amber-500/15 text-amber-300'
                  : 'border-white/10 bg-[#1c262e] text-[#8696a0] hover:text-[#e9edef]'
              }`}
            >
              {isMuted ? <VolumeX className="h-2.5 w-2.5" /> : <Volume2 className="h-2.5 w-2.5" />}
            </button>
          </div>

          <div className="flex items-center gap-1">
            {supportsPip && (
              <button
                type="button"
                onClick={() => void handlePip()}
                title={t(language, 'Imagen en imagen', 'Picture in Picture')}
                className="rounded-md border border-white/10 bg-[#1c262e] p-1 text-[#8696a0] transition hover:text-[#e9edef]"
              >
                <PictureInPicture2 className="h-2.5 w-2.5" />
              </button>
            )}

            <a
              href={src}
              download={downloadName}
              title={t(language, 'Descargar video', 'Download video')}
              className="inline-flex items-center rounded-md border border-white/10 bg-[#1c262e] p-1 text-[#8696a0] transition hover:text-emerald-300"
            >
              <Download className="h-2.5 w-2.5" />
            </a>
          </div>
        </div>
      </div>

      {/* Theater Playback Modal */}
      {isTheaterOpen && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center bg-black/90 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          onClick={() => setIsTheaterOpen(false)}
        >
          <div
            className="w-full max-w-3xl overflow-hidden rounded-3xl border border-white/15 bg-[#0e1419] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
              <div className="flex items-center gap-2 text-sm font-semibold text-catrin-cream">
                <Video className="h-4 w-4 text-emerald-400" />
                <span>{title || t(language, 'Reproducción de Video', 'Video Playback')}</span>
              </div>
              <button
                type="button"
                onClick={() => setIsTheaterOpen(false)}
                aria-label={t(language, 'Cerrar reproductor', 'Close player')}
                className="rounded-full border border-white/15 bg-black/40 p-1.5 text-catrin-muted transition hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="relative bg-black">
              <video
                ref={theaterVideoRef}
                controls
                autoPlay
                playsInline
                src={src}
                onPlay={() => setIsPlaying(true)}
                onPause={() => setIsPlaying(false)}
                onEnded={() => setIsPlaying(false)}
                className="max-h-[70vh] w-full bg-black object-contain"
              />
              {!isPlaying && (
                <button
                  type="button"
                  onClick={() => void togglePlay()}
                  aria-label={t(language, 'Reproducir video', 'Play video')}
                  className="group absolute inset-0 flex items-center justify-center bg-black/30 transition hover:bg-black/20"
                >
                  <span className="flex h-16 w-16 items-center justify-center rounded-full border-2 border-catrin-gold bg-catrin-ink/90 text-catrin-gold-light shadow-2xl transition duration-200 group-hover:scale-110 group-hover:bg-catrin-gold group-hover:text-catrin-ink">
                    <Play className="ml-0.5 h-7 w-7 fill-current" />
                  </span>
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 bg-[#12181d] px-4 py-2.5 text-xs">
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => void togglePlay()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-3 py-1 font-semibold text-emerald-300 transition hover:bg-emerald-500/25"
                >
                  {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5 fill-current" />}
                  <span>{isPlaying ? t(language, 'Pausar', 'Pause') : t(language, 'Reproducir', 'Play')}</span>
                </button>
                {SPEED_OPTIONS.map((spd) => (
                  <button
                    key={spd}
                    type="button"
                    onClick={() => setPlaybackRate(spd)}
                    className={`rounded-lg px-2.5 py-1 font-mono font-semibold tabular-nums transition ${
                      playbackRate === spd
                        ? 'bg-catrin-gold/25 text-catrin-gold-light border border-catrin-gold/45'
                        : 'bg-white/5 text-catrin-muted hover:text-white'
                    }`}
                  >
                    {spd}x
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => setIsLoop((v) => !v)}
                  className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 font-medium transition ${
                    isLoop
                      ? 'border-emerald-500/45 bg-emerald-500/15 text-emerald-300'
                      : 'border-white/10 bg-white/5 text-catrin-muted hover:text-white'
                  }`}
                >
                  <Repeat className="h-3.5 w-3.5" />
                  <span>{t(language, 'Bucle', 'Loop')}</span>
                </button>
              </div>

              <a
                href={src}
                download={downloadName}
                className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-3 py-1.5 font-semibold text-catrin-cream transition hover:border-emerald-400/50 hover:text-emerald-300"
              >
                <Download className="h-3.5 w-3.5" />
                <span>{t(language, 'Descargar', 'Download')}</span>
              </a>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
