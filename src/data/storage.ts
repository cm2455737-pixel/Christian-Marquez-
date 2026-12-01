import { BarbershopCatalog } from './catalog';
import type {
  AiHistoryRecord,
  BookedSlot,
  Booking,
  MessengerMessage,
  ReferralEvent,
  ReferralProfile,
} from '../types';

const PROFILE_KEY = 'catrin_client_profile_v1';
const BOOKINGS_KEY = 'catrin_bookings_v1';
const REFERRALS_KEY = 'catrin_referrals_v1';
const REFERRAL_EVENTS_KEY = 'catrin_referral_events_v1';
const AI_HISTORY_KEY = 'catrin_ai_history_v1';

export interface ClientProfile {
  name: string;
  phone: string;
  active: boolean;
}

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJson<T>(key: string, value: T): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota issues
  }
}

export const ClientProfileStore = {
  load(): ClientProfile {
    return readJson<ClientProfile>(PROFILE_KEY, { name: '', phone: '', active: false });
  },

  save(name: string, phone: string, active?: boolean): ClientProfile {
    const current = this.load();
    const next: ClientProfile = {
      name: name.trim().slice(0, 70),
      phone: phone.trim().slice(0, 25),
      active: active ?? current.active,
    };
    writeJson(PROFILE_KEY, next);
    return next;
  },

  isPhoneSessionActive(): boolean {
    const profile = this.load();
    const digits = profile.phone.replace(/\D/g, '');
    return profile.active && digits.length >= 7;
  },

  setPhoneSessionActive(active: boolean): void {
    const current = this.load();
    writeJson(PROFILE_KEY, { ...current, active });
  },

  getUserId(profile: ClientProfile): string {
    const digits = profile.phone.replace(/\D/g, '');
    return `phone_${digits || 'local'}`;
  },
};

export const LocalBookingsStore = {
  getAll(): Booking[] {
    return readJson<Booking[]>(BOOKINGS_KEY, []);
  },

  getForUser(userId: string): Booking[] {
    return this.getAll()
      .filter((b) => b.userId === userId)
      .sort((a, b) => {
        if (a.status !== b.status) return a.status === 'pending' ? -1 : 1;
        if (a.date !== b.date) return a.date.localeCompare(b.date);
        return a.time.localeCompare(b.time);
      });
  },

  getPendingSlotsForDate(date: string): BookedSlot[] {
    return this.getAll()
      .filter((b) => b.date === date && b.status === 'pending')
      .map((b) => ({
        id: b.slotId,
        userId: b.userId,
        bookingId: b.id,
        date: b.date,
        time: b.time,
        barber: b.barber,
      }));
  },

  saveBooking(booking: Booking): void {
    const all = this.getAll().filter((b) => b.id !== booking.id);
    all.push(booking);
    writeJson(BOOKINGS_KEY, all);
  },

  markCancelled(bookingId: string): void {
    const all = this.getAll().map((b) =>
      b.id === bookingId ? { ...b, status: 'cancelled' as const } : b
    );
    writeJson(BOOKINGS_KEY, all);
  },

  exportCompanionJson(bookings: Booking[]): string {
    const payload = bookings.map((b) => ({
      id: b.id,
      name: b.clientName,
      ...(b.clientPhone ? { phone: b.clientPhone } : {}),
      service: b.serviceName,
      barber: b.barber,
      date: b.date,
      time: b.time,
      price: b.price,
      ...(b.promoCodeUsed ? { promoCode: b.promoCodeUsed } : {}),
      ...(b.discountUsd > 0 ? { discountUsd: b.discountUsd } : {}),
      duration: b.duration,
      status: b.status,
      ...(b.notes ? { notes: b.notes } : {}),
      createdAt: b.createdAt || new Date().toISOString(),
    }));
    return JSON.stringify(payload, null, 2);
  },
};

export const LocalReferralStore = {
  generateInviteCode(userId: string, phone = ''): string {
    const digits = phone.replace(/\D/g, '') || userId.replace(/\D/g, '');
    if (digits.length >= 4) {
      return `CATRIN-${digits.slice(-4)}`;
    }
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let hash = 0;
    for (let i = 0; i < userId.length; i++) {
      hash = (hash * 31 + userId.charCodeAt(i)) | 0;
    }
    hash = Math.abs(hash);
    let suffix = '';
    for (let i = 0; i < 4; i++) {
      suffix += chars[hash % chars.length];
      hash = Math.floor(hash / chars.length);
    }
    return `CATRIN-${suffix}`;
  },

  ensureProfile(userId: string, phone = ''): ReferralProfile {
    const map = readJson<Record<string, ReferralProfile>>(REFERRALS_KEY, {});
    if (map[userId]) return map[userId];
    const baseCode = this.generateInviteCode(userId, phone);
    const occupied = Object.values(map).find((p) => p.inviteCode === baseCode);
    const finalCode =
      !occupied || occupied.userId === userId
        ? baseCode
        : `${baseCode}${(Math.abs(userId.length * 17) % 90) + 10}`;
    const created: ReferralProfile = {
      userId,
      inviteCode: finalCode,
      pointsBalance: 0,
      totalInvites: 0,
      updatedAt: Date.now(),
    };
    map[userId] = created;
    writeJson(REFERRALS_KEY, map);
    return created;
  },

  getEvents(userId: string): ReferralEvent[] {
    return readJson<ReferralEvent[]>(REFERRAL_EVENTS_KEY, [])
      .filter((e) => e.userId === userId)
      .sort((a, b) => b.createdAt - a.createdAt)
      .slice(0, 30);
  },

  validateFriendCode(
    currentUserId: string,
    rawCode: string
  ): { valid: true; normalizedCode: string; discountUsd: number } | { valid: false; reasonEs: string; reasonEn: string } {
    const normalized = rawCode.trim().toUpperCase();
    if (!/^CATRIN-[A-Z0-9]{4,8}$/.test(normalized)) {
      return {
        valid: false,
        reasonEs: 'Usa un código válido tipo CATRIN-1234.',
        reasonEn: 'Enter a valid invite code like CATRIN-1234.',
      };
    }
    const map = readJson<Record<string, ReferralProfile>>(REFERRALS_KEY, {});
    const own = map[currentUserId];
    if (own && own.inviteCode.toUpperCase() === normalized) {
      return {
        valid: false,
        reasonEs: 'No puedes usar tu propio código de referido.',
        reasonEn: 'You cannot apply your own referral invite code.',
      };
    }
    return {
      valid: true,
      normalizedCode: normalized,
      discountUsd: BarbershopCatalog.REFERRAL_DISCOUNT_MXN,
    };
  },

  recordBookingRewards(params: {
    currentUserId: string;
    phone: string;
    bookingId: string;
    friendCodeUsed: string | null;
    redeemPoints: boolean;
    discountUsd: number;
  }): { profile: ReferralProfile; events: ReferralEvent[] } {
    const current = this.ensureProfile(params.currentUserId, params.phone);
    const map = readJson<Record<string, ReferralProfile>>(REFERRALS_KEY, {});
    const events = readJson<ReferralEvent[]>(REFERRAL_EVENTS_KEY, []);

    const normalizedCode = params.friendCodeUsed?.trim().toUpperCase() || null;
    let newBalance = current.pointsBalance;

    if (params.redeemPoints && current.pointsBalance >= BarbershopCatalog.POINTS_REDEMPTION_COST) {
      newBalance -= BarbershopCatalog.POINTS_REDEMPTION_COST;
      events.push({
        id: `ev-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        userId: params.currentUserId,
        bookingId: params.bookingId,
        codeUsed: `PTS-${BarbershopCatalog.POINTS_REDEMPTION_COST}`,
        pointsDelta: -BarbershopCatalog.POINTS_REDEMPTION_COST,
        discountUsd: params.discountUsd,
        summary: `Canje de ${BarbershopCatalog.POINTS_REDEMPTION_COST} pts (-$${params.discountUsd} MXN)`,
        createdAt: Date.now(),
      });
    } else if (
      normalizedCode &&
      normalizedCode.toUpperCase() !== current.inviteCode.toUpperCase()
    ) {
      events.push({
        id: `ev-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        userId: params.currentUserId,
        bookingId: params.bookingId,
        codeUsed: normalizedCode,
        pointsDelta: 0,
        discountUsd: params.discountUsd,
        summary: `Descuento referido ${normalizedCode} (-$${params.discountUsd} MXN)`,
        createdAt: Date.now(),
      });

      const referrer = Object.values(map).find(
        (p) => p.inviteCode.toUpperCase() === normalizedCode && p.userId !== params.currentUserId
      );
      if (referrer) {
        map[referrer.userId] = {
          ...referrer,
          pointsBalance: referrer.pointsBalance + BarbershopCatalog.REFERRAL_POINTS_EARNED,
          totalInvites: referrer.totalInvites + 1,
          updatedAt: Date.now(),
        };
        events.push({
          id: `ev-ref-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          userId: referrer.userId,
          bookingId: params.bookingId,
          codeUsed: normalizedCode,
          pointsDelta: BarbershopCatalog.REFERRAL_POINTS_EARNED,
          discountUsd: 0,
          summary: `+${BarbershopCatalog.REFERRAL_POINTS_EARNED} pts por amigo invitado`,
          createdAt: Date.now(),
        });
      }
    }

    newBalance += BarbershopCatalog.BOOKING_LOYALTY_POINTS;
    const updatedProfile: ReferralProfile = {
      ...current,
      pointsBalance: newBalance,
      updatedAt: Date.now(),
    };
    map[params.currentUserId] = updatedProfile;

    events.push({
      id: `ev-loy-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      userId: params.currentUserId,
      bookingId: params.bookingId,
      codeUsed: current.inviteCode,
      pointsDelta: BarbershopCatalog.BOOKING_LOYALTY_POINTS,
      discountUsd: 0,
      summary: `+${BarbershopCatalog.BOOKING_LOYALTY_POINTS} pts por cita reservada`,
      createdAt: Date.now() + 1,
    });

    writeJson(REFERRALS_KEY, map);
    writeJson(REFERRAL_EVENTS_KEY, events);

    return {
      profile: updatedProfile,
      events: this.getEvents(params.currentUserId),
    };
  },
};

export const LocalAiHistoryStore = {
  getAll(userId: string): AiHistoryRecord[] {
    return readJson<AiHistoryRecord[]>(AI_HISTORY_KEY, [])
      .filter((r) => r.userId === userId)
      .sort((a, b) => b.createdAt - a.createdAt)
      .slice(0, 50);
  },

  addRecord(record: Omit<AiHistoryRecord, 'id' | 'createdAt'>): AiHistoryRecord[] {
    const all = readJson<AiHistoryRecord[]>(AI_HISTORY_KEY, []);
    const createdAt = record.createdIso ? Date.parse(record.createdIso) || Date.now() : Date.now();
    all.unshift({
      ...record,
      id: record.messageId || `ai-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      prompt: record.prompt.slice(0, 500),
      response: record.response.slice(0, 4000),
      createdAt,
    });
    this._persistSafely(all.slice(0, 120));
    return this.getAll(record.userId);
  },

  saveVoiceMessage(userId: string, msg: MessengerMessage): AiHistoryRecord[] {
    const all = readJson<AiHistoryRecord[]>(AI_HISTORY_KEY, []).filter(
      (r) => !(r.userId === userId && (r.messageId === msg.id || r.id === msg.id))
    );

    const parsedCreated = Date.parse(msg.createdAt);
    const createdAt = Number.isFinite(parsedCreated) ? parsedCreated : Date.now();
    const durationLabel =
      typeof msg.durationSec === 'number' && msg.durationSec > 0
        ? `${msg.durationSec}s`
        : typeof msg.videoDurationSec === 'number' && msg.videoDurationSec > 0
          ? `${msg.videoDurationSec}s`
          : 'media';

    const promptLabel = msg.isVideo
      ? `Video mensaje (${durationLabel}) · ${msg.senderName}`
      : msg.isVoice
        ? `Nota de voz (${durationLabel}) · ${msg.senderName}`
        : `Mensaje · ${msg.senderName}`;

    const defaultResponse = msg.isVideo
      ? `Mensaje de video (${msg.videoMimeType || 'video/webm'}, ${durationLabel}) guardado para reproducción`
      : `Mensaje de voz (${msg.mimeType || 'audio/webm'}, ${durationLabel}) guardado para reproducción`;

    const entry: AiHistoryRecord = {
      id: msg.id,
      userId,
      kind: 'VOICE',
      prompt: promptLabel,
      response: msg.text?.trim() || defaultResponse,
      modelId: 'voice-messenger',
      createdAt,
      messageId: msg.id,
      senderId: msg.senderId,
      senderRole: msg.senderRole,
      senderName: msg.senderName,
      senderPhone: msg.senderPhone,
      text: msg.text,
      audioBase64: msg.audioBase64,
      mimeType: msg.mimeType,
      durationSec: msg.durationSec,
      isVoice: msg.isVoice,
      videoBase64: msg.videoBase64,
      videoMimeType: msg.videoMimeType,
      isVideo: msg.isVideo,
      videoDurationSec: msg.videoDurationSec,
      gifUrl: msg.gifUrl,
      createdIso: msg.createdAt,
    };

    all.unshift(entry);
    this._persistSafely(all.slice(0, 120));
    return this.getAll(userId);
  },

  getVoiceMessages(userId: string): MessengerMessage[] {
    const records = readJson<AiHistoryRecord[]>(AI_HISTORY_KEY, [])
      .filter(
        (r) =>
          r.userId === userId &&
          (r.kind === 'VOICE' || (r.kind === 'CHAT' && Boolean(r.messageId))) &&
          (Boolean(r.audioBase64) || Boolean(r.videoBase64) || Boolean(r.text) || Boolean(r.gifUrl))
      )
      .sort((a, b) => a.createdAt - b.createdAt)
      .slice(-80);

    return records.map((r) => ({
      id: r.messageId || r.id,
      senderId: r.senderId || userId,
      senderRole: r.senderRole === 'owner' ? 'owner' : 'client',
      senderName: r.senderName || 'Cliente',
      senderPhone: r.senderPhone,
      text: r.text,
      audioBase64: r.audioBase64,
      mimeType: r.mimeType,
      durationSec: r.durationSec,
      isVoice: r.isVoice ?? Boolean(r.audioBase64),
      videoBase64: r.videoBase64,
      videoMimeType: r.videoMimeType,
      isVideo: r.isVideo ?? Boolean(r.videoBase64),
      videoDurationSec: r.videoDurationSec,
      gifUrl: r.gifUrl,
      createdAt: r.createdIso || new Date(r.createdAt).toISOString(),
    }));
  },

  deleteVoiceMessage(userId: string, messageId: string): AiHistoryRecord[] {
    const remaining = readJson<AiHistoryRecord[]>(AI_HISTORY_KEY, []).filter(
      (r) => !(r.userId === userId && (r.messageId === messageId || r.id === messageId))
    );
    writeJson(AI_HISTORY_KEY, remaining);
    return this.getAll(userId);
  },

  clearVoiceMessages(userId: string): void {
    const remaining = readJson<AiHistoryRecord[]>(AI_HISTORY_KEY, []).filter(
      (r) =>
        !(
          r.userId === userId &&
          (r.kind === 'VOICE' || (r.kind === 'CHAT' && Boolean(r.messageId)))
        )
    );
    writeJson(AI_HISTORY_KEY, remaining);
  },

  clearForUser(userId: string): void {
    const remaining = readJson<AiHistoryRecord[]>(AI_HISTORY_KEY, []).filter(
      (r) => r.userId !== userId
    );
    writeJson(AI_HISTORY_KEY, remaining);
  },

  _persistSafely(records: AiHistoryRecord[]): void {
    const next = [...records];
    while (next.length > 0) {
      try {
        localStorage.setItem(AI_HISTORY_KEY, JSON.stringify(next));
        return;
      } catch {
        // Trim oldest record if localStorage quota is full so newest voice notes always persist
        next.pop();
      }
    }
  },
};
