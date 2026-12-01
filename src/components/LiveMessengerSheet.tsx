import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Bot,
  Camera,
  CheckCheck,
  ExternalLink,
  FlipHorizontal,
  Mic,
  Paperclip,
  Pause,
  Play,
  Repeat,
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
import { VideoPlayerCard } from './VideoPlayerCard';
import { generateChatBotReply } from '../data/chatbot';
import { t } from '../data/localization';
import { useMediaRecorder } from '../hooks/useMediaRecorder';
import { useVideoRecorder } from '../hooks/useVideoRecorder';
import {
  buildAudioDataUri,
  buildVideoDataUri,
  type useVoiceMessenger,
} from '../hooks/useVoiceMessenger';
import type {
  AppLanguage,
  AppRoute,
  Booking,
  ChatBotAction,
  MessengerMessage,
  MessengerRole,
  ReferralProfile,
} from '../types';

interface LiveMessengerSheetProps {
  isOpen: boolean;
  onClose: () => void;
  language: AppLanguage;
  clientName?: string;
  referralProfile?: ReferralProfile;
  nextPendingBooking?: Booking | null;
  onSelectService?: (serviceName: string, barberName?: string) => void;
  onNavigate?: (route: AppRoute) => void;
  messenger: ReturnType<typeof useVoiceMessenger>;
}

interface GifItem {
  id: string;
  title: string;
  category: 'barber' | 'reaction' | 'funny' | 'celebrate';
  url: string;
}

const CURATED_GIFS: GifItem[] = [
  {
    id: 'fade-1',
    title: 'Fresh Fade Cut',
    category: 'barber',
    url: 'https://giphy.com',
  },
  {
    id: 'barber-scissors',
    title: 'Barber Scissors Clean',
    category: 'barber',
    url: 'https://giphy.com',
  },
  {
    id: 'bear-wave',
    title: 'Hola / Saludos',
    category: 'reaction',
    url: '/assets/gifs/bear-wave.png',
  },
  {
    id: 'conceited-reaction',
    title: 'Ooh / Impressed',
    category: 'funny',
    url: '/assets/gifs/conceited-reaction.gif',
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
      hour12: false,
    });
  } catch {
    return '';
  }
}

function renderBoldSegments(line: string) {
  const parts = line.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, i) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={i} className="font-semibold text-catrin-gold-light">
          {part.slice(2, -2)}
        </strong>
      );
    }
    return part;
  });
}

export function LiveMessengerSheet({
  isOpen,
  onClose,
  language,
  clientName,
  referralProfile,
  nextPendingBooking,
  onSelectService,
  onNavigate,
  messenger,
}: LiveMessengerSheetProps) {
  const [textInput, setTextInput] = useState('');
  const [botEnabled, setBotEnabled] = useState(true);
  const [botTyping, setBotTyping] = useState(false);
  const [videoCaption, setVideoCaption] = useState('');
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const [showGifPicker, setShowGifPicker] = useState(false);
  const [activeEmojiCat, setActiveEmojiCat] = useState('barber');
  const [gifCategory, setGifCategory] = useState<'all' | 'barber' | 'reaction' | 'funny' | 'celebrate'>('all');
  const [gifSearchQuery, setGifSearchQuery] = useState('');
  const [chatFilter, setChatFilter] = useState<'all' | 'videos'>('all');
  const [previewRate, setPreviewRate] = useState<number>(1);
  const [previewLoop, setPreviewLoop] = useState<boolean>(true);
  const [isReviewPlaying, setIsReviewPlaying] = useState<boolean>(false);

  const recorder = useMediaRecorder(language);
  const videoRecorder = useVideoRecorder(language);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const textInputRef = useRef<HTMLInputElement | null>(null);
  const recordedReviewRef = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    if (recordedReviewRef.current) {
      recordedReviewRef.current.playbackRate = previewRate;
      recordedReviewRef.current.loop = previewLoop;
    }
  }, [previewRate, previewLoop, videoRecorder.recordedUrl]);

  const { closeCamera } = videoRecorder;
  const { markRead } = messenger;

  useEffect(() => {
    if (!isOpen) {
      closeCamera();
      return;
    }
    markRead();
  }, [isOpen, closeCamera, markRead]);

  useEffect(() => {
    if (isOpen) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [isOpen, messenger.messages.length, botTyping]);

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

  const triggerBotReply = async (promptText: string) => {
    setBotTyping(true);
    try {
      const [reply] = await Promise.all([
        generateChatBotReply(promptText, {
          language,
          clientName,
          referralProfile,
          nextPendingBooking,
        }),
        new Promise((resolve) => window.setTimeout(resolve, 320)),
      ]);
      await messenger.sendBotMessage({
        text: reply.text,
        botActions: reply.actions,
      });
    } finally {
      setBotTyping(false);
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

    const explicitBotCall = /^(\/bot|@bot)\b/i.test(trimmed);
    if (explicitBotCall || (botEnabled && messenger.role === 'client')) {
      await triggerBotReply(trimmed);
    }
  };

  const handleQuickBotPrompt = async (promptText: string) => {
    if (messenger.isSending || botTyping) return;
    setShowEmojiPicker(false);
    setShowGifPicker(false);
    await messenger.sendMessage({ text: promptText });
    await triggerBotReply(promptText);
  };

  const handleBotActionClick = (action: ChatBotAction) => {
    if (action.type === 'map' && action.href) {
      return;
    }
    if (action.type === 'service' && action.serviceName && onSelectService) {
      onSelectService(action.serviceName, action.barberName);
      handleClose();
      return;
    }
    if (action.type === 'book') {
      if (action.barberName && onSelectService) {
        onSelectService('Corte clásico', action.barberName);
      } else if (onNavigate) {
        onNavigate('booking');
      }
      handleClose();
      return;
    }
    if (action.type === 'appointments' && onNavigate) {
      onNavigate('appointments');
      handleClose();
      return;
    }
    if (action.type === 'contact' && onNavigate) {
      onNavigate('contact');
      handleClose();
    }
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
                  {"Catrin Men's Barbershop"}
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

          {/* Header Actions */}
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

            {/* In-Chat Bot Bar */}
            <div className="flex items-center justify-between gap-2 border-b border-[#202c33] bg-[#111b21] px-3 py-1.5 text-[11px]">
              <div className="flex items-center gap-2 min-w-0">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-catrin-gold/40 bg-catrin-gold/15 text-catrin-gold-light">
                  <Bot className="h-3.5 w-3.5" />
                </span>
                <div className="min-w-0">
                  <span className="font-semibold text-catrin-gold-light">Catrin Bot</span>
                  <span className="ml-1.5 hidden text-[#8696a0] sm:inline">
                    {t(language, '· Precios, horarios y citas en el chat', '· Prices, hours & bookings in chat')}
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setBotEnabled((v) => !v)}
                className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[10px] font-semibold transition ${
                  botEnabled
                    ? 'border-catrin-gold/45 bg-catrin-gold/15 text-catrin-gold-light'
                    : 'border-[#2a3942] bg-[#182229] text-[#8696a0] hover:text-[#e9edef]'
                }`}
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    botEnabled ? 'bg-catrin-gold-bright' : 'bg-[#8696a0]'
                  }`}
                />
                <span>
                  {botEnabled
                    ? t(language, 'Bot activo', 'Bot ON')
                    : t(language, 'Bot pausado', 'Bot OFF')}
                </span>
              </button>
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
                    <button
                      type="button"
                      disabled={videoRecorder.isRecording}
                      onClick={() => void videoRecorder.switchCamera()}
                      className="rounded-full bg-[#202c33] p-2 text-[#aebac1] transition hover:text-white disabled:opacity-30"
                      title={t(language, 'Girar cámara', 'Flip camera')}
                    >
                      <FlipHorizontal className="h-4 w-4" />
                    </button>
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
                      <>
                        <video
                          ref={recordedReviewRef}
                          controls
                          playsInline
                          autoPlay
                          loop={previewLoop}
                          src={videoRecorder.recordedUrl}
                          onPlay={() => setIsReviewPlaying(true)}
                          onPause={() => setIsReviewPlaying(false)}
                          onEnded={() => setIsReviewPlaying(false)}
                          className="h-full w-full object-cover bg-black"
                        />
                        {!isReviewPlaying && (
                          <button
                            type="button"
                            onClick={() => void recordedReviewRef.current?.play()}
                            aria-label={t(language, 'Reproducir video', 'Play video')}
                            className="group absolute inset-0 flex items-center justify-center bg-black/35 transition hover:bg-black/20"
                          >
                            <span className="flex h-14 w-14 items-center justify-center rounded-full border-2 border-emerald-400 bg-black/80 text-emerald-300 shadow-2xl transition group-hover:scale-110 group-hover:bg-emerald-500 group-hover:text-white">
                              <Play className="ml-0.5 h-6 w-6 fill-current" />
                            </span>
                          </button>
                        )}
                      </>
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

                  <p className="mt-3 text-center text-xs text-[#8696a0]">
                    {videoRecorder.isRecording
                      ? t(language, 'Grabando video... Toca detener para revisar o enviar', 'Recording video... Tap stop to review or send')
                      : videoRecorder.recordedUrl
                        ? t(language, 'Video listo para revisar o enviar', 'Video ready for playback or send')
                        : t(language, 'Toca el botón rojo para iniciar la grabación', 'Tap red button to start recording')}
                  </p>

                  {videoRecorder.recordedUrl && (
                    <div className="mt-2.5 flex w-full max-w-xs flex-col gap-2">
                      <div className="flex flex-wrap items-center justify-center gap-1.5 text-[11px]">
                        <button
                          type="button"
                          onClick={() => {
                            const el = recordedReviewRef.current;
                            if (!el) return;
                            if (el.paused) {
                              void el.play();
                            } else {
                              el.pause();
                            }
                          }}
                          className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/45 bg-emerald-500/20 px-2.5 py-0.5 font-semibold text-emerald-300 transition hover:bg-emerald-500/30"
                        >
                          {isReviewPlaying ? (
                            <Pause className="h-3 w-3" />
                          ) : (
                            <Play className="h-3 w-3 fill-current" />
                          )}
                          <span>{isReviewPlaying ? t(language, 'Pausar', 'Pause') : t(language, 'Play', 'Play')}</span>
                        </button>
                        {([0.5, 1, 1.25, 1.5, 2] as const).map((spd) => (
                          <button
                            key={spd}
                            type="button"
                            onClick={() => setPreviewRate(spd)}
                            className={`rounded-lg border px-2 py-0.5 font-mono font-semibold tabular-nums transition ${
                              previewRate === spd
                                ? 'border-catrin-gold/50 bg-catrin-gold/20 text-catrin-gold-light'
                                : 'border-white/10 bg-[#202c33] text-[#8696a0] hover:text-white'
                            }`}
                          >
                            {spd}x
                          </button>
                        ))}
                        <button
                          type="button"
                          onClick={() => setPreviewLoop((v) => !v)}
                          title={t(language, 'Bucle', 'Loop')}
                          className={`inline-flex items-center gap-1 rounded-lg border px-2 py-0.5 font-semibold transition ${
                            previewLoop
                              ? 'border-emerald-500/45 bg-emerald-500/20 text-emerald-300'
                              : 'border-white/10 bg-[#202c33] text-[#8696a0] hover:text-white'
                          }`}
                        >
                          <Repeat className="h-3 w-3" />
                          <span>Loop</span>
                        </button>
                      </div>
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

                <div className="flex w-full items-center justify-center gap-6 pb-2">
                  {videoRecorder.recordedUrl ? (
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
                    <>
                      <button
                        type="button"
                        onClick={videoRecorder.closeCamera}
                        className="rounded-full bg-[#202c33] p-3 text-[#aebac1] transition hover:text-white"
                        title={t(language, 'Cancelar', 'Cancel')}
                      >
                        <X className="h-5 w-5" />
                      </button>

                      <button
                        type="button"
                        onClick={() => void handleStopVideoRecording()}
                        className="flex h-16 w-16 items-center justify-center rounded-full bg-red-600 text-white shadow-xl ring-4 ring-red-400/40 transition hover:scale-105 active:scale-95"
                        title={t(language, 'Detener grabación', 'Stop recording')}
                      >
                        <Square className="h-6 w-6 fill-current" />
                      </button>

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
                    <>
                      <button
                        type="button"
                        onClick={videoRecorder.closeCamera}
                        className="rounded-full bg-[#202c33] p-3 text-[#aebac1] transition hover:text-white"
                        title={t(language, 'Cancelar', 'Cancel')}
                      >
                        <X className="h-5 w-5" />
                      </button>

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
                <div className="flex flex-wrap items-center justify-center gap-2">
                  <span className="rounded-lg border border-white/5 bg-[#182229] px-3 py-1 font-sans text-[11px] font-medium tracking-wide text-[#8696a0] shadow-xs uppercase">
                    {t(language, 'HOY · CHAT EN VIVO', 'TODAY · LIVE CHAT')}
                  </span>
                  {messenger.messages.some((m) => Boolean(m.videoBase64) || Boolean(m.isVideo)) && (
                    <div className="inline-flex rounded-lg border border-white/10 bg-[#182229] p-0.5 text-[10px] font-semibold">
                      <button
                        type="button"
                        onClick={() => setChatFilter('all')}
                        className={`rounded-md px-2 py-0.5 transition ${
                          chatFilter === 'all'
                            ? 'bg-[#00a884] text-white'
                            : 'text-[#8696a0] hover:text-[#e9edef]'
                        }`}
                      >
                        {t(language, 'Todos', 'All')}
                      </button>
                      <button
                        type="button"
                        onClick={() => setChatFilter('videos')}
                        className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 transition ${
                          chatFilter === 'videos'
                            ? 'bg-[#00a884] text-white'
                            : 'text-[#8696a0] hover:text-[#e9edef]'
                        }`}
                      >
                        <Video className="h-2.5 w-2.5" />
                        <span>
                          {t(language, 'Videos', 'Videos')} (
                          {
                            messenger.messages.filter(
                              (m) => Boolean(m.videoBase64) || Boolean(m.isVideo)
                            ).length
                          }
                          )
                        </span>
                      </button>
                    </div>
                  )}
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
                  messenger.messages
                    .filter((msg) =>
                      chatFilter === 'videos'
                        ? Boolean(msg.videoBase64) || Boolean(msg.isVideo)
                        : true
                    )
                    .map((msg: MessengerMessage) => {
                      const isBot = msg.senderRole === 'bot';
                      const isMine = !isBot && msg.senderId === messenger.clientId;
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
                                : isBot
                                  ? 'rounded-tl-xs border border-catrin-gold/35 bg-[#182229] text-[#e9edef]'
                                  : 'rounded-tl-xs border border-[#202c33]/60 bg-[#202c33] text-[#e9edef]'
                            }`}
                          >
                            <div className="mb-1 flex items-center justify-between gap-3 text-[11px]">
                              <span
                                className={`inline-flex items-center gap-1 truncate font-semibold ${
                                  isMine
                                    ? 'text-emerald-300'
                                    : isBot
                                      ? 'text-catrin-gold-light'
                                      : msg.senderRole === 'owner'
                                        ? 'text-emerald-400'
                                        : 'text-catrin-gold-light'
                                }`}
                              >
                                {isBot && <Bot className="h-3 w-3 shrink-0" />}
                                <span>{msg.senderName}</span>
                                {msg.senderRole === 'owner' && (
                                  <span className="ml-1 text-[9px] font-normal text-emerald-300/80">
                                    (Barbero)
                                  </span>
                                )}
                                {isBot && (
                                  <span className="ml-1 rounded bg-catrin-gold/15 px-1.5 py-0.2 text-[9px] font-medium text-catrin-gold-bright">
                                    Bot
                                  </span>
                                )}
                              </span>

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

                            {isVideo && videoSrc && (
                              <div className="my-1.5">
                                <VideoPlayerCard
                                  src={videoSrc}
                                  language={language}
                                  compact
                                  title={t(language, 'Video mensaje', 'Video note')}
                                  durationSec={msg.videoDurationSec}
                                  downloadName={`catrin-${msg.id}.webm`}
                                />
                              </div>
                            )}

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
                                <audio
                                  controls
                                  src={audioSrc}
                                  preload="metadata"
                                  className="h-9 w-full rounded-lg outline-none"
                                />
                              </div>
                            )}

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

                            {msg.text && (
                              <p className="mt-0.5 whitespace-pre-wrap break-words text-[13px] leading-relaxed select-text">
                                {isBot ? renderBoldSegments(msg.text) : msg.text}
                              </p>
                            )}

                            {isBot && msg.botActions && msg.botActions.length > 0 && (
                              <div className="mt-2 flex flex-wrap gap-1.5">
                                {msg.botActions.map((act, idx) =>
                                  act.type === 'map' && act.href ? (
                                    <a
                                      key={idx}
                                      href={act.href}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="inline-flex items-center gap-1 rounded-lg border border-catrin-gold/40 bg-catrin-gold/15 px-2.5 py-1 text-[11px] font-semibold text-catrin-gold-light transition hover:bg-catrin-gold/25"
                                    >
                                      <span>{act.label}</span>
                                      <ExternalLink className="h-3 w-3" />
                                    </a>
                                  ) : (
                                    <button
                                      key={idx}
                                      type="button"
                                      onClick={() => handleBotActionClick(act)}
                                      className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-1 text-[11px] font-semibold text-emerald-200 transition hover:bg-emerald-500/25"
                                    >
                                      <span>{act.label}</span>
                                      <ArrowRight className="h-3 w-3" />
                                    </button>
                                  )
                                )}
                              </div>
                            )}

                            <div className="mt-1 flex items-center justify-end gap-1 text-[10px] text-[#8696a0]">
                              <span className="font-mono tabular-nums">{formatMsgTime(msg.createdAt)}</span>
                              {isMine && <CheckCheck className="h-3.5 w-3.5 text-[#53bdeb]" />}
                            </div>
                          </div>
                        </div>
                      );
                    })
                )}

                {botTyping && (
                  <div className="flex w-full items-start">
                    <div className="inline-flex items-center gap-2 rounded-2xl rounded-tl-xs border border-catrin-gold/35 bg-[#182229] px-3 py-2 text-xs text-catrin-gold-light shadow-sm">
                      <Bot className="h-3.5 w-3.5 animate-pulse" />
                      <span>{t(language, 'Catrin Bot está escribiendo...', 'Catrin Bot is typing...')}</span>
                    </div>
                  </div>
                )}

                <div ref={messagesEndRef} />
              </div>
            )}

            {/* Quick Chatbot Prompt Chips */}
            {!videoRecorder.isCameraActive && !recorder.isRecording && (
              <div className="flex items-center gap-1.5 overflow-x-auto border-t border-[#202c33] bg-[#111b21] px-3 py-1.5">
                {[
                  {
                    label: t(language, '✂️ Precios', '✂️ Prices'),
                    prompt: t(language, '¿Qué precios y servicios tienen?', 'What services and prices do you offer?'),
                  },
                  {
                    label: t(language, '🕒 Horarios hoy', '🕒 Open slots'),
                    prompt: t(language, '¿Qué horarios disponibles tienen hoy?', 'What slots are available today?'),
                  },
                  {
                    label: t(language, '💈 Barberos', '💈 Barbers'),
                    prompt: t(language, '¿Qué barberos atienden y qué me recomiendan?', 'Which barbers are available and what do you recommend?'),
                  },
                  {
                    label: t(language, '📍 Ubicación', '📍 Location'),
                    prompt: t(language, '¿Dónde están ubicados y cuál es el horario?', 'Where are you located and what are your hours?'),
                  },
                  {
                    label: t(language, '🎁 Mis puntos', '🎁 My points'),
                    prompt: t(language, '¿Cuántos puntos y código de descuento tengo?', 'What are my loyalty points and referral code?'),
                  },
                ].map((chip) => (
                  <button
                    key={chip.label}
                    type="button"
                    disabled={messenger.isSending || botTyping}
                    onClick={() => void handleQuickBotPrompt(chip.prompt)}
                    className="shrink-0 rounded-full border border-[#2a3942] bg-[#182229] px-2.5 py-1 text-[11px] font-medium text-[#e9edef] transition hover:border-catrin-gold/45 hover:text-catrin-gold-light disabled:opacity-40"
                  >
                    {chip.label}
                  </button>
                ))}
              </div>
            )}

            {(recorder.recorderError || videoRecorder.recorderError || messenger.sendError) && (
              <div className="border-t border-red-500/30 bg-[#3b1219] px-4 py-2 text-xs text-red-200">
                <span>{recorder.recorderError || videoRecorder.recorderError || messenger.sendError}</span>
              </div>
            )}

            {showEmojiPicker && !videoRecorder.isCameraActive && (
              <div className="border-t border-[#202c33] bg-[#1f2c34] p-3 shadow-xl">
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

            {showGifPicker && !videoRecorder.isCameraActive && (
              <div className="border-t border-[#202c33] bg-[#1f2c34] p-3 shadow-xl">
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

            <input
              ref={fileInputRef}
              type="file"
              accept="audio/*,video/*"
              className="hidden"
              onChange={(e) => void handleAttachMediaFile(e)}
            />

            {!videoRecorder.isCameraActive && (
              <div className="border-t border-[#202c33] bg-[#202c33] p-2 sm:p-2.5">
                {recorder.isRecording ? (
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
                  <div className="flex items-center gap-2">
                    <div className="flex min-w-0 flex-1 items-center gap-1.5 rounded-2xl bg-[#2a3942] px-2.5 py-1.5 text-white">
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

                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        title={t(language, 'Adjuntar audio o video', 'Attach audio or video')}
                        className="rounded-full p-1.5 text-[#8696a0] transition hover:text-[#e9edef]"
                      >
                        <Paperclip className="h-4 w-4" />
                      </button>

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

                    <button
                      type="button"
                      onClick={() => void handleOpenVideoCamera()}
                      className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#182229] border border-[#2a3942] text-emerald-400 hover:text-emerald-300 hover:bg-[#202c33] shadow-md transition-all hover:scale-105 active:scale-95"
                      title={t(language, 'Grabar video mensaje', 'Record video message')}
                      aria-label={t(language, 'Grabar video mensaje', 'Record video message')}
                    >
                      <Video className="h-5 w-5" />
                    </button>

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
