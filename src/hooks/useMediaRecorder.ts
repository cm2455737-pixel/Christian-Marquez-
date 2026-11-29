import { useCallback } from 'react';
import {
  blobToBase64,
  useMicrophoneContext,
  type MicrophonePermissionStatus,
  type RecordedAudioResult,
} from '../contexts/MicrophoneContext';
import type { AppLanguage } from '../types';

export { blobToBase64 };
export type { MicrophonePermissionStatus, RecordedAudioResult };

export function useMediaRecorder(language: AppLanguage) {
  const mic = useMicrophoneContext();

  const ensureMicStream = useCallback(() => {
    return mic.ensureMicStream(language);
  }, [language, mic]);

  const start = useCallback(() => {
    return mic.start(language);
  }, [language, mic]);

  const stop = useCallback(() => {
    return mic.stop(language);
  }, [language, mic]);

  return {
    permissionStatus: mic.permissionStatus,
    isMicReady: mic.isMicReady,
    isRecording: mic.isRecording,
    isStarting: mic.isStarting,
    elapsedSec: mic.elapsedSec,
    audioLevel: mic.audioLevel,
    waveformBars: mic.waveformBars,
    recorderError: mic.recorderError,
    clearError: mic.clearError,
    ensureMicStream,
    start,
    stop,
    startRecording: start,
    stopRecording: stop,
    cancelRecording: mic.cancelRecording,
  };
}
