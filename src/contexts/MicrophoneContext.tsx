import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import type { AppLanguage } from '../types';

export interface RecordedAudioResult {
  blob: Blob;
  mimeType: string;
  durationSec: number;
  base64: string;
}

export type MicrophonePermissionStatus =
  | 'checking'
  | 'granted'
  | 'prompt'
  | 'denied'
  | 'unsupported';

const WAVEFORM_BAR_COUNT = 24;
const IDLE_WAVEFORM = Array.from({ length: WAVEFORM_BAR_COUNT }, () => 10);

const MIME_CANDIDATES = [
  'audio/webm;codecs=opus',
  'audio/webm',
  'audio/mp4',
  'audio/ogg;codecs=opus',
];

function pickMimeType(): string {
  if (typeof MediaRecorder === 'undefined' || typeof MediaRecorder.isTypeSupported !== 'function') {
    return '';
  }
  for (const candidate of MIME_CANDIDATES) {
    try {
      if (MediaRecorder.isTypeSupported(candidate)) {
        return candidate;
      }
    } catch {
      // Ignore unsupported check
    }
  }
  return '';
}

export function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = reader.result;
      if (typeof result !== 'string') {
        reject(new Error('Invalid file reader output'));
        return;
      }
      const commaIdx = result.indexOf(',');
      resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
    };
    reader.onerror = () => reject(reader.error || new Error('Failed to read audio blob'));
    reader.readAsDataURL(blob);
  });
}

// Module-level persistent singleton references so React StrictMode double-mounts
// and component/drawer unmounts never drop or re-prompt the microphone stream.
let persistentStream: MediaStream | null = null;
let persistentRecorder: MediaRecorder | null = null;
let inFlightStreamPromise: Promise<MediaStream | null> | null = null;
let startupAttempted = false;

function hasLiveAudioTrack(stream: MediaStream | null): stream is MediaStream {
  if (!stream || !stream.active) return false;
  return stream.getAudioTracks().some((track) => track.readyState === 'live');
}

function createMediaRecorderForStream(stream: MediaStream): MediaRecorder {
  const chosenMime = pickMimeType();
  try {
    return chosenMime ? new MediaRecorder(stream, { mimeType: chosenMime }) : new MediaRecorder(stream);
  } catch {
    return new MediaRecorder(stream);
  }
}

export interface MicrophoneContextValue {
  permissionStatus: MicrophonePermissionStatus;
  isMicReady: boolean;
  isRecording: boolean;
  isStarting: boolean;
  elapsedSec: number;
  audioLevel: number;
  waveformBars: number[];
  recorderError: string | null;
  clearError: () => void;
  ensureMicStream: (language?: AppLanguage) => Promise<MediaStream | null>;
  startRecording: (language?: AppLanguage) => Promise<boolean>;
  stopRecording: (language?: AppLanguage) => Promise<RecordedAudioResult | null>;
  start: (language?: AppLanguage) => Promise<boolean>;
  stop: (language?: AppLanguage) => Promise<RecordedAudioResult | null>;
  cancelRecording: () => void;
}

const MicrophoneContext = createContext<MicrophoneContextValue | null>(null);

export function MicrophoneProvider({ children }: { children: ReactNode }) {
  const [permissionStatus, setPermissionStatus] = useState<MicrophonePermissionStatus>(() => {
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      return 'unsupported';
    }
    return hasLiveAudioTrack(persistentStream) ? 'granted' : 'checking';
  });
  const [isMicReady, setIsMicReady] = useState<boolean>(() => hasLiveAudioTrack(persistentStream));
  const [isRecording, setIsRecording] = useState(false);
  const [isStarting, setIsStarting] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [audioLevel, setAudioLevel] = useState(0);
  const [waveformBars, setWaveformBars] = useState<number[]>(IDLE_WAVEFORM);
  const [recorderError, setRecorderError] = useState<string | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);
  const timerRef = useRef<number | null>(null);
  const rafRef = useRef<number | null>(null);
  const lastSampleTimeRef = useRef<number>(0);
  const startedAtRef = useRef<number>(0);
  const mimeTypeRef = useRef<string>('audio/webm');
  const cancelledRef = useRef<boolean>(false);
  const resolveStopRef = useRef<((res: RecordedAudioResult | null) => void) | null>(null);

  const audioCtxRef = useRef<AudioContext | null>(null);
  const sourceNodeRef = useRef<MediaStreamAudioSourceNode | null>(null);
  const analyserNodeRef = useRef<AnalyserNode | null>(null);

  const stopAudioMeter = useCallback(() => {
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    try {
      sourceNodeRef.current?.disconnect();
    } catch {
      // Ignore disconnect errors
    }
    try {
      analyserNodeRef.current?.disconnect();
    } catch {
      // Ignore disconnect errors
    }
    sourceNodeRef.current = null;
    analyserNodeRef.current = null;
    if (audioCtxRef.current && audioCtxRef.current.state === 'running') {
      void audioCtxRef.current.suspend().catch(() => {});
    }
    setAudioLevel(0);
    setWaveformBars(IDLE_WAVEFORM);
  }, []);

  const startAudioMeter = useCallback((stream: MediaStream) => {
    stopAudioMeter();

    startedAtRef.current = Date.now();
    timerRef.current = window.setInterval(() => {
      setElapsedSec(Math.max(0, Math.floor((Date.now() - startedAtRef.current) / 1000)));
    }, 250);

    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;

      if (!AudioCtx) {
        throw new Error('AudioContext unavailable');
      }

      if (!audioCtxRef.current || audioCtxRef.current.state === 'closed') {
        audioCtxRef.current = new AudioCtx();
      }
      const audioCtx = audioCtxRef.current;
      if (audioCtx.state === 'suspended') {
        void audioCtx.resume().catch(() => {});
      }

      const source = audioCtx.createMediaStreamSource(stream);
      const analyser = audioCtx.createAnalyser();
      analyser.fftSize = 64;
      analyser.smoothingTimeConstant = 0.72;
      source.connect(analyser);

      sourceNodeRef.current = source;
      analyserNodeRef.current = analyser;

      const freqData = new Uint8Array(analyser.frequencyBinCount);
      const timeData = new Uint8Array(analyser.fftSize);
      lastSampleTimeRef.current = 0;

      const tick = (now: number) => {
        if (!analyserNodeRef.current) return;
        if (now - lastSampleTimeRef.current >= 45) {
          lastSampleTimeRef.current = now;
          analyser.getByteFrequencyData(freqData);
          analyser.getByteTimeDomainData(timeData);

          // Compute RMS amplitude from time domain so quiet speech still animates cleanly
          let sumSq = 0;
          for (let i = 0; i < timeData.length; i++) {
            const normalized = (timeData[i] - 128) / 128;
            sumSq += normalized * normalized;
          }
          const rms = Math.sqrt(sumSq / timeData.length);
          const rmsBoost = Math.min(100, Math.round(rms * 320));

          const bars: number[] = [];
          const usableBins = Math.min(freqData.length - 1, 20);
          let peak = 0;

          for (let i = 0; i < WAVEFORM_BAR_COUNT; i++) {
            // Mirror low-to-mid voice frequencies symmetrically around center
            const distFromCenter = Math.abs(i - (WAVEFORM_BAR_COUNT - 1) / 2) / ((WAVEFORM_BAR_COUNT - 1) / 2);
            const binIndex = Math.min(usableBins, Math.max(1, Math.round(distFromCenter * usableBins)));
            const freqVal = freqData[binIndex] / 255;
            const envelope = 1 - distFromCenter * 0.28;
            const combined = Math.max(freqVal * 100 * envelope, rmsBoost * envelope * (0.65 + (i % 3) * 0.15));
            const height = Math.max(12, Math.min(100, Math.round(combined)));
            if (height > peak) peak = height;
            bars.push(height);
          }

          setWaveformBars(bars);
          setAudioLevel(Math.max(rmsBoost, Math.round(peak * 0.85)));
        }
        rafRef.current = window.requestAnimationFrame(tick);
      };

      rafRef.current = window.requestAnimationFrame(tick);
    } catch {
      // Fallback smooth rhythmic waveform if Web Audio API analyser is blocked
      const tickFallback = () => {
        const t = Date.now() / 180;
        const bars = Array.from({ length: WAVEFORM_BAR_COUNT }, (_, idx) => {
          const wave = Math.sin(t + idx * 0.55) * 0.5 + 0.5;
          return Math.round(20 + wave * 58);
        });
        setWaveformBars(bars);
        setAudioLevel(48);
        rafRef.current = window.requestAnimationFrame(tickFallback);
      };
      rafRef.current = window.requestAnimationFrame(tickFallback);
    }
  }, [stopAudioMeter]);

  const acquireStream = useCallback(async (language: AppLanguage = 'ES'): Promise<MediaStream | null> => {
    if (hasLiveAudioTrack(persistentStream)) {
      setPermissionStatus('granted');
      setIsMicReady(true);
      return persistentStream;
    }

    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setPermissionStatus('unsupported');
      setIsMicReady(false);
      return null;
    }

    if (inFlightStreamPromise) {
      return inFlightStreamPromise;
    }

    inFlightStreamPromise = (async () => {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
        });

        stream.getAudioTracks().forEach((track) => {
          track.onended = () => {
            if (persistentStream === stream && !hasLiveAudioTrack(stream)) {
              persistentStream = null;
              persistentRecorder = null;
              setIsMicReady(false);
            }
          };
        });

        persistentStream = stream;
        if (typeof MediaRecorder !== 'undefined') {
          if (!persistentRecorder || persistentRecorder.stream !== stream) {
            persistentRecorder = createMediaRecorderForStream(stream);
          }
          mediaRecorderRef.current = persistentRecorder;
        }
        setPermissionStatus('granted');
        setIsMicReady(true);
        setRecorderError(null);
        return stream;
      } catch (err) {
        persistentStream = null;
        persistentRecorder = null;
        setIsMicReady(false);
        const errName = err instanceof DOMException ? err.name : '';
        if (errName === 'NotAllowedError' || errName === 'PermissionDeniedError') {
          setPermissionStatus('denied');
          setRecorderError(
            language === 'ES'
              ? 'Acceso al micrófono denegado. Permite el uso del micrófono en tu navegador.'
              : 'Microphone access denied. Please allow microphone permissions in your browser.'
          );
        } else if (errName === 'NotFoundError' || errName === 'DevicesNotFoundError') {
          setPermissionStatus('prompt');
          setRecorderError(
            language === 'ES'
              ? 'No se detectó un micrófono disponible.'
              : 'No available microphone was detected.'
          );
        } else {
          setPermissionStatus('prompt');
        }
        return null;
      } finally {
        inFlightStreamPromise = null;
      }
    })();

    return inFlightStreamPromise;
  }, []);

  // Request and warm up persistent microphone access once at app startup
  useEffect(() => {
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setPermissionStatus('unsupported');
      return;
    }

    let permStatusObj: PermissionStatus | null = null;
    let active = true;

    const initStartupMicrophone = async () => {
      try {
        if (navigator.permissions?.query) {
          permStatusObj = await navigator.permissions.query({
            name: 'microphone' as PermissionName,
          });
          if (!active) return;

          if (permStatusObj.state === 'denied') {
            setPermissionStatus('denied');
            setIsMicReady(false);
          } else {
            setPermissionStatus(permStatusObj.state);
          }

          permStatusObj.onchange = () => {
            if (!active || !permStatusObj) return;
            const nextState = permStatusObj.state;
            setPermissionStatus(nextState);
            if (nextState === 'granted') {
              void acquireStream('ES');
            } else if (nextState === 'denied') {
              setIsMicReady(false);
            }
          };
        }
      } catch {
        // Permissions API for microphone is not supported in all browsers (e.g., Safari)
      }

      if (!startupAttempted) {
        startupAttempted = true;
        // Request persistent microphone access at app startup unless explicitly denied
        if (!permStatusObj || permStatusObj.state !== 'denied') {
          await acquireStream('ES');
        }
      } else if (hasLiveAudioTrack(persistentStream)) {
        setPermissionStatus('granted');
        setIsMicReady(true);
      }
    };

    void initStartupMicrophone();

    return () => {
      active = false;
      if (permStatusObj) {
        permStatusObj.onchange = null;
      }
    };
  }, [acquireStream]);

  const clearError = useCallback(() => setRecorderError(null), []);

  const ensureMicStream = useCallback(
    async (language: AppLanguage = 'ES'): Promise<MediaStream | null> => {
      setRecorderError(null);
      return acquireStream(language);
    },
    [acquireStream]
  );

  const startRecording = useCallback(
    async (language: AppLanguage = 'ES'): Promise<boolean> => {
      setRecorderError(null);
      if (isRecording) return false;

      if (
        typeof navigator === 'undefined' ||
        !navigator.mediaDevices?.getUserMedia ||
        typeof MediaRecorder === 'undefined'
      ) {
        setPermissionStatus('unsupported');
        setRecorderError(
          language === 'ES'
            ? 'La grabación de audio no es compatible en este navegador o dispositivo.'
            : 'Audio recording is not supported in this browser or device.'
        );
        return false;
      }

      setIsStarting(true);
      try {
        const stream = await acquireStream(language);
        if (!stream) {
          setIsStarting(false);
          return false;
        }

        // Reuse persistent MediaRecorder bound to the persistent stream when inactive
        let recorder =
          persistentRecorder &&
          persistentRecorder.stream === stream &&
          persistentRecorder.state === 'inactive'
            ? persistentRecorder
            : createMediaRecorderForStream(stream);
        persistentRecorder = recorder;

        const attachListeners = (target: MediaRecorder) => {
          mimeTypeRef.current = target.mimeType || pickMimeType() || 'audio/webm';
          chunksRef.current = [];
          cancelledRef.current = false;
          setElapsedSec(0);

          target.ondataavailable = (ev) => {
            if (ev.data && ev.data.size > 0) {
              chunksRef.current.push(ev.data);
            }
          };

          target.onerror = () => {
            stopAudioMeter();
            setIsRecording(false);
            setIsStarting(false);
            setRecorderError(
              language === 'ES'
                ? 'Error al capturar audio con el micrófono.'
                : 'Error capturing audio from microphone.'
            );
            resolveStopRef.current?.(null);
            resolveStopRef.current = null;
          };

          target.onstop = async () => {
            const wasCancelled = cancelledRef.current;
            const durationSec = Math.max(1, Math.round((Date.now() - startedAtRef.current) / 1000));
            const actualMime = target.mimeType || mimeTypeRef.current || 'audio/webm';
            const parts = [...chunksRef.current];
            chunksRef.current = [];
            stopAudioMeter();
            setIsRecording(false);
            setIsStarting(false);
            setElapsedSec(0);

            if (wasCancelled) {
              resolveStopRef.current?.(null);
              resolveStopRef.current = null;
              return;
            }

            const blob = new Blob(parts, { type: actualMime });
            if (blob.size < 128) {
              setRecorderError(
                language === 'ES'
                  ? 'El audio grabado fue demasiado corto.'
                  : 'Recorded audio was too short.'
              );
              resolveStopRef.current?.(null);
              resolveStopRef.current = null;
              return;
            }

            try {
              const base64 = await blobToBase64(blob);
              resolveStopRef.current?.({
                blob,
                mimeType: actualMime,
                durationSec,
                base64,
              });
            } catch {
              setRecorderError(
                language === 'ES'
                  ? 'No se pudo procesar el archivo de audio.'
                  : 'Could not process audio file.'
              );
              resolveStopRef.current?.(null);
            } finally {
              resolveStopRef.current = null;
            }
          };
        };

        attachListeners(recorder);
        mediaRecorderRef.current = recorder;

        try {
          recorder.start(200);
        } catch {
          // Some browsers forbid restarting a previously stopped MediaRecorder;
          // recreate on the SAME persistent MediaStream without re-prompting.
          recorder = createMediaRecorderForStream(stream);
          persistentRecorder = recorder;
          attachListeners(recorder);
          mediaRecorderRef.current = recorder;
          recorder.start(200);
        }

        setIsRecording(true);
        startAudioMeter(stream);
        return true;
      } catch (err) {
        stopAudioMeter();
        setIsStarting(false);
        setIsRecording(false);
        const errName = err instanceof DOMException ? err.name : '';
        if (errName === 'NotAllowedError' || errName === 'PermissionDeniedError') {
          setPermissionStatus('denied');
          setRecorderError(
            language === 'ES'
              ? 'Acceso al micrófono denegado. Permite el uso del micrófono en tu navegador.'
              : 'Microphone access denied. Please allow microphone permissions in your browser.'
          );
        } else {
          setRecorderError(
            language === 'ES' ? 'No se pudo acceder al micrófono.' : 'Could not access microphone.'
          );
        }
        return false;
      } finally {
        setIsStarting(false);
      }
    },
    [acquireStream, isRecording, startAudioMeter, stopAudioMeter]
  );

  const stopRecording = useCallback((): Promise<RecordedAudioResult | null> => {
    return new Promise((resolve) => {
      const recorder = mediaRecorderRef.current;
      if (!recorder || recorder.state === 'inactive') {
        stopAudioMeter();
        setIsRecording(false);
        setIsStarting(false);
        resolve(null);
        return;
      }
      cancelledRef.current = false;
      resolveStopRef.current = resolve;
      try {
        recorder.stop();
      } catch {
        stopAudioMeter();
        setIsRecording(false);
        setIsStarting(false);
        resolveStopRef.current = null;
        resolve(null);
      }
    });
  }, [stopAudioMeter]);

  const cancelRecording = useCallback(() => {
    cancelledRef.current = true;
    stopAudioMeter();
    const recorder = mediaRecorderRef.current;
    if (recorder && recorder.state !== 'inactive') {
      try {
        recorder.stop();
      } catch {
        setIsRecording(false);
        setIsStarting(false);
      }
    } else {
      setIsRecording(false);
      setIsStarting(false);
    }
    setElapsedSec(0);
  }, [stopAudioMeter]);

  const value = useMemo<MicrophoneContextValue>(
    () => ({
      permissionStatus,
      isMicReady,
      isRecording,
      isStarting,
      elapsedSec,
      audioLevel,
      waveformBars,
      recorderError,
      clearError,
      ensureMicStream,
      startRecording,
      stopRecording,
      start: startRecording,
      stop: stopRecording,
      cancelRecording,
    }),
    [
      permissionStatus,
      isMicReady,
      isRecording,
      isStarting,
      elapsedSec,
      audioLevel,
      waveformBars,
      recorderError,
      clearError,
      ensureMicStream,
      startRecording,
      stopRecording,
      cancelRecording,
    ]
  );

  return <MicrophoneContext.Provider value={value}>{children}</MicrophoneContext.Provider>;
}

export function useMicrophoneContext(): MicrophoneContextValue {
  const ctx = useContext(MicrophoneContext);
  if (!ctx) {
    throw new Error('useMicrophoneContext must be used inside a MicrophoneProvider');
  }
  return ctx;
}
