import { useCallback, useEffect, useRef, useState } from 'react';
import type { AppLanguage } from '../types';

export interface RecordedAudioResult {
  blob: Blob;
  mimeType: string;
  durationSec: number;
  base64: string;
}

const MIME_CANDIDATES = [
  'audio/mp4',
  'audio/webm;codecs=opus',
  'audio/webm',
  'audio/ogg;codecs=opus',
];

function pickMediaRecorderMime(): string {
  if (typeof MediaRecorder === 'undefined') return '';
  if (typeof MediaRecorder.isTypeSupported !== 'function') return '';
  for (const candidate of MIME_CANDIDATES) {
    try {
      if (MediaRecorder.isTypeSupported(candidate)) return candidate;
    } catch {
      // Ignore unsupported mime check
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

function downsampleBuffer(
  buffer: Float32Array,
  inputRate: number,
  targetRate: number
): Float32Array {
  if (targetRate >= inputRate) return buffer;
  const ratio = inputRate / targetRate;
  const newLength = Math.max(1, Math.round(buffer.length / ratio));
  const result = new Float32Array(newLength);
  let offsetResult = 0;
  let offsetBuffer = 0;
  while (offsetResult < result.length) {
    const nextOffsetBuffer = Math.round((offsetResult + 1) * ratio);
    let accum = 0;
    let count = 0;
    for (let i = offsetBuffer; i < nextOffsetBuffer && i < buffer.length; i++) {
      accum += buffer[i];
      count++;
    }
    result[offsetResult] = count > 0 ? accum / count : 0;
    offsetResult++;
    offsetBuffer = nextOffsetBuffer;
  }
  return result;
}

function encodeWavFromFloatChunks(chunks: Float32Array[], sampleRate: number): Blob {
  let totalLength = 0;
  for (const c of chunks) totalLength += c.length;
  const merged = new Float32Array(totalLength);
  let offset = 0;
  for (const c of chunks) {
    merged.set(c, offset);
    offset += c.length;
  }

  const downsampled = downsampleBuffer(merged, sampleRate, 16000);
  const outRate = sampleRate > 16000 ? 16000 : sampleRate;
  const dataBytes = downsampled.length * 2;
  const buffer = new ArrayBuffer(44 + dataBytes);
  const view = new DataView(buffer);

  const writeStr = (pos: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(pos + i, str.charCodeAt(i));
    }
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataBytes, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, outRate, true);
  view.setUint32(28, outRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, dataBytes, true);

  let writePos = 44;
  for (let i = 0; i < downsampled.length; i++) {
    const clamped = Math.max(-1, Math.min(1, downsampled[i]));
    view.setInt16(writePos, clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff, true);
    writePos += 2;
  }

  return new Blob([buffer], { type: 'audio/wav' });
}

export function useAudioRecorder(language: AppLanguage) {
  const [isRecording, setIsRecording] = useState(false);
  const [isStarting, setIsStarting] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [audioLevel, setAudioLevel] = useState(0);
  const [recorderError, setRecorderError] = useState<string | null>(null);

  const streamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const sourceNodeRef = useRef<MediaStreamAudioSourceNode | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const pcmChunksRef = useRef<Float32Array[]>([]);
  const sampleRateRef = useRef<number>(44100);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaChunksRef = useRef<BlobPart[]>([]);
  const mediaMimeRef = useRef<string>('audio/webm');
  const usingWavRef = useRef<boolean>(false);

  const timerRef = useRef<number | null>(null);
  const startedAtRef = useRef<number>(0);
  const startingGuardRef = useRef<boolean>(false);

  const cleanupMedia = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (processorRef.current) {
      try {
        processorRef.current.disconnect();
      } catch {
        // Ignore disconnect error
      }
      processorRef.current.onaudioprocess = null;
      processorRef.current = null;
    }
    if (sourceNodeRef.current) {
      try {
        sourceNodeRef.current.disconnect();
      } catch {
        // Ignore disconnect error
      }
      sourceNodeRef.current = null;
    }
    if (audioCtxRef.current) {
      void audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => {
        try {
          track.stop();
        } catch {
          // Ignore track stop error
        }
      });
      streamRef.current = null;
    }
    mediaRecorderRef.current = null;
    setAudioLevel(0);
  }, []);

  useEffect(() => {
    return () => {
      cleanupMedia();
    };
  }, [cleanupMedia]);

  const clearError = useCallback(() => setRecorderError(null), []);

  const startRecording = useCallback(async (): Promise<boolean> => {
    if (startingGuardRef.current || isRecording) return false;
    startingGuardRef.current = true;
    setIsStarting(true);
    setRecorderError(null);

    if (
      typeof window === 'undefined' ||
      !navigator.mediaDevices ||
      typeof navigator.mediaDevices.getUserMedia !== 'function'
    ) {
      startingGuardRef.current = false;
      setIsStarting(false);
      setRecorderError(
        language === 'ES'
          ? 'Tu navegador o vista actual no permite acceso directo al micrófono. Usa HTTPS o adjunta un audio.'
          : 'Your browser or view does not allow direct microphone access. Try HTTPS or attach an audio file.'
      );
      return false;
    }

    try {
      cleanupMedia();
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
      streamRef.current = stream;

      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;

      if (AudioCtx) {
        try {
          const ctx = new AudioCtx();
          if (ctx.state === 'suspended') {
            await ctx.resume();
          }
          const source = ctx.createMediaStreamSource(stream);
          const processor = ctx.createScriptProcessor(4096, 1, 1);

          pcmChunksRef.current = [];
          sampleRateRef.current = ctx.sampleRate || 44100;

          processor.onaudioprocess = (ev) => {
            const channel = ev.inputBuffer.getChannelData(0);
            pcmChunksRef.current.push(new Float32Array(channel));
            let sum = 0;
            for (let i = 0; i < channel.length; i += 16) {
              sum += channel[i] * channel[i];
            }
            const rms = Math.sqrt(sum / Math.max(1, Math.ceil(channel.length / 16)));
            setAudioLevel(Math.min(100, Math.round(rms * 350)));
          };

          source.connect(processor);
          const silentGain = ctx.createGain();
          silentGain.gain.value = 0;
          processor.connect(silentGain);
          silentGain.connect(ctx.destination);

          audioCtxRef.current = ctx;
          sourceNodeRef.current = source;
          processorRef.current = processor;
          usingWavRef.current = true;
        } catch {
          usingWavRef.current = false;
        }
      } else {
        usingWavRef.current = false;
      }

      if (!usingWavRef.current) {
        if (typeof MediaRecorder === 'undefined') {
          cleanupMedia();
          setRecorderError(
            language === 'ES'
              ? 'Grabación de audio no compatible en este dispositivo.'
              : 'Audio recording is not supported on this device.'
          );
          return false;
        }
        const chosenMime = pickMediaRecorderMime();
        const recorder = chosenMime
          ? new MediaRecorder(stream, { mimeType: chosenMime })
          : new MediaRecorder(stream);
        mediaMimeRef.current = recorder.mimeType || chosenMime || 'audio/webm';
        mediaChunksRef.current = [];
        recorder.ondataavailable = (ev) => {
          if (ev.data && ev.data.size > 0) {
            mediaChunksRef.current.push(ev.data);
          }
        };
        mediaRecorderRef.current = recorder;
        recorder.start(250);
      }

      startedAtRef.current = Date.now();
      setElapsedSec(0);
      setIsRecording(true);

      timerRef.current = window.setInterval(() => {
        setElapsedSec(Math.max(0, Math.floor((Date.now() - startedAtRef.current) / 1000)));
      }, 250);

      return true;
    } catch (err) {
      cleanupMedia();
      setIsRecording(false);
      const errName = err instanceof DOMException ? err.name : '';
      if (errName === 'NotAllowedError' || errName === 'PermissionDeniedError') {
        setRecorderError(
          language === 'ES'
            ? 'Permiso de micrófono denegado. Permite el micrófono en tu navegador o adjunta un audio.'
            : 'Microphone permission denied. Allow microphone access in your browser or attach audio.'
        );
      } else if (errName === 'NotFoundError' || errName === 'DevicesNotFoundError') {
        setRecorderError(
          language === 'ES'
            ? 'No se detectó ningún micrófono conectado.'
            : 'No microphone device found.'
        );
      } else {
        setRecorderError(
          language === 'ES'
            ? 'No se pudo iniciar la grabación. Verifica permisos de micrófono.'
            : 'Could not start recording. Check microphone permissions.'
        );
      }
      return false;
    } finally {
      startingGuardRef.current = false;
      setIsStarting(false);
    }
  }, [cleanupMedia, isRecording, language]);

  const stopRecording = useCallback(async (): Promise<RecordedAudioResult | null> => {
    const durationSec = Math.max(1, Math.round((Date.now() - startedAtRef.current) / 1000));

    if (usingWavRef.current) {
      const chunks = [...pcmChunksRef.current];
      const rate = sampleRateRef.current;
      pcmChunksRef.current = [];
      cleanupMedia();
      setIsRecording(false);
      setElapsedSec(0);

      if (chunks.length === 0) {
        setRecorderError(
          language === 'ES'
            ? 'No se capturó audio. Intenta hablar un segundo más.'
            : 'No audio captured. Please speak for at least a second.'
        );
        return null;
      }

      const wavBlob = encodeWavFromFloatChunks(chunks, rate);
      if (wavBlob.size < 512) {
        setRecorderError(
          language === 'ES'
            ? 'El audio fue demasiado corto.'
            : 'Recording was too short.'
        );
        return null;
      }
      const base64 = await blobToBase64(wavBlob);
      return {
        blob: wavBlob,
        mimeType: 'audio/wav',
        durationSec,
        base64,
      };
    }

    const recorder = mediaRecorderRef.current;
    if (!recorder || recorder.state === 'inactive') {
      cleanupMedia();
      setIsRecording(false);
      setElapsedSec(0);
      return null;
    }

    return new Promise((resolve) => {
      recorder.onstop = async () => {
        const mime = recorder.mimeType || mediaMimeRef.current || 'audio/webm';
        const blob = new Blob(mediaChunksRef.current, { type: mime });
        mediaChunksRef.current = [];
        cleanupMedia();
        setIsRecording(false);
        setElapsedSec(0);

        if (blob.size < 256) {
          setRecorderError(
            language === 'ES'
              ? 'El audio fue demasiado corto.'
              : 'Recording was too short.'
          );
          resolve(null);
          return;
        }
        try {
          const base64 = await blobToBase64(blob);
          resolve({ blob, mimeType: mime, durationSec, base64 });
        } catch {
          resolve(null);
        }
      };
      try {
        recorder.stop();
      } catch {
        cleanupMedia();
        setIsRecording(false);
        setElapsedSec(0);
        resolve(null);
      }
    });
  }, [cleanupMedia, language]);

  const cancelRecording = useCallback(() => {
    pcmChunksRef.current = [];
    mediaChunksRef.current = [];
    cleanupMedia();
    setIsRecording(false);
    setElapsedSec(0);
  }, [cleanupMedia]);

  return {
    isRecording,
    isStarting,
    elapsedSec,
    audioLevel,
    recorderError,
    clearError,
    startRecording,
    stopRecording,
    cancelRecording,
  };
}
