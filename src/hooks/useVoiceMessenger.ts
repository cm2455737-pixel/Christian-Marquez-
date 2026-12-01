import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ClientProfileStore, LocalAiHistoryStore } from '../data/storage';
import type { AiHistoryRecord, ChatBotAction, MessengerMessage, MessengerRole } from '../types';

const CLIENT_ID_KEY = 'catrin_messenger_client_id_v1';
const ROLE_KEY = 'catrin_messenger_role_v1';
const AUTOPLAY_KEY = 'catrin_messenger_autoplay_v1';

function getOrCreateClientId(): string {
  try {
    const existing = localStorage.getItem(CLIENT_ID_KEY);
    if (existing) return existing;
    const created = `peer-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
    localStorage.setItem(CLIENT_ID_KEY, created);
    return created;
  } catch {
    return `peer-${Date.now().toString(36)}`;
  }
}

function loadSavedRole(): MessengerRole {
  try {
    const saved = localStorage.getItem(ROLE_KEY);
    return saved === 'owner' ? 'owner' : 'client';
  } catch {
    return 'client';
  }
}

function loadAutoPlay(): boolean {
  try {
    const saved = localStorage.getItem(AUTOPLAY_KEY);
    return saved === null ? true : saved === 'true';
  } catch {
    return true;
  }
}

function playSoftChime(): void {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(587.33, now);
    osc.frequency.setValueAtTime(880, now + 0.09);
    gain.gain.setValueAtTime(0.08, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.25);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.26);
    setTimeout(() => {
      void ctx.close().catch(() => {});
    }, 350);
  } catch {
    // Ignore Web Audio restriction
  }
}

export function buildAudioDataUri(base64?: string, mimeType?: string): string | undefined {
  if (!base64) return undefined;
  return `data:${mimeType || 'audio/webm'};base64,${base64}`;
}

export function buildVideoDataUri(base64?: string, mimeType?: string): string | undefined {
  if (!base64) return undefined;
  return `data:${mimeType || 'video/webm'};base64,${base64}`;
}

export function audioBlobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = reader.result;
      if (typeof result !== 'string') {
        reject(new Error('Invalid audio blob reader output'));
        return;
      }
      const commaIdx = result.indexOf(',');
      resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
    };
    reader.onerror = () => reject(reader.error || new Error('Failed to read audio blob'));
    reader.readAsDataURL(blob);
  });
}

export function videoBlobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = reader.result;
      if (typeof result !== 'string') {
        reject(new Error('Invalid video blob reader output'));
        return;
      }
      const commaIdx = result.indexOf(',');
      resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
    };
    reader.onerror = () => reject(reader.error || new Error('Failed to read video blob'));
    reader.readAsDataURL(blob);
  });
}

async function resolveAudioBlobDuration(blob: Blob): Promise<number> {
  return new Promise((resolve) => {
    try {
      const objectUrl = URL.createObjectURL(blob);
      const probe = new Audio(objectUrl);
      const cleanup = () => {
        probe.onloadedmetadata = null;
        probe.onerror = null;
        URL.revokeObjectURL(objectUrl);
      };
      const timer = window.setTimeout(() => {
        cleanup();
        resolve(1);
      }, 1500);

      probe.onloadedmetadata = () => {
        window.clearTimeout(timer);
        const dur = Number.isFinite(probe.duration) && probe.duration > 0 ? Math.round(probe.duration) : 1;
        cleanup();
        resolve(Math.max(1, dur));
      };
      probe.onerror = () => {
        window.clearTimeout(timer);
        cleanup();
        resolve(1);
      };
    } catch {
      resolve(1);
    }
  });
}

export interface UploadAudioBlobParams {
  blob: Blob;
  mimeType?: string;
  durationSec?: number;
  text?: string;
}

export interface UploadVideoBlobParams {
  blob: Blob;
  mimeType?: string;
  durationSec?: number;
  text?: string;
}

interface UseVoiceMessengerOptions {
  enabled: boolean;
  userId?: string;
  senderName: string;
  senderPhone?: string;
  isSheetVisible: boolean;
  onIncomingVoiceNotification?: (msg: MessengerMessage) => void;
  onLocalHistoryChanged?: (records: AiHistoryRecord[]) => void;
}

function mergeChronologicalMessages(
  localList: MessengerMessage[],
  remoteList: MessengerMessage[]
): MessengerMessage[] {
  const byId = new Map<string, MessengerMessage>();
  for (const msg of localList) {
    byId.set(msg.id, msg);
  }
  for (const msg of remoteList) {
    byId.set(msg.id, msg);
  }
  return Array.from(byId.values())
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
    .slice(-80);
}

export function useVoiceMessenger({
  enabled,
  userId,
  senderName,
  senderPhone,
  isSheetVisible,
  onIncomingVoiceNotification,
  onLocalHistoryChanged,
}: UseVoiceMessengerOptions) {
  const resolvedUserId = useMemo(
    () => userId || ClientProfileStore.getUserId(ClientProfileStore.load()),
    [userId]
  );

  const [clientId] = useState<string>(() => getOrCreateClientId());
  const [role, setRoleState] = useState<MessengerRole>(() => loadSavedRole());
  const [autoPlayIncoming, setAutoPlayIncomingState] = useState<boolean>(() => loadAutoPlay());
  const [messages, setMessages] = useState<MessengerMessage[]>(() =>
    LocalAiHistoryStore.getVoiceMessages(
      userId || ClientProfileStore.getUserId(ClientProfileStore.load())
    )
  );
  const [connectionState, setConnectionState] = useState<
    'connecting' | 'connected' | 'reconnecting'
  >('connecting');
  const [onlineCount, setOnlineCount] = useState<number>(1);
  const [ownerOnline, setOwnerOnline] = useState<boolean>(false);
  const [unreadCount, setUnreadCount] = useState<number>(0);
  const [isSending, setIsSending] = useState<boolean>(false);
  const [sendError, setSendError] = useState<string | null>(null);
  const [blockedAutoPlayMsg, setBlockedAutoPlayMsg] = useState<MessengerMessage | null>(null);
  const [audioUnlocked, setAudioUnlocked] = useState<boolean>(false);
  const [playingMessageId, setPlayingMessageId] = useState<string | null>(null);

  // Web Speech API continuous states
  const [isSpeechActive, setIsSpeechActive] = useState<boolean>(false);
  const [speechTranscript, setSpeechTranscript] = useState<string>('');

  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimerRef = useRef<number | null>(null);
  const retryDelayRef = useRef<number>(800);
  const activeAudioRef = useRef<HTMLAudioElement | null>(null);
  const seenIdsRef = useRef<Set<string>>(
    new Set(LocalAiHistoryStore.getVoiceMessages(resolvedUserId).map((m) => m.id))
  );
  const deletedIdsRef = useRef<Set<string>>(new Set());
  const initialSyncedRef = useRef<boolean>(false);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const recognitionRef = useRef<any | null>(null);

  const autoPlayRef = useRef(autoPlayIncoming);
  const isSheetVisibleRef = useRef(isSheetVisible);
  const onIncomingRef = useRef(onIncomingVoiceNotification);
  const onLocalHistoryChangedRef = useRef(onLocalHistoryChanged);
  const roleRef = useRef(role);
  const senderNameRef = useRef(senderName);
  const resolvedUserIdRef = useRef(resolvedUserId);

  useEffect(() => {
    autoPlayRef.current = autoPlayIncoming;
  }, [autoPlayIncoming]);

  useEffect(() => {
    isSheetVisibleRef.current = isSheetVisible;
    if (isSheetVisible) {
      setUnreadCount(0);
    }
  }, [isSheetVisible]);

  useEffect(() => {
    onIncomingRef.current = onIncomingVoiceNotification;
  }, [onIncomingVoiceNotification]);

  useEffect(() => {
    onLocalHistoryChangedRef.current = onLocalHistoryChanged;
  }, [onLocalHistoryChanged]);

  useEffect(() => {
    roleRef.current = role;
  }, [role]);

  useEffect(() => {
    senderNameRef.current = senderName;
  }, [senderName]);

  useEffect(() => {
    resolvedUserIdRef.current = resolvedUserId;
    const cached = LocalAiHistoryStore.getVoiceMessages(resolvedUserId);
    for (const msg of cached) {
      seenIdsRef.current.add(msg.id);
    }
    setMessages((prev) => mergeChronologicalMessages(cached, prev));
  }, [resolvedUserId]);

  const setRole = useCallback(
    (nextRole: MessengerRole) => {
      setRoleState(nextRole);
      try {
        localStorage.setItem(ROLE_KEY, nextRole);
      } catch {
        // Ignore storage error
      }
      if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
        wsRef.current.send(
          JSON.stringify({
            type: 'hello',
            clientId,
            role: nextRole,
            name:
              senderNameRef.current ||
              (nextRole === 'owner' ? 'Control Barbería' : 'Cliente'),
          })
        );
      }
    },
    [clientId]
  );

  const setAutoPlayIncoming = useCallback((next: boolean) => {
    setAutoPlayIncomingState(next);
    try {
      localStorage.setItem(AUTOPLAY_KEY, String(next));
    } catch {
      // Ignore storage error
    }
  }, []);

  const stopVoicePlayback = useCallback(() => {
    if (activeAudioRef.current) {
      activeAudioRef.current.pause();
      activeAudioRef.current.onended = null;
      activeAudioRef.current.onerror = null;
      activeAudioRef.current = null;
    }
    setPlayingMessageId(null);
  }, []);

  const playVoiceMessage = useCallback(
    async (msg: MessengerMessage): Promise<boolean> => {
      const src = buildAudioDataUri(msg.audioBase64, msg.mimeType);
      if (!src) return false;

      if (activeAudioRef.current && playingMessageId === msg.id) {
        stopVoicePlayback();
        return true;
      }

      stopVoicePlayback();

      const audio = new Audio(src);
      audio.volume = 1;
      activeAudioRef.current = audio;
      setPlayingMessageId(msg.id);

      audio.onended = () => {
        if (activeAudioRef.current === audio) {
          activeAudioRef.current = null;
          setPlayingMessageId(null);
        }
      };
      audio.onerror = () => {
        if (activeAudioRef.current === audio) {
          activeAudioRef.current = null;
          setPlayingMessageId(null);
        }
      };

      try {
        await audio.play();
        setAudioUnlocked(true);
        setBlockedAutoPlayMsg((prev) => (prev?.id === msg.id ? null : prev));
        return true;
      } catch {
        setPlayingMessageId(null);
        setBlockedAutoPlayMsg(msg);
        return false;
      }
    },
    [playingMessageId, stopVoicePlayback]
  );

  const unlockAudioAndPlayPending = useCallback(async () => {
    playSoftChime();
    setAudioUnlocked(true);
    if (blockedAutoPlayMsg) {
      await playVoiceMessage(blockedAutoPlayMsg);
    }
  }, [blockedAutoPlayMsg, playVoiceMessage]);

  useEffect(() => {
    if (audioUnlocked) return;
    const onFirstPointer = () => {
      setAudioUnlocked(true);
    };
    window.addEventListener('pointerdown', onFirstPointer, { once: true, passive: true });
    return () => window.removeEventListener('pointerdown', onFirstPointer);
  }, [audioUnlocked]);

  useEffect(() => {
    return () => {
      stopVoicePlayback();
    };
  }, [stopVoicePlayback]);

  // Web Speech API continuous capture initialization & persistence while panel is open
  const startSpeechRecognition = useCallback(
    (languageCode = 'es-MX') => {
      if (isSpeechActive) return;
      const SpeechRec =
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
      if (!SpeechRec) {
        setSendError('Web Speech API is not supported in this browser.');
        return;
      }

      try {
        const recognition = new SpeechRec();
        recognition.continuous = true;
        recognition.interimResults = true;
        recognition.lang = languageCode;

        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        recognition.onresult = (event: any) => {
          let interim = '';
          let final = '';
          for (let i = event.resultIndex; i < event.results.length; ++i) {
            if (event.results[i].isFinal) {
              final += event.results[i][0].transcript;
            } else {
              interim += event.results[i][0].transcript;
            }
          }
          const text = final || interim;
          if (text) {
            setSpeechTranscript(text);
          }
        };

        recognition.onerror = () => {
          setIsSpeechActive(false);
        };

        recognition.onend = () => {
          setIsSpeechActive(false);
        };

        recognition.start();
        recognitionRef.current = recognition;
        setIsSpeechActive(true);
        setSendError(null);
      } catch {
        setIsSpeechActive(false);
      }
    },
    [isSpeechActive]
  );

  const stopSpeechRecognition = useCallback(() => {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // Ignore
      }
      recognitionRef.current = null;
    }
    setIsSpeechActive(false);
  }, []);

  const persistMessageLocally = useCallback((msg: MessengerMessage) => {
    const updated = LocalAiHistoryStore.saveVoiceMessage(resolvedUserIdRef.current, msg);
    onLocalHistoryChangedRef.current?.(updated);
  }, []);

  const handleIncomingSingle = useCallback(
    (incoming: MessengerMessage, notifyAndPlay: boolean) => {
      if (deletedIdsRef.current.has(incoming.id) || seenIdsRef.current.has(incoming.id)) return;
      seenIdsRef.current.add(incoming.id);

      persistMessageLocally(incoming);
      setMessages((prev) => {
        if (prev.some((m) => m.id === incoming.id)) return prev;
        return [...prev, incoming].slice(-80);
      });

      if (notifyAndPlay && incoming.senderId !== clientId) {
        if (!isSheetVisibleRef.current) {
          setUnreadCount((c) => c + 1);
        }
        playSoftChime();
        onIncomingRef.current?.(incoming);
        if (incoming.isVoice && autoPlayRef.current) {
          void playVoiceMessage(incoming);
        }
      }
    },
    [clientId, persistMessageLocally, playVoiceMessage]
  );

  const syncMessageList = useCallback(
    (list: MessengerMessage[], isInitialLoad: boolean) => {
      const visibleList = list.filter((msg) => !deletedIdsRef.current.has(msg.id));
      if (!isInitialLoad) {
        for (const msg of visibleList) {
          handleIncomingSingle(msg, true);
        }
        return;
      }

      initialSyncedRef.current = true;
      for (const msg of visibleList) {
        seenIdsRef.current.add(msg.id);
        persistMessageLocally(msg);
      }
      const localCached = LocalAiHistoryStore.getVoiceMessages(resolvedUserIdRef.current).filter(
        (m) => !deletedIdsRef.current.has(m.id)
      );
      setMessages(mergeChronologicalMessages(localCached, visibleList));
    },
    [handleIncomingSingle, persistMessageLocally]
  );

  useEffect(() => {
    if (!enabled) return;

    let unmounted = false;

    const fetchSync = async (isInitial: boolean) => {
      try {
        const res = await fetch('/api/messenger/messages');
        if (res.ok && !unmounted) {
          const data = (await res.json()) as {
            messages?: MessengerMessage[];
            onlineCount?: number;
            ownerOnline?: boolean;
          };
          if (Array.isArray(data.messages)) {
            syncMessageList(data.messages, isInitial && !initialSyncedRef.current);
          }
          if (typeof data.onlineCount === 'number') setOnlineCount(data.onlineCount);
          if (typeof data.ownerOnline === 'boolean') setOwnerOnline(data.ownerOnline);
        }
      } catch {
        // Retry on next poll or WS connect
      }
    };

    void fetchSync(true);

    const pollId = window.setInterval(() => {
      if (!unmounted) {
        void fetchSync(false);
      }
    }, 3000);

    const connect = () => {
      if (unmounted) return;
      const wsProtocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const wsUrl = `${wsProtocol}//${window.location.host}/ws/messenger`;
      setConnectionState((prev) => (prev === 'connected' ? 'reconnecting' : prev));

      const ws = new WebSocket(wsUrl);
      wsRef.current = ws;

      ws.onopen = () => {
        if (unmounted) {
          ws.close();
          return;
        }
        retryDelayRef.current = 800;
        setConnectionState('connected');
        ws.send(
          JSON.stringify({
            type: 'hello',
            clientId,
            role: roleRef.current,
            name:
              senderNameRef.current ||
              (roleRef.current === 'owner' ? 'Control Barbería' : 'Cliente'),
          })
        );
      };

      ws.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data as string) as {
            type?: string;
            id?: string;
            messages?: MessengerMessage[];
            message?: MessengerMessage;
            onlineCount?: number;
            ownerOnline?: boolean;
          };

          if (data.type === 'init') {
            if (Array.isArray(data.messages)) {
              syncMessageList(data.messages, !initialSyncedRef.current);
            }
            if (typeof data.onlineCount === 'number') setOnlineCount(data.onlineCount);
            if (typeof data.ownerOnline === 'boolean') setOwnerOnline(data.ownerOnline);
          } else if (data.type === 'presence') {
            if (typeof data.onlineCount === 'number') setOnlineCount(data.onlineCount);
            if (typeof data.ownerOnline === 'boolean') setOwnerOnline(data.ownerOnline);
          } else if (data.type === 'messenger:cleared') {
            seenIdsRef.current.clear();
            LocalAiHistoryStore.clearVoiceMessages(resolvedUserIdRef.current);
            onLocalHistoryChangedRef.current?.(
              LocalAiHistoryStore.getAll(resolvedUserIdRef.current)
            );
            setMessages([]);
            setUnreadCount(0);
          } else if (data.type === 'message:deleted' && data.id) {
            const deletedId = data.id;
            deletedIdsRef.current.add(deletedId);
            seenIdsRef.current.delete(deletedId);
            const updated = LocalAiHistoryStore.deleteVoiceMessage(
              resolvedUserIdRef.current,
              deletedId
            );
            onLocalHistoryChangedRef.current?.(updated);
            setMessages((prev) => prev.filter((m) => m.id !== deletedId));
            setBlockedAutoPlayMsg((prev) => (prev?.id === deletedId ? null : prev));
          } else if (data.type === 'message:created' && data.message) {
            handleIncomingSingle(data.message, true);
          }
        } catch {
          // Ignore malformed WS message
        }
      };

      ws.onclose = () => {
        if (unmounted) return;
        setConnectionState('reconnecting');
        const delay = retryDelayRef.current;
        retryDelayRef.current = Math.min(8000, Math.round(delay * 1.6));
        reconnectTimerRef.current = window.setTimeout(connect, delay);
      };

      ws.onerror = () => {
        ws.close();
      };
    };

    connect();

    return () => {
      unmounted = true;
      window.clearInterval(pollId);
      if (reconnectTimerRef.current !== null) {
        window.clearTimeout(reconnectTimerRef.current);
      }
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
    };
  }, [clientId, enabled, handleIncomingSingle, syncMessageList]);

  const postMessageToServer = useCallback(async (msg: MessengerMessage): Promise<MessengerMessage> => {
    const res = await fetch('/api/messenger/messages', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(msg),
    });
    const data = (await res.json().catch(() => ({}))) as {
      message?: MessengerMessage;
      error?: string;
    };
    if (!res.ok || !data.message) {
      throw new Error(data.error || `HTTP ${res.status}`);
    }
    return data.message;
  }, []);

  /**
   * Converts a recorded AudioBlob into a formatted MessengerMessage object,
   * persists it in LocalAiHistoryStore for local chat playback, and relays it
   * to the live messenger endpoint.
   */
  const uploadAudioBlob = useCallback(
    async ({
      blob,
      mimeType,
      durationSec,
      text,
    }: UploadAudioBlobParams): Promise<MessengerMessage | null> => {
      if (!blob || blob.size === 0) {
        setSendError('El audio grabado está vacío.');
        return null;
      }

      setIsSending(true);
      setSendError(null);

      try {
        const [audioBase64, detectedDuration] = await Promise.all([
          audioBlobToBase64(blob),
          typeof durationSec === 'number' && durationSec > 0
            ? Promise.resolve(Math.round(durationSec))
            : resolveAudioBlobDuration(blob),
        ]);

        const normalizedMime = mimeType || blob.type || 'audio/webm';
        const cleanText = text?.trim() || undefined;
        const formattedMessage: MessengerMessage = {
          id: `voice-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
          senderId: clientId,
          senderRole: roleRef.current,
          senderName:
            senderNameRef.current?.trim() ||
            (roleRef.current === 'owner' ? 'Control Barbería' : 'Cliente'),
          senderPhone: senderPhone?.trim() || undefined,
          text: cleanText,
          audioBase64,
          mimeType: normalizedMime,
          durationSec: Math.max(1, detectedDuration),
          isVoice: true,
          createdAt: new Date().toISOString(),
        };

        // Always persist formatted voice object to LocalAiHistoryStore & chat stream first
        handleIncomingSingle(formattedMessage, false);

        // Relay to backend server for multi-device sync without blocking local playback
        try {
          const remoteSaved = await postMessageToServer(formattedMessage);
          if (remoteSaved && remoteSaved.id === formattedMessage.id) {
            persistMessageLocally(remoteSaved);
          }
        } catch {
          // LocalAiHistoryStore already preserved this voice message for chat playback
        }

        return formattedMessage;
      } catch (err) {
        setSendError(
          err instanceof Error ? err.message : 'No se pudo procesar el audio grabado.'
        );
        return null;
      } finally {
        setIsSending(false);
      }
    },
    [clientId, handleIncomingSingle, persistMessageLocally, postMessageToServer, senderPhone]
  );

  const uploadVideoBlob = useCallback(
    async ({
      blob,
      mimeType,
      durationSec,
      text,
    }: UploadVideoBlobParams): Promise<MessengerMessage | null> => {
      if (!blob || blob.size === 0) {
        setSendError('El video grabado está vacío.');
        return null;
      }

      setIsSending(true);
      setSendError(null);

      try {
        const videoBase64 = await videoBlobToBase64(blob);
        const normalizedMime = mimeType || blob.type || 'video/webm';
        const cleanText = text?.trim() || undefined;
        const formattedMessage: MessengerMessage = {
          id: `vid-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
          senderId: clientId,
          senderRole: roleRef.current,
          senderName:
            senderNameRef.current?.trim() ||
            (roleRef.current === 'owner' ? 'Control Barbería' : 'Cliente'),
          senderPhone: senderPhone?.trim() || undefined,
          text: cleanText,
          videoBase64,
          videoMimeType: normalizedMime,
          durationSec: typeof durationSec === 'number' && durationSec > 0 ? Math.round(durationSec) : undefined,
          videoDurationSec: typeof durationSec === 'number' && durationSec > 0 ? Math.round(durationSec) : undefined,
          isVoice: false,
          isVideo: true,
          createdAt: new Date().toISOString(),
        };

        handleIncomingSingle(formattedMessage, false);

        try {
          const remoteSaved = await postMessageToServer(formattedMessage);
          if (remoteSaved && remoteSaved.id === formattedMessage.id) {
            persistMessageLocally(remoteSaved);
          }
        } catch {
          // Local storage preserves it
        }

        return formattedMessage;
      } catch (err) {
        setSendError(
          err instanceof Error ? err.message : 'No se pudo procesar el video grabado.'
        );
        return null;
      } finally {
        setIsSending(false);
      }
    },
    [clientId, handleIncomingSingle, persistMessageLocally, postMessageToServer, senderPhone]
  );

  const sendMessage = useCallback(
    async (params: {
      text?: string;
      audioBase64?: string;
      mimeType?: string;
      durationSec?: number;
      videoBase64?: string;
      videoMimeType?: string;
      isVideo?: boolean;
      videoDurationSec?: number;
      gifUrl?: string;
    }): Promise<boolean> => {
      const cleanText = params.text?.trim();
      const cleanGifUrl = params.gifUrl?.trim();
      if (!cleanText && !params.audioBase64 && !params.videoBase64 && !cleanGifUrl) return false;

      setIsSending(true);
      setSendError(null);

      const clientMsgId = `msg-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
      const formattedMessage: MessengerMessage = {
        id: clientMsgId,
        senderId: clientId,
        senderRole: roleRef.current,
        senderName:
          senderNameRef.current?.trim() ||
          (roleRef.current === 'owner' ? 'Control Barbería' : 'Cliente'),
        senderPhone: senderPhone?.trim() || undefined,
        text: cleanText || undefined,
        audioBase64: params.audioBase64 || undefined,
        mimeType: params.audioBase64 ? params.mimeType || 'audio/webm' : undefined,
        durationSec: params.durationSec,
        isVoice: Boolean(params.audioBase64),
        videoBase64: params.videoBase64 || undefined,
        videoMimeType: params.videoBase64 ? params.videoMimeType || 'video/webm' : undefined,
        isVideo: Boolean(params.videoBase64) || Boolean(params.isVideo),
        videoDurationSec: params.videoDurationSec,
        gifUrl: cleanGifUrl || undefined,
        createdAt: new Date().toISOString(),
      };

      // Save formatted message locally into LocalAiHistoryStore & chat stream immediately
      handleIncomingSingle(formattedMessage, false);

      try {
        const remoteSaved = await postMessageToServer(formattedMessage);
        persistMessageLocally(remoteSaved);
        return true;
      } catch {
        // Keep locally persisted message playable even if offline
        return true;
      } finally {
        setIsSending(false);
      }
    },
    [clientId, handleIncomingSingle, persistMessageLocally, postMessageToServer, senderPhone]
  );

  const sendBotMessage = useCallback(
    async (params: { text: string; botActions?: ChatBotAction[] }): Promise<boolean> => {
      const cleanText = params.text.trim();
      if (!cleanText) return false;

      const botMsg: MessengerMessage = {
        id: `bot-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
        senderId: 'catrin-bot',
        senderRole: 'bot',
        senderName: 'Catrin Bot',
        text: cleanText,
        isVoice: false,
        botActions: params.botActions,
        createdAt: new Date().toISOString(),
      };

      handleIncomingSingle(botMsg, false);

      try {
        const remoteSaved = await postMessageToServer(botMsg);
        persistMessageLocally(remoteSaved);
      } catch {
        // Already persisted locally
      }
      return true;
    },
    [handleIncomingSingle, persistMessageLocally, postMessageToServer]
  );

  const deleteMessage = useCallback(
    async (messageId: string) => {
      if (!messageId) return;
      if (playingMessageId === messageId) {
        stopVoicePlayback();
      }
      deletedIdsRef.current.add(messageId);
      seenIdsRef.current.delete(messageId);
      setBlockedAutoPlayMsg((prev) => (prev?.id === messageId ? null : prev));
      setMessages((prev) => prev.filter((m) => m.id !== messageId));

      const updated = LocalAiHistoryStore.deleteVoiceMessage(
        resolvedUserIdRef.current,
        messageId
      );
      onLocalHistoryChangedRef.current?.(updated);

      try {
        await fetch(`/api/messenger/messages/${encodeURIComponent(messageId)}`, {
          method: 'DELETE',
        });
      } catch {
        // Already removed from local UI and LocalAiHistoryStore
      }
    },
    [playingMessageId, stopVoicePlayback]
  );

  const clearMessenger = useCallback(async () => {
    stopVoicePlayback();
    seenIdsRef.current.clear();
    LocalAiHistoryStore.clearVoiceMessages(resolvedUserIdRef.current);
    onLocalHistoryChangedRef.current?.(LocalAiHistoryStore.getAll(resolvedUserIdRef.current));
    setMessages([]);
    setUnreadCount(0);

    try {
      await fetch('/api/messenger/messages', { method: 'DELETE' });
    } catch {
      // Ignore network error
    }
  }, [stopVoicePlayback]);

  const markRead = useCallback(() => {
    setUnreadCount(0);
  }, []);

  return {
    clientId,
    role,
    setRole,
    autoPlayIncoming,
    setAutoPlayIncoming,
    messages,
    connectionState,
    onlineCount,
    ownerOnline,
    unreadCount,
    markRead,
    isSending,
    sendError,
    blockedAutoPlayMsg,
    audioUnlocked,
    playingMessageId,
    playVoiceMessage,
    stopVoicePlayback,
    unlockAudioAndPlayPending,
    uploadAudioBlob,
    uploadVideoBlob,
    sendMessage,
    sendBotMessage,
    deleteMessage,
    clearMessenger,
    isSpeechActive,
    speechTranscript,
    startSpeechRecognition,
    stopSpeechRecognition,
  };
}
