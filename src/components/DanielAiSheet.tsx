import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Camera,
  CheckCheck,
  FlipHorizontal,
  Mic,
  Paperclip,
  RotateCcw,
  Search,
  Send,
  ShieldCheck,
  Smile,
  Square,
  Trash2,
  User,
  Video,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { t } from '../data/localization';
import { useMediaRecorder } from '../hooks/useMediaRecorder';
import { useVideoRecorder } from '../hooks/useVideoRecorder';
import {
  buildAudioDataUri,
  buildVideoDataUri,
  type useVoiceMessenger,
} from '../hooks/useVoiceMessenger';
import type { AppLanguage, MessengerMessage, MessengerRole } from '../types';

interface DanielAiSheetProps {
  isOpen: boolean;
  onClose: () => void;
  language: AppLanguage;
  userCoords?: [number, number] | null;
  initialPrompt?: string | null;
  initialUseMaps?: boolean;
  onClearInitialPrompt?: () => void;
  onSelectService?: (serviceName: string) => void;
  onOpenBooking?: () => void;
  onSaveAiRecord?: (record: {
    userId: string;
    kind: 'CHAT' | 'MAPS' | 'TRANSCRIPT' | 'VOICE';
    prompt: string;
    response: string;
    modelId: string;
  }) => void;
  userId?: string;
  clientName: string;
  clientPhone: string;
  messenger: ReturnType<typeof useVoiceMessenger>;
  onCopyText?: (text: string, label?: string) => void;
}

interface GifItem {
  id: string;
  title: string;
  category: 'barber' | 'reaction' | 'funny' | 'celebrate';
  url: string;
}

const CURATED_GIFS: GifItem[] = [
  // Barber & Fresh Cut
  {
    id: 'fade-1',
    title: 'Fresh Fade Cut',
    category: 'barber',
    url: 'https://media.giphy.com/media/3o7TKMt1VVNkHV2PaE/giphy.gif',
  },
  {
    id: 'barber-scissors',
    title: 'Barber Scissors Clean',
    category: 'barber',
    url: 'https://media.giphy.com/media/l0HlvtIPzPdt2usKs/giphy.gif',
  },
  {
    id: 'looking-sharp',
    title: 'Looking Sharp / Estilo',
    category: 'barber',
    url: 'https://media.giphy.com/media/26u4cqiYI30juCOGY/giphy.gif',
  },
  {
    id: 'haircut-done',
    title: 'Fresh Cut Ready',
    category: 'barber',
    url: 'https://media.giphy.com/media/3oKIPkOgszO8fie0tG/giphy.gif',
  },
  // Reactions
  {
    id: 'thumbs-up',
    title: 'Thumbs Up / De acuerdo',
    category: 'reaction',
    url: 'https://media.giphy.com/media/111ebonMs90YLu/giphy.gif',
  },
  {
    id: 'perfection',
    title: 'Perfect / Excelente',
    category: 'reaction',
    url: 'https://media.giphy.com/media/3q3QK6Kyysz5kmpdoF/giphy.gif',
  },
  {
    id: 'applause',
    title: 'Applause / Bravo',
    category: 'reaction',
    url: 'https://media.giphy.com/media/7rj2ZgttvgomY/giphy.gif',
  },
  {
    id: 'nod-yes',
    title: 'Nodding / Claro que sí',
    category: 'reaction',
    url: 'https://media.giphy.com/media/gVoBC0SuaHStq/giphy.gif',
  },
  // Funny
  {
    id: 'cool-glasses',
    title: 'Cool / Con estilo',
    category: 'funny',
    url: 'https://media.giphy.com/media/62PP2yEIAZF6g/giphy.gif',
  },
  {
    id: 'laugh',
    title: 'Laughing / Risa',
    category: 'funny',
    url: 'https://media.giphy.com/media/I4Jmrcjnr8Zfq/giphy.gif',
  },
  {
    id: 'mind-blown',
    title: 'Mind Blown / Wow',
    category: 'funny',
    url: 'https://media.giphy.com/media/26ufdipQqU2lhNA4g/giphy.gif',
  },
  // Celebrations & Vibes
  {
    id: 'fire-vibes',
    title: 'Fire / Fuego total',
    category: 'celebrate',
    url: 'https://media.giphy.com/media/3o72FfM5HJydzafgUE/giphy.gif',
  },
  {
    id: 'cheers',
    title: 'Cheers / Salud',
    category: 'celebrate',
    url: 'https://media.giphy.com/media/Zw3oBUuIg23EWvdvWK/giphy.gif',
  },
  {
    id: 'party-dance',
    title: 'Celebration / Fiesta',
    category: 'celebrate',
    url: 'https://media.giphy.com/media/artj92V8o75VPL7AeQ/giphy.gif',
  },
  {
    id: 'hundred-ready',
    title: '100% Ready / Listo',
    category: 'celebrate',
    url: 'https://media.giphy.com/media/3oz8xAFtqoOUUrsh7W/giphy.gif',
  },
];

const EMOJI_CATEGORIES = [
  {
    id: 'barber',
    labelEs: 'Barbería',
    labelEn: 'Barber',
    emojis: [
      '💈', '✂️', '🪒', '🧔‍♂️', '💇‍♂️', '🧔', '💇', '🕶️', '🧴', '🧼',
      '👔', '👑', '🔥', '💯', '⚡', '⭐', '🌟', '✨', '🎩', '💼',
    ],
  },
  {
    id: 'smileys',
    labelEs: 'Caras',
    labelEn: 'Faces',
    emojis: [
      '😂', '🤣', '😊', '😍', '😎', '🤩', '🤙', '👍', '🤝', '🙌',
      '👏', '🙏', '🥳', '🤠', '🤤', '😴', '🤐', '🤫', '🧐', '🤓',
      '😇', '😉', '😋', '😜', '🤪', '🤑', '🤗', '🤔', '😐', '🙄',
      '😬', '🥱', '🥺', '😏', '😌', '💪', '🔥', '✨', '💯', '💥',
    ],
  },
  {
    id: 'gestures',
    labelEs: 'Gestos',
    labelEn: 'Gestures',
    emojis: [
      '👍', '👎', '👊', '✌️', '🤞', '🤟', '🤘', '🤙', '👈', '👉',
      '👆', '👇', '☝️', '✋', '🤚', '🖐️', '🖖', '👌', '🤌', '🤏',
      '✍️', '💪', '🙏', '🤝', '👏', '🙌', '👐', '🤲', '🗣️', '👥',
    ],
  },
  {
    id: 'lifestyle',
    labelEs: 'Festejo',
    labelEn: 'Celebration',
    emojis: [
      '🍻', '🥂', '☕', '🍾', '🍸', '🥃', '🍺', '🍕', '🎉', '🎊',
      '🎈', '🏆', '🥇', '💵', '💳', '📱', '📞', '⏱️', '📍', '🚗',
    ],
  },
];

function formatDuration(sec?: number): string {
  const s = Math.max(0, Math.round(sec || 0));
  const mins = Math.floor(s / 60);
  const rem = s % 60;
  return `${mins}:${String(rem).padStart(2, '0')}`;
}

function formatMsgTime(iso: string): string {
  try {
    return new Date(iso).toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

export function DanielAiSheet({
  isOpen,
  onClose,
  language,
  onClearInitialPrompt,
  messenger,
}: DanielAiSheetProps) {
  const [textInput, setTextInput] = useState('');
  const [videoCaption, setVideoCaption] = useState('');
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const [showGifPicker, setShowGifPicker] = useState(false);
  const [activeEmojiCat, setActiveEmojiCat] = useState('barber');
  const [gifCategory, setGifCategory] = useState<'all' | 'barber' | 'reaction' | 'funny' | 'celebrate'>('all');
  const [gifSearchQuery, setGifSearchQuery] = useState('');

  const recorder = useMediaRecorder(language);
  const videoRecorder = useVideoRecorder(language);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const textInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!isOpen) {
      videoRecorder.closeCamera();
      return;
    }
    messenger.markRead();
    onClearInitialPrompt?.();
  }, [isOpen, messenger, onClearInitialPrompt, videoRecorder]);

  useEffect(() => {
    if (isOpen) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [isOpen, messenger.messages.length]);

  const handleClose = () => {
    videoRecorder.closeCamera();
    if (recorder.isRecording) {
      recorder.cancelRecording();
    }
    onClose();
  };

  const handleToggleMic = async () => {
    recorder.clearError();
    videoRecorder.closeCamera();
    if (recorder.isRecording) {
      const recorded = await recorder.stop();
      if (!recorded) return;

      await messenger.uploadAudioBlob({
        blob: recorded.blob,
        mimeType: recorded.mimeType,
        durationSec: recorded.durationSec,
      });
    } else {
      setShowEmojiPicker(false);
      setShowGifPicker(false);
      await recorder.start();
    }
  };

  const handleOpenVideoCamera = async () => {
    setShowEmojiPicker(false);
    setShowGifPicker(false);
    if (recorder.isRecording) {
      recorder.cancelRecording();
    }
    await videoRecorder.openCamera();
  };

  const handleStartVideoRecording = async () => {
    await videoRecorder.startRecording();
  };

  const handleStopVideoRecording = async () => {
    await videoRecorder.stopRecording();
  };

  const handleSendRecordedVideo = async () => {
    let result = null;
    if (videoRecorder.isRecording) {
      result = await videoRecorder.stopRecording();
    } else if (videoRecorder.recordedBlob) {
      result = {
        blob: videoRecorder.recordedBlob,
        mimeType: videoRecorder.recordedBlob.type || 'video/webm',
        durationSec: videoRecorder.elapsedSec,
      };
    }

    if (!result || !result.blob) return;

    const caption = videoCaption.trim() || textInput.trim();
    setVideoCaption('');
    setTextInput('');
    videoRecorder.closeCamera();

    await messenger.uploadVideoBlob({
      blob: result.blob,
      mimeType: result.mimeType,
      durationSec: result.durationSec,
      text: caption || undefined,
    });
  };

  const handleAttachMediaFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    if (file.type.startsWith('video/')) {
      await messenger.uploadVideoBlob({
        blob: file,
        mimeType: file.type || 'video/mp4',
        text: textInput.trim() || undefined,
      });
      setTextInput('');
    } else {
      await messenger.uploadAudioBlob({
        blob: file,
        mimeType: file.type || 'audio/wav',
        text: textInput.trim() || undefined,
      });
      setTextInput('');
    }
  };

  const handleSendText = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const trimmed = textInput.trim();
    if (!trimmed || messenger.isSending) return;
    setTextInput('');
    setShowEmojiPicker(false);
    setShowGifPicker(false);
    await messenger.sendMessage({ text: trimmed });
  };

  const handleSendGif = async (gifUrl: string) => {
    setShowGifPicker(false);
    const caption = textInput.trim();
    setTextInput('');
    await messenger.sendMessage({
      gifUrl,
      text: caption || undefined,
    });
  };

  const handleInsertEmoji = (emoji: string) => {
    setTextInput((prev) => prev + emoji);
    textInputRef.current?.focus();
  };

  const filteredGifs = CURATED_GIFS.filter((gif) => {
    const matchesCat = gifCategory === 'all' || gif.category === gifCategory;
    const matchesSearch =
      !gifSearchQuery ||
      gif.title.toLowerCase().includes(gifSearchQuery.toLowerCase()) ||
      gif.category.toLowerCase().includes(gifSearchQuery.toLowerCase());
    return matchesCat && matchesSearch;
  });

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/80 backdrop-blur-xs">
      <div
        className="flex h-full w-full max-w-lg flex-col bg-[#0b141a] text-[#e9edef] shadow-2xl"
        role="dialog"
        aria-label={t(language, 'WhatsApp Chat Catrin', 'WhatsApp Catrin Chat')}
      >
        {/* WhatsApp AppBar Header */}
        <div className="flex items-center justify-between border-b border-[#202c33] bg-[#202c33] px-3 py-2.5">
          <div className="flex min-w-0 items-center gap-2.5">
            <button
              type="button"
              onClick={handleClose}
              aria-label={t(language, 'Regresar', 'Back')}
              className="rounded-full p-1.5 text-[#aebac1] transition hover:bg-[#111b21] hover:text-[#e9edef]"
            >
              <ArrowLeft className="h-5 w-5" />
            </button>

            {/* Barber Avatar with Online indicator */}
            <div className="relative">
              <div className="flex h-10 w-10 items-center justify-center rounded-full border border-emerald-500/50 bg-[#111b21] shadow-inner">
                <img
                  src="/images/img_catrin_logo.png"
                  alt="Catrin"
                  className="h-9 w-9 rounded-full object-cover"
                  onError={(e) => {
                    (e.target as HTMLElement).style.display = 'none';
                  }}
                />
                <span className="font-display text-xs font-bold text-catrin-gold">CB</span>
              </div>
              <span className="absolute bottom-0 right-0 h-3 w-3 rounded-full border-2 border-[#202c33] bg-emerald-500 shadow-xs" />
            </div>

            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="truncate font-sans text-sm font-semibold text-[#e9edef] sm:text-base">
                  Catrin Men's Barbershop
                </h2>
              </div>
              <p className="flex items-center gap-1.5 text-[11px] text-[#8696a0]">
                <span className="inline-block h-1.5 w-1.5 rounded-full bg-emerald-400" />
                <span>
                  {messenger.connectionState === 'connected'
                    ? t(language, 'en línea', 'online')
                    : t(language, 'conectando...', 'connecting...')}
                </span>
                <span>·</span>
                <span className="truncate">
                  {messenger.onlineCount > 1
                    ? `${messenger.onlineCount} ${t(language, 'en vivo', 'online')}`
                    : t(language, 'Puerto Peñasco', 'Puerto Peñasco')}
                </span>
              </p>
            </div>
          </div>

          {/* WhatsApp Header Actions */}
          <div className="flex items-center gap-1">
            {/* Role switch toggle */}
            <div className="inline-flex rounded-lg border border-[#2a3942] bg-[#111b21] p-0.5 text-[10px]">
              {(['client', 'owner'] as const).map((r: MessengerRole) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => messenger.setRole(r)}
                  className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 font-medium transition ${
                    messenger.role === r
                      ? r === 'owner'
                        ? 'border border-emerald-500/40 bg-emerald-500/20 text-emerald-300'
                        : 'bg-[#005c4b] text-emerald-200'
                      : 'text-[#8696a0] hover:text-[#e9edef]'
                  }`}
                >
                  {r === 'owner' ? <ShieldCheck className="h-2.5 w-2.5" /> : <User className="h-2.5 w-2.5" />}
                  <span>{r === 'owner' ? 'Staff' : 'Cliente'}</span>
                </button>
              ))}
            </div>

            {/* Audio Autoplay toggle */}
            <button
              type="button"
              onClick={() => messenger.setAutoPlayIncoming(!messenger.autoPlayIncoming)}
              title={
                messenger.autoPlayIncoming
                  ? t(language, 'Auto-oír activado', 'Auto-hear enabled')
                  : t(language, 'Auto-oír silenciado', 'Auto-hear muted')
              }
              className={`rounded-full p-2 transition ${
                messenger.autoPlayIncoming
                  ? 'bg-emerald-500/15 text-emerald-300'
                  : 'text-[#aebac1] hover:bg-[#111b21] hover:text-[#e9edef]'
              }`}
            >
              {messenger.autoPlayIncoming ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
            </button>

            {/* Clear chat */}
            <button
              type="button"
              onClick={() => void messenger.clearMessenger()}
              title={t(language, 'Vaciar chat', 'Clear chat')}
              className="rounded-full p-2 text-[#aebac1] transition hover:bg-[#111b21] hover:text-[#e9edef]"
            >
              <RotateCcw className="h-4 w-4" />
            </button>

            {/* Close */}
            <button
              type="button"
              onClick={handleClose}
              aria-label={t(language, 'Cerrar', 'Close')}
              className="rounded-full p-2 text-[#aebac1] transition hover:bg-[#111b21] hover:text-[#e9edef]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Autoplay Blocked Banner */}
        {messenger.blockedAutoPlayMsg && (
          <button
            type="button"
            onClick={() => void messenger.unlockAudioAndPlayPending()}
            className="flex items-center justify-between gap-2 border-b border-emerald-500/40 bg-[#005c4b]/80 px-4 py-2 text-left text-xs font-medium text-emerald-200 transition hover:bg-[#005c4b]"
          >
            <span className="flex items-center gap-2">
              <Volume2 className="h-4 w-4 shrink-0 animate-bounce text-emerald-300" />
              <span>
                {t(
                  language,
                  `Nota de voz de ${messenger.blockedAutoPlayMsg.senderName} — Toca para reproducir`,
                  `Voice note from ${messenger.blockedAutoPlayMsg.senderName} — Tap to play`
                )}
              </span>
            </span>
            <span className="rounded bg-black/30 px-2 py-0.5 text-[11px] font-bold text-white">PLAY</span>
          </button>
        )}

        {/* Live WhatsApp Video Recording Viewfinder Overlay */}
        {videoRecorder.isCameraActive && (
          <div className="relative flex flex-1 flex-col items-center justify-between bg-black/95 p-4 z-20">
            {/* Top Bar inside Video Viewfinder */}
            <div className="flex w-full items-center justify-between text-xs text-[#e9edef]">
              <div className="flex items-center gap-2">
                <span className="flex items-center gap-1.5 rounded-full bg-emerald-500/20 px-3 py-1 font-semibold text-emerald-300">
                  <Video className="h-3.5 w-3.5" />
                  <span>{t(language, 'Grabación de video', 'Video recording')}</span>
                </span>
                {videoRecorder.isRecording && (
                  <span className="flex items-center gap-1 rounded-full bg-red-500/20 px-2.5 py-1 font-mono text-xs font-bold text-red-400">
                    <span className="h-2 w-2 rounded-full bg-red-500 animate-ping" />
                    <span>{formatDuration(videoRecorder.elapsedSec)}</span>
                  </span>
                )}
              </div>

              <div className="flex items-center gap-2">
                {/* Flip camera */}
                <button
                  type="button"
                  disabled={videoRecorder.isRecording}
                  onClick={() => void videoRecorder.switchCamera()}
                  className="rounded-full bg-[#202c33] p-2 text-[#aebac1] transition hover:text-white disabled:opacity-30"
                  title={t(language, 'Girar cámara', 'Flip camera')}
                >
                  <FlipHorizontal className="h-4 w-4" />
                </button>
                {/* Cancel / Close camera */}
                <button
                  type="button"
                  onClick={videoRecorder.closeCamera}
                  className="rounded-full bg-[#202c33] p-2 text-[#aebac1] transition hover:text-white"
                  title={t(language, 'Cerrar cámara', 'Close camera')}
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* Circular / Rounded WhatsApp Video Viewfinder */}
            <div className="my-auto flex flex-col items-center justify-center">
              <div
                className={`relative flex items-center justify-center overflow-hidden rounded-full transition-all duration-300 shadow-2xl ${
                  videoRecorder.isRecording
                    ? 'h-64 w-64 sm:h-72 sm:w-72 border-4 border-red-500 ring-4 ring-red-500/40 animate-pulse'
                    : videoRecorder.recordedUrl
                      ? 'h-64 w-64 sm:h-72 sm:w-72 border-4 border-emerald-500'
                      : 'h-64 w-64 sm:h-72 sm:w-72 border-4 border-[#00a884]'
                }`}
              >
                {videoRecorder.recordedUrl ? (
                  <video
                    controls
                    playsInline
                    autoPlay
                    loop
                    src={videoRecorder.recordedUrl}
                    className="h-full w-full object-cover bg-black"
                  />
                ) : (
                  <video
                    ref={videoRecorder.previewVideoRef}
                    autoPlay
                    playsInline
                    muted
                    className="h-full w-full object-cover bg-black"
                  />
                )}

                {videoRecorder.isStarting && (
                  <div className="absolute inset-0 flex items-center justify-center bg-black/70 text-xs font-semibold text-emerald-400">
                    <span>{t(language, 'Iniciando cámara...', 'Starting camera...')}</span>
                  </div>
                )}
              </div>

              {/* Status hint text */}
              <p className="mt-3 text-center text-xs text-[#8696a0]">
                {videoRecorder.isRecording
                  ? t(language, 'Grabando video... Toca detener para revisar o enviar', 'Recording video... Tap stop to review or send')
                  : videoRecorder.recordedUrl
                    ? t(language, 'Video listo para enviar', 'Video ready to send')
                    : t(language, 'Toca el botón rojo para iniciar la grabación', 'Tap red button to start recording')}
              </p>

              {/* Optional Caption input when recorded */}
              {videoRecorder.recordedUrl && (
                <div className="mt-3 w-full max-w-xs">
                  <input
                    type="text"
                    value={videoCaption}
                    onChange={(e) => setVideoCaption(e.target.value)}
                    placeholder={t(language, 'Añadir un comentario (opcional)...', 'Add a caption (optional)...')}
                    className="w-full rounded-xl border border-[#2a3942] bg-[#202c33] px-3 py-2 text-xs text-[#e9edef] placeholder-[#8696a0] focus:border-emerald-500 focus:outline-none"
                  />
                </div>
              )}
            </div>

            {/* Bottom Controls for Video Recorder */}
            <div className="flex w-full items-center justify-center gap-6 pb-2">
              {videoRecorder.recordedUrl ? (
                /* Review mode controls */
                <>
                  <button
                    type="button"
                    onClick={() => void videoRecorder.retake()}
                    className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-[#202c33] px-4 py-2.5 text-xs font-semibold text-[#e9edef] transition hover:bg-[#2a3942]"
                  >
                    <RotateCcw className="h-4 w-4" />
                    <span>{t(language, 'Repetir', 'Retake')}</span>
                  </button>

                  <button
                    type="button"
                    disabled={messenger.isSending}
                    onClick={() => void handleSendRecordedVideo()}
                    className="inline-flex items-center gap-2 rounded-full bg-[#00a884] px-6 py-2.5 text-xs font-bold text-white shadow-lg transition hover:bg-[#00a884]/90 active:scale-95 disabled:opacity-40"
                  >
                    <Send className="h-4 w-4" />
                    <span>{t(language, 'Enviar video', 'Send video')}</span>
                  </button>
                </>
              ) : videoRecorder.isRecording ? (
                /* Actively recording controls */
                <>
                  <button
                    type="button"
                    onClick={videoRecorder.closeCamera}
                    className="rounded-full bg-[#202c33] p-3 text-[#aebac1] transition hover:text-white"
                    title={t(language, 'Cancelar', 'Cancel')}
                  >
                    <X className="h-5 w-5" />
                  </button>

                  {/* Stop button */}
                  <button
                    type="button"
                    onClick={() => void handleStopVideoRecording()}
                    className="flex h-16 w-16 items-center justify-center rounded-full bg-red-600 text-white shadow-xl ring-4 ring-red-400/40 transition hover:scale-105 active:scale-95"
                    title={t(language, 'Detener grabación', 'Stop recording')}
                  >
                    <Square className="h-6 w-6 fill-current" />
                  </button>

                  {/* Direct send button */}
                  <button
                    type="button"
                    onClick={() => void handleSendRecordedVideo()}
                    className="rounded-full bg-[#00a884] p-3 text-white shadow-md transition hover:scale-105 active:scale-95"
                    title={t(language, 'Enviar video', 'Send video')}
                  >
                    <Send className="h-5 w-5" />
                  </button>
                </>
              ) : (
                /* Standby camera view controls */
                <>
                  <button
                    type="button"
                    onClick={videoRecorder.closeCamera}
                    className="rounded-full bg-[#202c33] p-3 text-[#aebac1] transition hover:text-white"
                    title={t(language, 'Cancelar', 'Cancel')}
                  >
                    <X className="h-5 w-5" />
                  </button>

                  {/* Big record button */}
                  <button
                    type="button"
                    onClick={() => void handleStartVideoRecording()}
                    className="flex h-16 w-16 items-center justify-center rounded-full border-4 border-white bg-red-600 text-white shadow-2xl transition hover:scale-110 active:scale-95 animate-pulse"
                    title={t(language, 'Iniciar grabación', 'Start recording')}
                    aria-label={t(language, 'Iniciar grabación', 'Start recording')}
                  >
                    <Camera className="h-7 w-7" />
                  </button>

                  <div className="w-11" />
                </>
              )}
            </div>
          </div>
        )}

        {/* WhatsApp Chat Stream with Authentic Wallpaper Pattern */}
        {!videoRecorder.isCameraActive && (
          <div
            className="relative flex-1 space-y-2.5 overflow-y-auto px-3 py-4"
            style={{
              backgroundColor: '#0b141a',
              backgroundImage: `radial-gradient(rgba(255, 255, 255, 0.05) 1.5px, transparent 1.5px), radial-gradient(rgba(255, 255, 255, 0.02) 1.5px, transparent 1.5px)`,
              backgroundSize: '28px 28px',
              backgroundPosition: '0 0, 14px 14px',
            }}
          >
            {/* WhatsApp Date pill */}
            <div className="flex justify-center">
              <span className="rounded-lg border border-white/5 bg-[#182229] px-3 py-1 font-sans text-[11px] font-medium tracking-wide text-[#8696a0] shadow-xs uppercase">
                {t(language, 'HOY · CHAT EN VIVO', 'TODAY · LIVE CHAT')}
              </span>
            </div>

            {messenger.messages.length === 0 ? (
              <div className="mx-auto my-6 max-w-xs rounded-2xl border border-white/5 bg-[#182229]/90 p-4 text-center text-xs text-[#8696a0] shadow-sm">
                <div className="mx-auto mb-2 flex h-10 w-10 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-400">
                  <Smile className="h-5 w-5" />
                </div>
                <p className="font-semibold text-[#e9edef]">
                  {t(language, 'Chat de video, voz, GIFs y texto', 'Video, voice, GIFs & text chat')}
                </p>
                <p className="mt-1.5 leading-relaxed text-[11px]">
                  {t(
                    language,
                    'Graba video notas con tu cámara, envía notas de voz, comparte GIFs o escribe mensajes.',
                    'Record video notes with your camera, send voice notes, share GIFs or type messages.'
                  )}
                </p>
              </div>
            ) : (
              messenger.messages.map((msg: MessengerMessage) => {
                const isMine = msg.senderId === messenger.clientId;
                const isAudio = Boolean(msg.audioBase64) || msg.isVoice;
                const isVideo = Boolean(msg.videoBase64) || Boolean(msg.isVideo);
                const isGif = Boolean(msg.gifUrl);
                const audioSrc = isAudio ? buildAudioDataUri(msg.audioBase64, msg.mimeType) : undefined;
                const videoSrc = isVideo ? buildVideoDataUri(msg.videoBase64, msg.videoMimeType) : undefined;

                return (
                  <div
                    key={msg.id}
                    className={`flex w-full flex-col ${isMine ? 'items-end' : 'items-start'}`}
                  >
                    <div
                      className={`group relative max-w-[85%] sm:max-w-[78%] rounded-2xl px-3 py-2 text-sm shadow-sm transition-all ${
                        isMine
                          ? 'rounded-tr-xs border border-[#005c4b]/40 bg-[#005c4b] text-[#e9edef]'
                          : 'rounded-tl-xs border border-[#202c33]/60 bg-[#202c33] text-[#e9edef]'
                      }`}
                    >
                      {/* Message Bubble Header: Sender Name & Discreet Delete button */}
                      <div className="mb-1 flex items-center justify-between gap-3 text-[11px]">
                        <span
                          className={`truncate font-semibold ${
                            isMine
                              ? 'text-emerald-300'
                              : msg.senderRole === 'owner'
                                ? 'text-emerald-400'
                                : 'text-catrin-gold-light'
                          }`}
                        >
                          {msg.senderName}
                          {msg.senderRole === 'owner' && (
                            <span className="ml-1 text-[9px] font-normal text-emerald-300/80">
                              (Barbero)
                            </span>
                          )}
                        </span>

                        {/* Small, discreet delete button */}
                        <button
                          type="button"
                          onClick={() => void messenger.deleteMessage(msg.id)}
                          title={t(language, 'Eliminar mensaje', 'Delete message')}
                          aria-label={t(language, 'Eliminar mensaje', 'Delete message')}
                          className="rounded p-0.5 text-[#8696a0] opacity-50 transition-all hover:bg-black/30 hover:text-red-400 hover:opacity-100 group-hover:opacity-90"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>

                      {/* EXPLICIT MESSAGE TYPE: Video Message with standard HTML5 video tag */}
                      {isVideo && videoSrc && (
                        <div className="my-1.5 w-full min-w-[210px] max-w-[290px] sm:max-w-[320px] overflow-hidden rounded-xl border border-white/10 bg-black/50 shadow-inner">
                          <div className="flex items-center justify-between px-2.5 py-1 text-[10px] text-[#8696a0]">
                            <span className="flex items-center gap-1 font-medium text-emerald-300">
                              <Video className="h-3 w-3 shrink-0" />
                              <span>{t(language, 'Video mensaje', 'Video note')}</span>
                            </span>
                            {typeof msg.videoDurationSec === 'number' && msg.videoDurationSec > 0 && (
                              <span className="font-mono tabular-nums text-[#8696a0]">
                                {formatDuration(msg.videoDurationSec)}
                              </span>
                            )}
                          </div>
                          <video
                            controls
                            playsInline
                            preload="metadata"
                            src={videoSrc}
                            className="max-h-64 w-full rounded-b-xl object-contain bg-black"
                          />
                        </div>
                      )}

                      {/* EXPLICIT MESSAGE TYPE: Audio Message with EXACTLY ONE standard HTML5 audio tag in a stable container */}
                      {isAudio && audioSrc && (
                        <div className="my-1 w-full min-w-[210px] max-w-[290px] sm:max-w-[320px] rounded-xl border border-white/5 bg-black/25 p-2">
                          <div className="mb-1.5 flex items-center justify-between text-[10px] text-[#8696a0]">
                            <span className="flex items-center gap-1 font-medium text-emerald-300">
                              <Mic className="h-3 w-3 shrink-0" />
                              <span>{t(language, 'Nota de voz', 'Voice note')}</span>
                            </span>
                            {typeof msg.durationSec === 'number' && msg.durationSec > 0 && (
                              <span className="font-mono tabular-nums text-[#8696a0]">
                                {formatDuration(msg.durationSec)}
                              </span>
                            )}
                          </div>
                          {/* Exactly one consistent standard HTML5 audio tag */}
                          <audio
                            controls
                            src={audioSrc}
                            preload="metadata"
                            className="h-9 w-full rounded-lg outline-none"
                          />
                        </div>
                      )}

                      {/* EXPLICIT MESSAGE TYPE: GIF Message */}
                      {isGif && msg.gifUrl && (
                        <div className="relative my-1 max-w-[280px] overflow-hidden rounded-xl border border-white/10 bg-black/40">
                          <img
                            src={msg.gifUrl}
                            alt="GIF"
                            className="max-h-56 w-full rounded-xl object-cover"
                            loading="lazy"
                          />
                          <span className="absolute bottom-1.5 left-1.5 rounded bg-black/75 px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase tracking-widest text-white shadow-xs">
                            GIF
                          </span>
                        </div>
                      )}

                      {/* Text content / caption */}
                      {msg.text && (
                        <p className="mt-0.5 whitespace-pre-wrap break-words text-[13px] leading-relaxed select-text">
                          {msg.text}
                        </p>
                      )}

                      {/* WhatsApp Timestamp & Double Checks */}
                      <div className="mt-1 flex items-center justify-end gap-1 text-[10px] text-[#8696a0]">
                        <span className="font-mono tabular-nums">{formatMsgTime(msg.createdAt)}</span>
                        {isMine && (
                          <CheckCheck className="h-3.5 w-3.5 text-[#53bdeb]" />
                        )}
                      </div>
                    </div>
                  </div>
                );
              })
            )}
            <div ref={messagesEndRef} />
          </div>
        )}

        {/* Inline Error Banner */}
        {(recorder.recorderError || videoRecorder.recorderError || messenger.sendError) && (
          <div className="border-t border-red-500/30 bg-[#3b1219] px-4 py-2 text-xs text-red-200">
            <span>{recorder.recorderError || videoRecorder.recorderError || messenger.sendError}</span>
          </div>
        )}

        {/* WhatsApp Emoji Keyboard Drawer */}
        {showEmojiPicker && !videoRecorder.isCameraActive && (
          <div className="border-t border-[#202c33] bg-[#1f2c34] p-3 shadow-xl">
            {/* Category tabs */}
            <div className="mb-2 flex items-center gap-1 overflow-x-auto pb-1 text-xs">
              {EMOJI_CATEGORIES.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setActiveEmojiCat(cat.id)}
                  className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition ${
                    activeEmojiCat === cat.id
                      ? 'bg-[#00a884] text-white shadow-xs'
                      : 'bg-[#2a3942] text-[#8696a0] hover:text-[#e9edef]'
                  }`}
                >
                  {language === 'ES' ? cat.labelEs : cat.labelEn}
                </button>
              ))}
            </div>

            {/* Emoji Grid */}
            <div className="grid max-h-40 grid-cols-8 gap-1 overflow-y-auto pr-1 text-xl sm:grid-cols-10 sm:text-2xl">
              {EMOJI_CATEGORIES.find((c) => c.id === activeEmojiCat)?.emojis.map((em, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => handleInsertEmoji(em)}
                  className="flex h-9 w-9 items-center justify-center rounded-lg transition hover:scale-125 hover:bg-[#2a3942]"
                >
                  {em}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* WhatsApp GIF Picker Drawer */}
        {showGifPicker && !videoRecorder.isCameraActive && (
          <div className="border-t border-[#202c33] bg-[#1f2c34] p-3 shadow-xl">
            {/* GIF Search & Filter */}
            <div className="mb-2.5 flex flex-wrap items-center gap-2">
              <div className="relative min-w-0 flex-1">
                <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-[#8696a0]" />
                <input
                  type="text"
                  value={gifSearchQuery}
                  onChange={(e) => setGifSearchQuery(e.target.value)}
                  placeholder={t(language, 'Buscar GIFs...', 'Search GIFs...')}
                  className="w-full rounded-lg border border-[#2a3942] bg-[#2a3942] py-1.5 pr-3 pl-8 text-xs text-[#e9edef] placeholder-[#8696a0] focus:border-emerald-500 focus:outline-none"
                />
              </div>

              {/* Quick Category filter buttons */}
              <div className="flex gap-1 overflow-x-auto text-[10px]">
                {[
                  { id: 'all', label: t(language, 'Todos', 'All') },
                  { id: 'barber', label: t(language, 'Corte 💈', 'Cut 💈') },
                  { id: 'reaction', label: t(language, 'Reacciones 👍', 'Reactions 👍') },
                  { id: 'funny', label: t(language, 'Risas 😂', 'Laughs 😂') },
                  { id: 'celebrate', label: t(language, 'Fuego 🔥', 'Fire 🔥') },
                ].map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setGifCategory(c.id as typeof gifCategory)}
                    className={`rounded-md px-2 py-1 font-semibold transition ${
                      gifCategory === c.id
                        ? 'bg-[#00a884] text-white'
                        : 'bg-[#2a3942] text-[#8696a0] hover:text-[#e9edef]'
                    }`}
                  >
                    {c.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Curated GIFs Grid */}
            <div className="grid max-h-48 grid-cols-3 gap-2 overflow-y-auto pr-1">
              {filteredGifs.length === 0 ? (
                <div className="col-span-3 py-6 text-center text-xs text-[#8696a0]">
                  {t(language, 'No se encontraron GIFs.', 'No GIFs found.')}
                </div>
              ) : (
                filteredGifs.map((gif) => (
                  <button
                    key={gif.id}
                    type="button"
                    onClick={() => void handleSendGif(gif.url)}
                    className="group relative aspect-video overflow-hidden rounded-lg border border-[#2a3942] bg-black/40 transition hover:border-[#00a884] hover:scale-[1.02]"
                  >
                    <img
                      src={gif.url}
                      alt={gif.title}
                      className="h-full w-full object-cover"
                      loading="lazy"
                    />
                    <div className="absolute inset-0 flex items-center justify-center bg-black/50 opacity-0 transition group-hover:opacity-100">
                      <span className="rounded bg-[#00a884] px-2 py-0.5 text-[10px] font-bold text-white">
                        {t(language, 'Enviar', 'Send')}
                      </span>
                    </div>
                  </button>
                ))
              )}
            </div>
          </div>
        )}

        {/* Hidden Media File Input for attachment button (both audio and video supported) */}
        <input
          ref={fileInputRef}
          type="file"
          accept="audio/*,video/*"
          className="hidden"
          onChange={(e) => void handleAttachMediaFile(e)}
        />

        {/* Bottom WhatsApp Composer Bar (hidden when camera recorder is active) */}
        {!videoRecorder.isCameraActive && (
          <div className="border-t border-[#202c33] bg-[#202c33] p-2 sm:p-2.5">
            {recorder.isRecording ? (
              /* WhatsApp Live Voice Recording Lock Bar */
              <div
                className="flex items-center justify-between gap-3 rounded-2xl border-2 border-red-500/70 bg-[#182229] px-4 py-3 shadow-[0_0_20px_rgba(239,68,68,0.35)]"
                role="status"
                aria-live="polite"
              >
                <button
                  type="button"
                  onClick={recorder.cancelRecording}
                  className="inline-flex items-center gap-1 rounded-xl border border-white/10 bg-[#202c33] px-3 py-1.5 text-xs font-semibold text-[#8696a0] transition hover:border-red-400 hover:text-red-300"
                >
                  <X className="h-4 w-4" />
                  <span>{t(language, 'Cancelar', 'Cancel')}</span>
                </button>

                <div className="flex flex-1 items-center justify-center gap-2 text-xs font-semibold text-red-400">
                  <span className="h-2.5 w-2.5 rounded-full bg-red-500 animate-ping" />
                  <span className="font-mono text-sm tabular-nums text-red-300">
                    {formatDuration(recorder.elapsedSec)}
                  </span>
                  <span className="text-[11px] text-[#8696a0]">
                    {t(language, 'Grabando audio...', 'Recording audio...')}
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => void handleToggleMic()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#00a884] px-3.5 py-1.5 text-xs font-bold text-white shadow transition hover:bg-[#00a884]/90 active:scale-95"
                >
                  <Square className="h-3.5 w-3.5 fill-current" />
                  <span>{t(language, 'Enviar voz', 'Send voice')}</span>
                </button>
              </div>
            ) : (
              /* WhatsApp Standard Pill Input Bar */
              <div className="flex items-center gap-2">
                <div className="flex min-w-0 flex-1 items-center gap-1.5 rounded-2xl bg-[#2a3942] px-2.5 py-1.5 text-white">
                  {/* Emoji toggle button */}
                  <button
                    type="button"
                    onClick={() => {
                      setShowEmojiPicker(!showEmojiPicker);
                      setShowGifPicker(false);
                    }}
                    title={t(language, 'Emojis', 'Emojis')}
                    className={`rounded-full p-1.5 transition ${
                      showEmojiPicker
                        ? 'text-[#00a884]'
                        : 'text-[#8696a0] hover:text-[#e9edef]'
                    }`}
                  >
                    <Smile className="h-5 w-5" />
                  </button>

                  {/* GIF toggle button */}
                  <button
                    type="button"
                    onClick={() => {
                      setShowGifPicker(!showGifPicker);
                      setShowEmojiPicker(false);
                    }}
                    title={t(language, 'GIFs', 'GIFs')}
                    className={`rounded-md px-1.5 py-0.5 font-mono text-[11px] font-bold tracking-wider transition ${
                      showGifPicker
                        ? 'bg-[#00a884] text-white'
                        : 'border border-[#8696a0]/40 text-[#8696a0] hover:border-white hover:text-white'
                    }`}
                  >
                    GIF
                  </button>

                  {/* Attachment button for media files (audio/video) */}
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    title={t(language, 'Adjuntar audio o video', 'Attach audio or video')}
                    className="rounded-full p-1.5 text-[#8696a0] transition hover:text-[#e9edef]"
                  >
                    <Paperclip className="h-4 w-4" />
                  </button>

                  {/* Text input box */}
                  <form onSubmit={handleSendText} className="min-w-0 flex-1">
                    <input
                      ref={textInputRef}
                      type="text"
                      value={textInput}
                      onChange={(e) => setTextInput(e.target.value)}
                      placeholder={t(language, 'Escribe un mensaje...', 'Type a message...')}
                      className="w-full bg-transparent px-1 py-1 text-xs text-[#e9edef] placeholder-[#8696a0] focus:outline-none"
                    />
                  </form>
                </div>

                {/* Video Camera Recording Button */}
                <button
                  type="button"
                  onClick={() => void handleOpenVideoCamera()}
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#182229] border border-[#2a3942] text-emerald-400 hover:text-emerald-300 hover:bg-[#202c33] shadow-md transition-all hover:scale-105 active:scale-95"
                  title={t(language, 'Grabar video mensaje', 'Record video message')}
                  aria-label={t(language, 'Grabar video mensaje', 'Record video message')}
                >
                  <Video className="h-5 w-5" />
                </button>

                {/* Action Button: WhatsApp Green Send Button OR Voice Record Mic Button */}
                {textInput.trim() ? (
                  <button
                    type="button"
                    onClick={() => void handleSendText()}
                    disabled={messenger.isSending}
                    className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#00a884] text-white shadow-md transition hover:scale-105 active:scale-95 disabled:opacity-40"
                    title={t(language, 'Enviar mensaje', 'Send message')}
                    aria-label={t(language, 'Enviar mensaje', 'Send message')}
                  >
                    <Send className="h-5 w-5" />
                  </button>
                ) : (
                  <div className="relative flex h-11 w-11 shrink-0 items-center justify-center">
                    {recorder.isStarting && (
                      <span
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-0 rounded-full border-2 border-emerald-400 animate-ping"
                      />
                    )}
                    <button
                      type="button"
                      disabled={recorder.isStarting || messenger.isSending}
                      onClick={() => void handleToggleMic()}
                      className={`flex h-11 w-11 items-center justify-center rounded-full shadow-md transition-all hover:scale-105 active:scale-95 disabled:opacity-40 ${
                        recorder.isStarting
                          ? 'bg-emerald-600 text-white ring-2 ring-emerald-400 animate-pulse'
                          : 'bg-[#00a884] hover:bg-[#00a884]/90 text-white'
                      }`}
                      title={t(language, 'Grabar nota de voz', 'Record voice note')}
                      aria-label={t(language, 'Grabar nota de voz', 'Record voice note')}
                    >
                      <Mic className="h-5 w-5" />
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
