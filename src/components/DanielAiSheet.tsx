import { useEffect, useRef, useState } from 'react';
import {
  AudioLines,
  CalendarPlus,
  Copy,
  FileAudio,
  Loader2,
  MapPin,
  Mic,
  RotateCcw,
  Scissors,
  Send,
  Sparkles,
  Square,
  Volume2,
  X,
} from 'lucide-react';
import { BarbershopCatalog } from '../data/catalog';
import { AppStrings, t } from '../data/localization';
import type {
  AiHistoryRecord,
  AppLanguage,
  CatrinAiModelMode,
  CatrinVoicePersona,
  DanielMessage,
  MapsGroundingSource,
} from '../types';

interface DanielAiSheetProps {
  isOpen: boolean;
  onClose: () => void;
  language: AppLanguage;
  userCoords: [number, number] | null;
  initialPrompt: string | null;
  initialUseMaps: boolean;
  onClearInitialPrompt: () => void;
  onSelectService: (serviceName: string) => void;
  onOpenBooking: () => void;
  onSaveAiRecord: (record: Omit<AiHistoryRecord, 'id' | 'createdAt'>) => void;
  userId: string;
  onCopyText: (text: string, label?: string) => void;
}

const VOICES: Array<{ id: CatrinVoicePersona; labelEs: string; labelEn: string }> = [
  { id: 'Fenrir', labelEs: 'Fenrir (Grave)', labelEn: 'Fenrir (Deep)' },
  { id: 'Charon', labelEs: 'Charon (Clásico)', labelEn: 'Charon (Classic)' },
  { id: 'Puck', labelEs: 'Puck (Ágil)', labelEn: 'Puck (Upbeat)' },
  { id: 'Aoede', labelEs: 'Aoede (Cálido)', labelEn: 'Aoede (Warm)' },
];

function createWelcomeMessage(language: AppLanguage): DanielMessage {
  return {
    id: 'daniel-welcome',
    fromUser: false,
    text: t(
      language,
      '¡Qué tal! Soy Daniel, tu concierge en Catrin Men’s Barbershop. Puedo recomendarte cortes según tu rostro, resolver dudas de horarios en Puerto Peñasco, usar Google Maps o transcribir notas de voz.',
      'Hey there! I am Daniel, your concierge at Catrin Men’s Barbershop. I can recommend cuts, answer Puerto Peñasco shop questions, look up Google Maps places, or transcribe voice notes.'
    ),
  };
}

export function DanielAiSheet({
  isOpen,
  onClose,
  language,
  userCoords,
  initialPrompt,
  initialUseMaps,
  onClearInitialPrompt,
  onSelectService,
  onOpenBooking,
  onSaveAiRecord,
  userId,
  onCopyText,
}: DanielAiSheetProps) {
  const [messages, setMessages] = useState<DanielMessage[]>(() => [createWelcomeMessage(language)]);
  const [input, setInput] = useState('');
  const [modelMode, setModelMode] = useState<CatrinAiModelMode>('FLASH_BALANCED');
  const [useMapsGrounding, setUseMapsGrounding] = useState(false);
  const [voiceStudioOpen, setVoiceStudioOpen] = useState(false);
  const [selectedVoice, setSelectedVoice] = useState<CatrinVoicePersona>('Fenrir');
  const [isStreaming, setIsStreaming] = useState(false);

  // Audio transcription state
  const [isRecording, setIsRecording] = useState(false);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [transcriptBanner, setTranscriptBanner] = useState<string | null>(null);
  const [audioError, setAudioError] = useState<string | null>(null);

  // TTS state
  const [ttsLoadingId, setTtsLoadingId] = useState<string | null>(null);
  const [ttsAudioUrl, setTtsAudioUrl] = useState<string | null>(null);

  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordedChunksRef = useRef<BlobPart[]>([]);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const audioPlayerRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isOpen]);

  useEffect(() => {
    return () => {
      if (ttsAudioUrl) {
        URL.revokeObjectURL(ttsAudioUrl);
      }
    };
  }, [ttsAudioUrl]);

  const sendMessage = async (
    rawText: string,
    overrideMaps?: boolean,
    explicitKind?: 'CHAT' | 'MAPS' | 'TRANSCRIPT'
  ) => {
    const trimmed = rawText.trim();
    if (!trimmed || isStreaming) return;

    const mapsActive = overrideMaps ?? useMapsGrounding;
    const userMsg: DanielMessage = {
      id: `u-${Date.now()}`,
      fromUser: true,
      text: trimmed,
    };
    const botId = `b-${Date.now() + 1}`;
    const placeholderBot: DanielMessage = {
      id: botId,
      fromUser: false,
      text: '',
      isStreaming: true,
      modelLabel: modelMode === 'FLASH_FAST' ? 'Gemini 3.1 Flash Lite' : 'Gemini 4 Flash',
    };

    const historySnapshot = messages
      .filter((m) => m.id !== 'daniel-welcome' && m.text.trim().length > 0)
      .slice(-10)
      .map((m) => ({ fromUser: m.fromUser, text: m.text }));

    setMessages((prev) => [...prev, userMsg, placeholderBot]);
    setInput('');
    setIsStreaming(true);
    setAudioError(null);

    let fullText = '';
    let latestSources: MapsGroundingSource[] = [];

    try {
      const response = await fetch('/api/ai/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: trimmed,
          language,
          modelMode,
          useMapsGrounding: mapsActive,
          userLat: userCoords?.[0] ?? BarbershopCatalog.flagshipLocations[0].latitude,
          userLng: userCoords?.[1] ?? BarbershopCatalog.flagshipLocations[0].longitude,
          history: historySnapshot,
        }),
      });

      if (!response.ok) {
        const errBody = (await response.json().catch(() => ({}))) as { error?: string };
        throw new Error(errBody.error || `HTTP ${response.status}`);
      }

      const reader = response.body?.getReader();
      if (!reader) {
        throw new Error('Streaming unavailable');
      }

      const decoder = new TextDecoder();
      let buffer = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const events = buffer.split('\n\n');
        buffer = events.pop() ?? '';

        for (const evt of events) {
          const line = evt
            .split('\n')
            .find((l) => l.startsWith('data:'));
          if (!line) continue;
          const jsonStr = line.slice(5).trim();
          if (!jsonStr) continue;

          const parsed = JSON.parse(jsonStr) as {
            delta?: string;
            mapsSources?: MapsGroundingSource[];
            done?: boolean;
            error?: string;
          };

          if (parsed.error) {
            throw new Error(parsed.error);
          }

          if (parsed.delta) {
            fullText += parsed.delta;
          }
          if (Array.isArray(parsed.mapsSources)) {
            latestSources = parsed.mapsSources;
          }

          setMessages((prev) =>
            prev.map((m) =>
              m.id === botId
                ? {
                    ...m,
                    text: fullText,
                    mapsSources: latestSources.length > 0 ? latestSources : undefined,
                  }
                : m
            )
          );
        }
      }

      const lowerQuery = `${trimmed} ${fullText}`.toLowerCase();
      const showServicesShortcut =
        /servicio|precio|corte|barba|service|price|cut|beard/.test(lowerQuery);
      const showBookingShortcut =
        /reserv|cita|agend|hora|book|appointment|schedule|slot/.test(lowerQuery);

      const finalText =
        fullText.trim() ||
        t(
          language,
          'Estoy aquí para ayudarte con tu estilo o tu cita en Catrin.',
          'I am here to help with your cut or booking at Catrin.'
        );

      setMessages((prev) =>
        prev.map((m) =>
          m.id === botId
            ? {
                ...m,
                text: finalText,
                isStreaming: false,
                mapsSources: latestSources.length > 0 ? latestSources : undefined,
                showServicesShortcut,
                showBookingShortcut,
              }
            : m
        )
      );

      onSaveAiRecord({
        userId,
        kind: explicitKind || (mapsActive ? 'MAPS' : 'CHAT'),
        prompt: trimmed,
        response: finalText,
        modelId: modelMode === 'FLASH_FAST' ? 'gemini-3.1-flash-lite' : 'gemini-4-hydrogen',
      });
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : t(language, 'No se pudo conectar con Daniel.', 'Unable to reach Daniel right now.');
      setMessages((prev) =>
        prev.map((m) =>
          m.id === botId
            ? {
                ...m,
                text: `${t(language, 'Aviso:', 'Notice:')} ${msg}`,
                isStreaming: false,
              }
            : m
        )
      );
    } finally {
      setIsStreaming(false);
    }
  };

  useEffect(() => {
    if (isOpen && initialPrompt) {
      if (initialUseMaps) {
        setUseMapsGrounding(true);
      }
      const promptToSend = initialPrompt;
      const mapsFlag = initialUseMaps;
      onClearInitialPrompt();
      void sendMessage(promptToSend, mapsFlag, mapsFlag ? 'MAPS' : 'CHAT');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, initialPrompt, initialUseMaps]);

  const blobToBase64 = (blob: Blob): Promise<string> =>
    new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => {
        const result = String(reader.result || '');
        const idx = result.indexOf(',');
        resolve(idx >= 0 ? result.slice(idx + 1) : result);
      };
      reader.onerror = () => reject(new Error('File read failed'));
      reader.readAsDataURL(blob);
    });

  const transcribeBlob = async (blob: Blob, mimeType: string) => {
    setIsTranscribing(true);
    setAudioError(null);
    try {
      const audioBase64 = await blobToBase64(blob);
      const res = await fetch('/api/ai/transcribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          audioBase64,
          mimeType: mimeType || 'audio/webm',
          language,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { text?: string; error?: string };
      if (!res.ok || !data.text) {
        throw new Error(data.error || `HTTP ${res.status}`);
      }
      setTranscriptBanner(data.text);
      onSaveAiRecord({
        userId,
        kind: 'TRANSCRIPT',
        prompt: 'Audio voice note',
        response: data.text,
        modelId: 'gemini-3.5-transcribe',
      });
    } catch (err) {
      setAudioError(
        err instanceof Error
          ? err.message
          : t(language, 'No se pudo transcribir el audio.', 'Could not transcribe audio.')
      );
    } finally {
      setIsTranscribing(false);
    }
  };

  const toggleRecording = async () => {
    if (isRecording && mediaRecorderRef.current) {
      mediaRecorderRef.current.stop();
      setIsRecording(false);
      return;
    }

    setAudioError(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setAudioError(
        t(
          language,
          'Tu navegador no permite micrófono aquí; puedes subir un archivo de audio.',
          'Microphone capture is unavailable here; you can upload an audio file instead.'
        )
      );
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : 'audio/webm';
      const recorder = new MediaRecorder(stream, { mimeType });
      recordedChunksRef.current = [];

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) recordedChunksRef.current.push(ev.data);
      };
      recorder.onstop = () => {
        stream.getTracks().forEach((track) => track.stop());
        const blob = new Blob(recordedChunksRef.current, { type: recorder.mimeType || 'audio/webm' });
        if (blob.size > 0) {
          void transcribeBlob(blob, recorder.mimeType || 'audio/webm');
        }
      };

      mediaRecorderRef.current = recorder;
      recorder.start();
      setIsRecording(true);
    } catch {
      setAudioError(
        t(
          language,
          'Permiso de micrófono denegado. Puedes subir un archivo de audio.',
          'Microphone permission denied. You can upload an audio file instead.'
        )
      );
    }
  };

  const handleAudioFileUpload = (ev: React.ChangeEvent<HTMLInputElement>) => {
    const file = ev.target.files?.[0];
    ev.target.value = '';
    if (!file) return;
    void transcribeBlob(file, file.type || 'audio/mp3');
  };

  const speakMessage = async (msg: DanielMessage) => {
    if (!msg.text || ttsLoadingId) return;
    setTtsLoadingId(msg.id);
    setAudioError(null);
    try {
      const res = await fetch('/api/ai/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: msg.text,
          voiceName: selectedVoice,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        audioBase64?: string;
        mimeType?: string;
        error?: string;
      };
      if (!res.ok || !data.audioBase64) {
        throw new Error(data.error || `HTTP ${res.status}`);
      }

      const byteChars = atob(data.audioBase64);
      const byteArr = new Uint8Array(byteChars.length);
      for (let i = 0; i < byteChars.length; i++) {
        byteArr[i] = byteChars.charCodeAt(i);
      }
      const blob = new Blob([byteArr], { type: data.mimeType || 'audio/wav' });
      if (ttsAudioUrl) URL.revokeObjectURL(ttsAudioUrl);
      const nextUrl = URL.createObjectURL(blob);
      setTtsAudioUrl(nextUrl);

      setTimeout(() => {
        audioPlayerRef.current?.play().catch(() => {
          // User can tap play on inline player if autoplay blocked
        });
      }, 40);
    } catch (err) {
      setAudioError(
        err instanceof Error
          ? err.message
          : t(language, 'Error al sintetizar voz.', 'Speech synthesis failed.')
      );
    } finally {
      setTtsLoadingId(null);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/70 backdrop-blur-sm">
      <div
        className="flex h-full w-full max-w-xl flex-col border-l border-catrin-gold/25 bg-catrin-charcoal text-catrin-cream shadow-2xl"
        role="dialog"
        aria-modal="true"
        aria-label={t(language, 'Asistente Daniel IA', 'Daniel AI Concierge')}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-white/10 bg-catrin-ink/90 px-4 py-3.5">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl border border-catrin-gold/40 bg-catrin-panel text-catrin-gold-bright">
              <Sparkles className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="font-display text-lg text-catrin-cream">Daniel</h2>
                <span className="rounded-md border border-catrin-gold/30 bg-catrin-gold/10 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-catrin-gold-light">
                  Concierge
                </span>
              </div>
              <p className="text-xs text-catrin-muted">
                {t(
                  language,
                  'Estilismo, citas, voz y ubicación en Puerto Peñasco',
                  'Styling, bookings, voice notes & Puerto Peñasco Maps'
                )}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                setMessages([createWelcomeMessage(language)]);
                setTranscriptBanner(null);
                setAudioError(null);
              }}
              title={t(language, 'Reiniciar conversación', 'Reset conversation')}
              className="rounded-xl border border-white/10 bg-catrin-panel p-2 text-catrin-muted transition hover:border-catrin-gold/40 hover:text-catrin-cream"
            >
              <RotateCcw className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label={t(language, 'Cerrar Daniel', 'Close Daniel')}
              className="rounded-xl border border-white/10 bg-catrin-panel p-2 text-catrin-muted transition hover:border-catrin-gold/40 hover:text-catrin-cream"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Mode & Grounding Bar */}
        <div className="flex flex-wrap items-center gap-2 border-b border-white/10 bg-catrin-panel/80 px-4 py-2.5 text-xs">
          <div className="flex rounded-xl border border-white/10 bg-catrin-ink p-0.5">
            <button
              type="button"
              onClick={() => setModelMode('FLASH_FAST')}
              className={`rounded-lg px-2.5 py-1 font-medium transition ${
                modelMode === 'FLASH_FAST'
                  ? 'bg-catrin-gold/20 text-catrin-gold-light'
                  : 'text-catrin-muted hover:text-catrin-cream'
              }`}
            >
              Lite 3.1
            </button>
            <button
              type="button"
              onClick={() => setModelMode('FLASH_BALANCED')}
              className={`rounded-lg px-2.5 py-1 font-medium transition ${
                modelMode === 'FLASH_BALANCED'
                  ? 'bg-catrin-gold/20 text-catrin-gold-light'
                  : 'text-catrin-muted hover:text-catrin-cream'
              }`}
            >
              Flash 4
            </button>
          </div>

          <button
            type="button"
            onClick={() => setUseMapsGrounding((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1 font-medium transition ${
              useMapsGrounding
                ? 'border-catrin-gold/50 bg-catrin-gold/15 text-catrin-gold-light'
                : 'border-white/10 bg-catrin-ink text-catrin-muted hover:text-catrin-cream'
            }`}
          >
            <MapPin className="h-3.5 w-3.5" />
            Maps Data
          </button>

          <button
            type="button"
            onClick={() => setVoiceStudioOpen((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1 font-medium transition ${
              voiceStudioOpen
                ? 'border-catrin-gold/50 bg-catrin-gold/15 text-catrin-gold-light'
                : 'border-white/10 bg-catrin-ink text-catrin-muted hover:text-catrin-cream'
            }`}
          >
            <AudioLines className="h-3.5 w-3.5" />
            {t(language, 'Estudio Voz', 'Voice Studio')}
          </button>
        </div>

        {/* Voice Studio Panel */}
        {voiceStudioOpen && (
          <div className="border-b border-white/10 bg-catrin-ink/80 px-4 py-3 text-xs">
            <div className="mb-2 flex items-center justify-between">
              <span className="font-semibold uppercase tracking-wider text-catrin-gold-bright">
                {t(language, 'Voz de Daniel (TTS)', 'Daniel Voice Persona (TTS)')}
              </span>
              <span className="text-catrin-muted">
                {t(language, 'Toca el altavoz en cualquier respuesta', 'Tap speaker on any reply')}
              </span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {VOICES.map((voice) => (
                <button
                  key={voice.id}
                  type="button"
                  onClick={() => setSelectedVoice(voice.id)}
                  className={`rounded-lg border px-2.5 py-1 transition ${
                    selectedVoice === voice.id
                      ? 'border-catrin-gold/50 bg-catrin-gold/15 text-catrin-gold-light'
                      : 'border-white/10 bg-catrin-panel text-catrin-warm hover:border-white/25'
                  }`}
                >
                  {language === 'ES' ? voice.labelEs : voice.labelEn}
                </button>
              ))}
            </div>
            {ttsAudioUrl && (
              <div className="mt-2.5">
                <audio ref={audioPlayerRef} controls src={ttsAudioUrl} className="h-8 w-full" />
              </div>
            )}
          </div>
        )}

        {/* Messages */}
        <div className="flex-1 space-y-4 overflow-y-auto px-4 py-4">
          {messages.map((msg) => (
            <div
              key={msg.id}
              className={`flex flex-col ${msg.fromUser ? 'items-end' : 'items-start'}`}
            >
              <div
                className={`max-w-[90%] rounded-2xl px-4 py-3 text-sm leading-relaxed ${
                  msg.fromUser
                    ? 'border border-catrin-gold/40 bg-catrin-gold/15 text-catrin-cream'
                    : 'border border-white/10 bg-catrin-panel text-catrin-warm'
                }`}
              >
                <div className="whitespace-pre-wrap">
                  {msg.text || (msg.isStreaming ? t(language, 'Pensando...', 'Thinking...') : '')}
                </div>

                {!msg.fromUser && !msg.isStreaming && msg.text && (
                  <div className="mt-2.5 flex flex-wrap items-center gap-2 border-t border-white/10 pt-2 text-[11px] text-catrin-muted">
                    {msg.modelLabel && <span>{msg.modelLabel}</span>}
                    <button
                      type="button"
                      onClick={() => speakMessage(msg)}
                      disabled={ttsLoadingId === msg.id}
                      className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-catrin-ink px-2 py-0.5 text-catrin-gold-bright transition hover:border-catrin-gold/40"
                    >
                      {ttsLoadingId === msg.id ? (
                        <Loader2 className="h-3 w-3 animate-spin" />
                      ) : (
                        <Volume2 className="h-3 w-3" />
                      )}
                      {t(language, 'Escuchar', 'Listen')}
                    </button>
                    <button
                      type="button"
                      onClick={() => onCopyText(msg.text)}
                      className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-catrin-ink px-2 py-0.5 text-catrin-warm hover:text-catrin-cream"
                    >
                      <Copy className="h-3 w-3" />
                      {t(language, 'Copiar', 'Copy')}
                    </button>
                  </div>
                )}
              </div>

              {/* Google Maps Grounding Attribution + Places */}
              {msg.mapsSources && msg.mapsSources.length > 0 && (
                <div className="mt-2 w-full max-w-[90%] rounded-2xl border border-catrin-gold/25 bg-catrin-ink/90 p-3">
                  <div className="mb-2 flex items-center justify-between text-[11px]">
                    <span className="font-semibold uppercase tracking-wider text-catrin-gold-bright">
                      Google Maps
                    </span>
                    <span className="text-catrin-muted">
                      {t(language, 'Lugares verificados', 'Verified places')}
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {msg.mapsSources.map((src) => (
                      <a
                        key={src.uri}
                        href={src.uri}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-catrin-panel px-2.5 py-1.5 text-xs text-catrin-cream transition hover:border-catrin-gold/50"
                      >
                        <MapPin className="h-3.5 w-3.5 text-catrin-gold-bright" />
                        <span>{src.title}</span>
                      </a>
                    ))}
                  </div>
                </div>
              )}

              {/* Interactive Service Cards Shortcut */}
              {msg.showServicesShortcut && !msg.isStreaming && (
                <div className="mt-2 grid w-full max-w-[90%] grid-cols-2 gap-2">
                  {BarbershopCatalog.services.map((svc) => (
                    <button
                      key={svc.name}
                      type="button"
                      onClick={() => {
                        onSelectService(svc.name);
                        onClose();
                      }}
                      className="flex flex-col items-start rounded-xl border border-catrin-gold/25 bg-catrin-ink p-2.5 text-left transition hover:border-catrin-gold/60"
                    >
                      <div className="flex w-full items-center justify-between text-xs font-semibold text-catrin-cream">
                        <span>{AppStrings.serviceDisplayName(language, svc.name)}</span>
                        <span className="text-catrin-gold-light tabular-nums">${svc.priceUsd}</span>
                      </div>
                      <span className="mt-0.5 text-[11px] text-catrin-muted">{svc.durationLabel}</span>
                    </button>
                  ))}
                </div>
              )}

              {/* Booking Shortcut */}
              {msg.showBookingShortcut && !msg.isStreaming && (
                <button
                  type="button"
                  onClick={() => {
                    onOpenBooking();
                    onClose();
                  }}
                  className="mt-2 inline-flex items-center gap-2 rounded-xl border border-catrin-gold/45 bg-catrin-gold/15 px-3.5 py-2 text-xs font-semibold text-catrin-gold-light transition hover:bg-catrin-gold/25"
                >
                  <CalendarPlus className="h-3.5 w-3.5" />
                  {t(language, 'Ir al formulario de reserva', 'Go to booking form')}
                </button>
              )}
            </div>
          ))}
          <div ref={messagesEndRef} />
        </div>

        {/* Transcript Banner & Audio Errors */}
        {transcriptBanner && (
          <div className="mx-4 mb-2 rounded-2xl border border-catrin-gold/35 bg-catrin-panel p-3 text-xs">
            <div className="mb-1 flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-catrin-gold-bright">
              <span>{t(language, 'Transcripción de voz', 'Voice Transcript')}</span>
              <button
                type="button"
                onClick={() => setTranscriptBanner(null)}
                className="text-catrin-muted hover:text-catrin-cream"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
            <p className="mb-2 text-catrin-cream">{transcriptBanner}</p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => {
                  const text = transcriptBanner;
                  setTranscriptBanner(null);
                  void sendMessage(text, useMapsGrounding, 'TRANSCRIPT');
                }}
                className="catrin-gold-btn rounded-lg px-2.5 py-1 font-semibold"
              >
                {t(language, 'Enviar a Daniel', 'Send to Daniel')}
              </button>
              <button
                type="button"
                onClick={() => {
                  setInput(transcriptBanner);
                  setTranscriptBanner(null);
                }}
                className="rounded-lg border border-white/15 px-2.5 py-1 text-catrin-warm hover:text-catrin-cream"
              >
                {t(language, 'Editar', 'Edit')}
              </button>
              <button
                type="button"
                onClick={() => onCopyText(transcriptBanner)}
                className="rounded-lg border border-white/15 px-2.5 py-1 text-catrin-warm hover:text-catrin-cream"
              >
                {t(language, 'Copiar', 'Copy')}
              </button>
            </div>
          </div>
        )}

        {audioError && (
          <div className="mx-4 mb-2 rounded-xl border border-catrin-error/40 bg-catrin-error/10 px-3 py-2 text-xs text-catrin-error">
            {audioError}
          </div>
        )}

        {/* Quick Prompts + Input */}
        <div className="border-t border-white/10 bg-catrin-ink/95 p-3.5">
          <div className="mb-2.5 flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() =>
                sendMessage(
                  t(
                    language,
                    '¿Qué servicios, precios y barberos tienen disponibles?',
                    'What services, prices, and barbers do you have available?'
                  )
                )
              }
              className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-catrin-panel px-2.5 py-1 text-xs text-catrin-warm transition hover:border-catrin-gold/40 hover:text-catrin-cream"
            >
              <Scissors className="h-3 w-3 text-catrin-gold-bright" />
              {t(language, 'Servicios', 'Services')}
            </button>
            <button
              type="button"
              onClick={() => {
                setUseMapsGrounding(true);
                void sendMessage(
                  t(
                    language,
                    '¿Cómo llegar a Catrin Men’s Barber Shop en Av. Coahuila 444 Puerto Peñasco y qué hay cerca?',
                    'How do I get to Catrin Men’s Barber Shop at Av. Coahuila 444 Puerto Peñasco and what is nearby?'
                  ),
                  true,
                  'MAPS'
                );
              }}
              className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-catrin-panel px-2.5 py-1 text-xs text-catrin-warm transition hover:border-catrin-gold/40 hover:text-catrin-cream"
            >
              <MapPin className="h-3 w-3 text-catrin-gold-bright" />
              {t(language, 'Maps cerca', 'Maps nearby')}
            </button>
            <button
              type="button"
              onClick={() =>
                sendMessage(
                  t(
                    language,
                    'Recomiéndame un corte y arreglo de barba según rostro ovalado o cuadrado.',
                    'Recommend a haircut and beard style for an oval or square face shape.'
                  )
                )
              }
              className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-catrin-panel px-2.5 py-1 text-xs text-catrin-warm transition hover:border-catrin-gold/40 hover:text-catrin-cream"
            >
              <Sparkles className="h-3 w-3 text-catrin-gold-bright" />
              {t(language, 'Asesoría', 'Style advice')}
            </button>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void sendMessage(input);
            }}
            className="flex items-center gap-2"
          >
            <input
              ref={fileInputRef}
              type="file"
              accept="audio/*"
              onChange={handleAudioFileUpload}
              className="hidden"
            />
            <button
              type="button"
              onClick={toggleRecording}
              disabled={isTranscribing}
              title={
                isRecording
                  ? t(language, 'Detener grabación', 'Stop recording')
                  : t(language, 'Grabar nota de voz', 'Record voice note')
              }
              className={`rounded-xl border p-2.5 transition ${
                isRecording
                  ? 'border-catrin-error/60 bg-catrin-error/15 text-catrin-error'
                  : 'border-white/10 bg-catrin-panel text-catrin-warm hover:border-catrin-gold/40 hover:text-catrin-cream'
              }`}
            >
              {isTranscribing ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : isRecording ? (
                <Square className="h-4 w-4" />
              ) : (
                <Mic className="h-4 w-4" />
              )}
            </button>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={isTranscribing}
              title={t(language, 'Subir audio para transcribir', 'Upload audio file')}
              className="rounded-xl border border-white/10 bg-catrin-panel p-2.5 text-catrin-warm transition hover:border-catrin-gold/40 hover:text-catrin-cream"
            >
              <FileAudio className="h-4 w-4" />
            </button>
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={t(
                language,
                'Pregúntale a Daniel sobre cortes, citas o ubicación...',
                'Ask Daniel about cuts, bookings, or directions...'
              )}
              className="min-w-0 flex-1 rounded-xl border border-white/10 bg-catrin-input px-3.5 py-2.5 text-sm text-catrin-cream placeholder:text-catrin-muted focus:border-catrin-gold/60 focus:outline-none"
            />
            <button
              type="submit"
              disabled={!input.trim() || isStreaming}
              aria-label={t(language, 'Enviar mensaje', 'Send message')}
              className="catrin-gold-btn rounded-xl p-2.5 transition disabled:opacity-45"
            >
              {isStreaming ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Send className="h-4 w-4" />
              )}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
