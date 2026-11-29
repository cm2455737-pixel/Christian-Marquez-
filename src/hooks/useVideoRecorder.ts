import { useCallback, useEffect, useRef, useState } from 'react';
import type { AppLanguage } from '../types';

export interface RecordedVideoResult {
  blob: Blob;
  mimeType: string;
  durationSec: number;
}

export function useVideoRecorder(language: AppLanguage) {
  const [isCameraActive, setIsCameraActive] = useState<boolean>(false);
  const [isRecording, setIsRecording] = useState<boolean>(false);
  const [isStarting, setIsStarting] = useState<boolean>(false);
  const [elapsedSec, setElapsedSec] = useState<number>(0);
  const [facingMode, setFacingMode] = useState<'user' | 'environment'>('user');
  const [recordedBlob, setRecordedBlob] = useState<Blob | null>(null);
  const [recordedUrl, setRecordedUrl] = useState<string | null>(null);
  const [recorderError, setRecorderError] = useState<string | null>(null);

  const mediaStreamRef = useRef<MediaStream | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);
  const startTimeRef = useRef<number>(0);
  const previewVideoRef = useRef<HTMLVideoElement | null>(null);
  const stopResolverRef = useRef<((res: RecordedVideoResult | null) => void) | null>(null);

  const stopAllTracks = useCallback(() => {
    if (mediaStreamRef.current) {
      for (const track of mediaStreamRef.current.getTracks()) {
        try {
          track.stop();
        } catch {
          // Ignore
        }
      }
      mediaStreamRef.current = null;
    }
  }, []);

  const clearTimer = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const openCamera = useCallback(
    async (preferredFacing: 'user' | 'environment' = facingMode) => {
      setRecorderError(null);
      setIsStarting(true);
      stopAllTracks();

      if (!navigator.mediaDevices?.getUserMedia) {
        setRecorderError(
          language === 'ES'
            ? 'Tu navegador no soporta grabación de video con cámara.'
            : 'Your browser does not support camera video recording.'
        );
        setIsStarting(false);
        return false;
      }

      try {
        const constraints: MediaStreamConstraints = {
          video: {
            facingMode: preferredFacing,
            width: { ideal: 640 },
            height: { ideal: 640 },
          },
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
          },
        };

        const stream = await navigator.mediaDevices.getUserMedia(constraints);
        mediaStreamRef.current = stream;
        setIsCameraActive(true);
        setFacingMode(preferredFacing);
        setRecordedBlob(null);
        if (recordedUrl) {
          URL.revokeObjectURL(recordedUrl);
          setRecordedUrl(null);
        }

        if (previewVideoRef.current) {
          previewVideoRef.current.srcObject = stream;
          previewVideoRef.current.play().catch(() => {});
        }

        setIsStarting(false);
        return true;
      } catch (err) {
        const errMsg = err instanceof Error ? err.message : String(err);
        setRecorderError(
          language === 'ES'
            ? `No se pudo acceder a la cámara o micrófono: ${errMsg}`
            : `Could not access camera or microphone: ${errMsg}`
        );
        setIsCameraActive(false);
        setIsStarting(false);
        return false;
      }
    },
    [facingMode, language, recordedUrl, stopAllTracks]
  );

  const startRecording = useCallback(async () => {
    if (!mediaStreamRef.current) {
      const opened = await openCamera();
      if (!opened || !mediaStreamRef.current) return false;
    }

    try {
      chunksRef.current = [];
      const stream = mediaStreamRef.current;

      const mimeCandidates = [
        'video/webm;codecs=vp8,opus',
        'video/webm;codecs=vp9,opus',
        'video/webm',
        'video/mp4',
      ];
      const selectedMime =
        mimeCandidates.find((m) => typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(m)) || '';

      const recorder = selectedMime
        ? new MediaRecorder(stream, { mimeType: selectedMime })
        : new MediaRecorder(stream);

      recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) {
          chunksRef.current.push(e.data);
        }
      };

      recorder.onerror = () => {
        setRecorderError(
          language === 'ES'
            ? 'Ocurrió un error durante la grabación de video.'
            : 'An error occurred during video recording.'
        );
        clearTimer();
        setIsRecording(false);
      };

      recorder.onstop = () => {
        clearTimer();
        setIsRecording(false);
        const mime = recorder.mimeType || selectedMime || 'video/webm';
        const finalBlob = new Blob(chunksRef.current, { type: mime });
        const dur = Math.max(1, Math.round((Date.now() - startTimeRef.current) / 1000));
        setRecordedBlob(finalBlob);

        const url = URL.createObjectURL(finalBlob);
        setRecordedUrl(url);

        stopAllTracks();
        if (stopResolverRef.current) {
          stopResolverRef.current({
            blob: finalBlob,
            mimeType: mime,
            durationSec: dur,
          });
          stopResolverRef.current = null;
        }
      };

      startTimeRef.current = Date.now();
      setElapsedSec(0);
      clearTimer();
      timerRef.current = window.setInterval(() => {
        const sec = Math.max(0, Math.floor((Date.now() - startTimeRef.current) / 1000));
        setElapsedSec(sec);
      }, 500);

      recorder.start(500);
      mediaRecorderRef.current = recorder;
      setIsRecording(true);
      return true;
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : String(err);
      setRecorderError(
        language === 'ES'
          ? `Error al iniciar grabadora de video: ${errMsg}`
          : `Error starting video recorder: ${errMsg}`
      );
      setIsRecording(false);
      return false;
    }
  }, [clearTimer, language, openCamera, stopAllTracks]);

  const stopRecording = useCallback((): Promise<RecordedVideoResult | null> => {
    return new Promise((resolve) => {
      if (!mediaRecorderRef.current || mediaRecorderRef.current.state === 'inactive') {
        resolve(null);
        return;
      }
      stopResolverRef.current = resolve;
      try {
        mediaRecorderRef.current.stop();
      } catch {
        resolve(null);
      }
    });
  }, []);

  const switchCamera = useCallback(async () => {
    if (isRecording) return;
    const nextFacing = facingMode === 'user' ? 'environment' : 'user';
    await openCamera(nextFacing);
  }, [facingMode, isRecording, openCamera]);

  const retake = useCallback(async () => {
    if (recordedUrl) {
      URL.revokeObjectURL(recordedUrl);
      setRecordedUrl(null);
    }
    setRecordedBlob(null);
    setElapsedSec(0);
    await openCamera(facingMode);
  }, [facingMode, openCamera, recordedUrl]);

  const closeCamera = useCallback(() => {
    clearTimer();
    stopAllTracks();
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      try {
        mediaRecorderRef.current.stop();
      } catch {
        // Ignore
      }
    }
    mediaRecorderRef.current = null;
    chunksRef.current = [];
    if (recordedUrl) {
      URL.revokeObjectURL(recordedUrl);
      setRecordedUrl(null);
    }
    setRecordedBlob(null);
    setIsCameraActive(false);
    setIsRecording(false);
    setIsStarting(false);
    setElapsedSec(0);
    setRecorderError(null);
  }, [clearTimer, recordedUrl, stopAllTracks]);

  // Clean up on unmount
  useEffect(() => {
    return () => {
      clearTimer();
      stopAllTracks();
      if (recordedUrl) {
        URL.revokeObjectURL(recordedUrl);
      }
    };
  }, [clearTimer, recordedUrl, stopAllTracks]);

  // Ensure live preview video receives stream when previewVideoRef changes or stream opens
  const setPreviewVideoRef = useCallback((element: HTMLVideoElement | null) => {
    previewVideoRef.current = element;
    if (element && mediaStreamRef.current) {
      element.srcObject = mediaStreamRef.current;
      element.play().catch(() => {});
    }
  }, []);

  return {
    isCameraActive,
    isRecording,
    isStarting,
    elapsedSec,
    facingMode,
    recordedBlob,
    recordedUrl,
    recorderError,
    previewVideoRef: setPreviewVideoRef,
    openCamera,
    startRecording,
    stopRecording,
    switchCamera,
    retake,
    closeCamera,
    clearError: () => setRecorderError(null),
  };
}
