import express from 'express';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI, Type } from '@google/genai';
import { WebSocketServer, WebSocket } from 'ws';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = 3000;

interface ServiceInfo {
  price: number;
  duration: string;
}

const SERVICES: Record<string, ServiceInfo> = {
  'Corte clásico': { price: 25, duration: '45 min' },
  'Corte + barba': { price: 40, duration: '60 min' },
  'Arreglo de barba': { price: 20, duration: '30 min' },
  'Corte infantil': { price: 20, duration: '45 min' },
};

const BARBER_NAMES = ['Catrin', 'Marco', 'Javi', 'Diego', 'Rafa', 'Leo'];
const TIMES = [
  '09:15',
  '10:00',
  '11:00',
  '12:00',
  '13:00',
  '14:00',
  '15:00',
  '16:00',
  '17:00',
  '18:00',
  '19:00',
  '20:00',
];

interface ServerBooking {
  id: string;
  userId?: string;
  name: string;
  phone?: string;
  service: string;
  barber: string;
  anyBarber?: boolean;
  date: string;
  time: string;
  price: number;
  duration: string;
  status: 'pending' | 'cancelled';
  slotId: string;
  notes?: string;
  promoCode?: string;
  discountUsd?: number;
  createdAt: string;
}

function loadInitialBookings(): ServerBooking[] {
  try {
    const companionFile = path.join(__dirname, 'data', 'bookings.json');
    if (fs.existsSync(companionFile)) {
      const parsed = JSON.parse(fs.readFileSync(companionFile, 'utf8'));
      if (Array.isArray(parsed)) {
        return parsed.map((item) => ({
          id: String(item.id || `cb-${Date.now().toString(36)}`),
          userId: item.userId ? String(item.userId) : undefined,
          name: String(item.name || 'Cliente'),
          phone: item.phone ? String(item.phone) : undefined,
          service: String(item.service || 'Corte clásico'),
          barber: BARBER_NAMES.includes(item.barber) ? String(item.barber) : 'Catrin',
          anyBarber: Boolean(item.anyBarber),
          date: String(item.date || ''),
          time: String(item.time || '10:00'),
          price: Number(item.price || SERVICES[item.service]?.price || 25),
          duration: String(item.duration || SERVICES[item.service]?.duration || '45 min'),
          status: item.status === 'cancelled' ? 'cancelled' : 'pending',
          slotId: String(
            item.slotId ||
              `${item.date}_${String(item.time || '10:00').replace(':', '')}_${item.barber || 'Catrin'}`
          ),
          notes: item.notes ? String(item.notes) : undefined,
          promoCode: item.promoCode ? String(item.promoCode) : undefined,
          discountUsd: Number(item.discountUsd || 0),
          createdAt: String(item.createdAt || new Date().toISOString()),
        }));
      }
    }
  } catch {
    // Fallback to empty store
  }
  return [];
}

const bookingsStore: ServerBooking[] = loadInitialBookings();

interface MessengerMessage {
  id: string;
  senderId: string;
  senderRole: 'client' | 'owner';
  senderName: string;
  senderPhone?: string;
  text?: string;
  audioBase64?: string;
  mimeType?: string;
  durationSec?: number;
  isVoice: boolean;
  videoBase64?: string;
  videoMimeType?: string;
  isVideo?: boolean;
  videoDurationSec?: number;
  gifUrl?: string;
  createdAt: string;
}

const MESSENGER_FILE = path.join(__dirname, 'data', 'messenger.json');
const MAX_MESSENGER_HISTORY = 80;
const MAX_AUDIO_BASE64_LEN = 7_500_000;
const MAX_VIDEO_BASE64_LEN = 20_000_000;

function loadInitialMessenger(): MessengerMessage[] {
  try {
    if (fs.existsSync(MESSENGER_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(MESSENGER_FILE, 'utf8'));
      if (Array.isArray(parsed)) {
        return parsed.slice(-MAX_MESSENGER_HISTORY);
      }
    }
  } catch {
    // Fallback to empty store
  }
  return [];
}

function persistMessengerStore(items: MessengerMessage[]): void {
  try {
    const dir = path.dirname(MESSENGER_FILE);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    fs.writeFileSync(MESSENGER_FILE, JSON.stringify(items), 'utf8');
  } catch {
    // Ignore disk write failure on read-only environments
  }
}

const messengerStore: MessengerMessage[] = loadInitialMessenger();

function todayLocalISO(): string {
  const now = new Date();
  const local = new Date(now.getTime() - now.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 10);
}

function addDaysISO(baseIso: string, deltaDays: number): string {
  const d = new Date(`${baseIso}T12:00:00`);
  d.setDate(d.getDate() + deltaDays);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function buildAvailabilitySummary(daysAhead = 6): string {
  const lines: string[] = [];
  const today = todayLocalISO();
  const now = new Date();
  const nowMinutes = now.getHours() * 60 + now.getMinutes();

  let added = 0;
  for (let offset = 0; offset < 12 && added < daysAhead; offset++) {
    const iso = addDaysISO(today, offset);
    const dt = new Date(`${iso}T12:00:00`);
    if (dt.getDay() === 0) continue; // Closed Sundays
    added++;
    const weekday = new Intl.DateTimeFormat('es-MX', { weekday: 'long' }).format(dt);
    const activeForDate = bookingsStore.filter(
      (b) => b.date === iso && b.status === 'pending'
    );

    const slotSummaries = TIMES.map((time) => {
      if (iso === today) {
        const [h, m] = time.split(':').map(Number);
        if (h * 60 + m <= nowMinutes) return `${time}: pasado`;
      }
      const taken = new Set(
        activeForDate.filter((b) => b.time === time).map((b) => b.barber)
      );
      const open = BARBER_NAMES.filter((b) => !taken.has(b));
      return open.length > 0
        ? `${time} (${open.join('/')})`
        : `${time}: LLENO`;
    });

    lines.push(`${iso} (${weekday}): ${slotSummaries.join(', ')}`);
  }
  return lines.join('\n');
}

interface CreateBookingInput {
  name?: string;
  clientName?: string;
  phone?: string;
  clientPhone?: string;
  service?: string;
  serviceName?: string;
  barber?: string;
  date?: string;
  time?: string;
  notes?: string;
  userId?: string;
  promoCode?: string;
  promoCodeUsed?: string;
  discountUsd?: number;
}

function createBookingInStore(
  body: CreateBookingInput
):
  | { ok: true; status: 201; booking: ServerBooking }
  | { ok: false; status: 400 | 409; error: string } {
  const rawName = String(body.name || body.clientName || '').trim();
  const phone = String(body.phone || body.clientPhone || '').trim();
  const digits = phone.replace(/\D/g, '');
  const name = rawName || (digits.length >= 7 ? `Cliente ${digits.slice(-4)}` : '');
  const service = String(body.service || body.serviceName || '');
  const requestedBarber = String(body.barber || 'Sin preferencia');
  const date = String(body.date || '');
  const time = String(body.time || '');
  const notes = String(body.notes || '').trim().slice(0, 200);
  const userId = body.userId ? String(body.userId) : undefined;
  const promoCode =
    body.promoCode || body.promoCodeUsed
      ? String(body.promoCode || body.promoCodeUsed)
          .trim()
          .toUpperCase()
      : undefined;
  const discountRaw = Number(body.discountUsd || 0);

  if (!name || name.length > 70) {
    return {
      ok: false,
      status: 400,
      error: 'Escribe tu teléfono (al menos 7 dígitos) o tu nombre.',
    };
  }
  if (phone && (digits.length < 7 || phone.length > 25)) {
    return {
      ok: false,
      status: 400,
      error: 'Teléfono inválido (mínimo 7 dígitos).',
    };
  }
  const svc = SERVICES[service];
  if (!svc) {
    return { ok: false, status: 400, error: 'Elige un servicio válido.' };
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return { ok: false, status: 400, error: 'Fecha inválida (YYYY-MM-DD).' };
  }
  if (date < todayLocalISO()) {
    return { ok: false, status: 400, error: 'La fecha no puede ser pasada.' };
  }
  const weekday = new Date(`${date}T12:00:00`).getDay();
  if (weekday === 0) {
    return {
      ok: false,
      status: 400,
      error: 'Los domingos la barbería permanece cerrada.',
    };
  }
  if (!TIMES.includes(time)) {
    return { ok: false, status: 400, error: 'Selecciona un horario válido.' };
  }

  const takenBarbers = new Set(
    bookingsStore
      .filter((b) => b.date === date && b.time === time && b.status === 'pending')
      .map((b) => b.barber)
  );

  const anyBarber = requestedBarber === 'Sin preferencia';
  let assignedBarber = requestedBarber;
  if (anyBarber) {
    const open = BARBER_NAMES.find((b) => !takenBarbers.has(b));
    if (!open) {
      return {
        ok: false,
        status: 409,
        error: 'Todos los barberos están ocupados en ese horario. Elige otro.',
      };
    }
    assignedBarber = open;
  } else {
    if (!BARBER_NAMES.includes(requestedBarber)) {
      return { ok: false, status: 400, error: 'Barbero inválido.' };
    }
    if (takenBarbers.has(requestedBarber)) {
      return {
        ok: false,
        status: 409,
        error: `${requestedBarber} ya tiene ocupado ese horario. Elige otro.`,
      };
    }
  }

  const safeDiscount = Math.max(0, Math.min(svc.price, Math.floor(discountRaw)));
  const finalPrice = Math.max(0, svc.price - safeDiscount);
  const id = `cb-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  const slotId = `${date}_${time.replace(':', '')}_${assignedBarber}`;

  const saved: ServerBooking = {
    id,
    userId,
    name,
    phone: phone || undefined,
    service,
    barber: assignedBarber,
    anyBarber,
    date,
    time,
    price: finalPrice,
    duration: svc.duration,
    status: 'pending',
    slotId,
    notes: notes || undefined,
    promoCode,
    discountUsd: safeDiscount,
    createdAt: new Date().toISOString(),
  };

  bookingsStore.push(saved);
  return { ok: true, status: 201, booking: saved };
}

function buildDanielSystemInstruction(language: 'ES' | 'EN'): string {
  const langHint = language === 'ES' ? 'Spanish (Español)' : 'English';
  return [
    `You are Daniel, the expert virtual concierge for Catrin Men's Barbershop.`,
    `Preferred reply language right now: ${langHint} (always match the user's message language if they switch).`,
    `Be warm, concise, practical, and helpful about styling, grooming advice, scheduling, and shop information.`,
    `Never invent prices or barbers not in the official catalog below.`,
    ``,
    `Official Services & Prices:`,
    `- Corte clásico: $25 USD, 45 min (Cortes expertos que mezclan elegancia atemporal con precisión moderna.)`,
    `- Corte + barba: $40 USD, 60 min (Servicio completo con perfilado y detalle de barba.)`,
    `- Arreglo de barba: $20 USD, 30 min (Perfilado preciso de barba, patillas y contornos.)`,
    `- Corte infantil: $20 USD, 45 min (Paciencia y estilo para los más pequeños.)`,
    ``,
    `Official Barbers:`,
    `- Catrin (Fundador): Navaja clásica, 12 años, Lun – Sáb`,
    `- Marco (Degradados): Fades precisos, 8 años, Lun – Sáb`,
    `- Javi (Barba): Perfilado y detalle, 7 años, Lun – Sáb`,
    `- Diego (Estilo): Textura y tijera, 6 años, Lun – Sáb`,
    `- Rafa (Infantil): Cortes infantiles, 5 años, Lun – Sáb`,
    `- Leo (Maestro): Corte clásico, 20 años, Lun – Sáb`,
    `- Option "Sin preferencia" / "No preference" auto-assigns an available barber.`,
    ``,
    `Shop Details:`,
    `- Mexico Flagship (Puerto Peñasco): Catrin Men's Barber Shop, Av. Coahuila 444, Benito Juárez, 83554 Puerto Peñasco, Son. · Phone: +52 638 690 0967 · Rating: 4.7/5 (11 reviews) · Google Maps: https://maps.app.goo.gl/pQAGbNZB6USnxyFR8.`,
    `- Puerto Peñasco Hours: Monday to Saturday, 9:15 AM – 8:00 PM (opens 9:00 AM; closed Sundays).`,
    `- Amenities: Wheelchair-accessible entrance & parking, free parking, free Wi-Fi, debit card & NFC contactless payment.`,
    `- Cancellation policy: Cancel at least 3 hours in advance; no-shows are charged the full service amount.`,
    `- Referral & Loyalty: Share personal CATRIN-XXXX code for -$5 off a friend's booking (+100 pts for you); earn +50 pts per booking; redeem 200 pts for -$5 off.`,
    `- Instagram: @catrin_mens_barbershop`,
    `- Bookings generate an appointment + check-in QR code inside the Book / Citas tabs.`,
  ].join('\n');
}

function getGenAiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '25mb' }));

  // Health endpoint
  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      service: 'catrin-barbershop',
      node: process.version,
      uptime: Math.floor(process.uptime()),
    });
  });

  // Public Maps JS browser key endpoint (never hardcoded; reads from env secrets)
  app.get('/api/maps-config', (_req, res) => {
    const apiKey =
      process.env.VITE_GOOGLE_MAPS_API_KEY?.trim() ||
      process.env.GOOGLE_MAPS_API_KEY?.trim() ||
      process.env.MAPS_API_KEY?.trim() ||
      '';
    res.json({ apiKey });
  });

  // Catalog endpoint
  app.get('/api/services', (_req, res) => {
    res.json({
      services: SERVICES,
      barbers: ['Sin preferencia', ...BARBER_NAMES],
      times: TIMES,
    });
  });

  // Booked slots for a date
  app.get('/api/slots', (req, res) => {
    const date = String(req.query.date || '');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      res.status(400).json({ error: 'Provide ?date=YYYY-MM-DD' });
      return;
    }

    const activeForDate = bookingsStore.filter(
      (b) => b.date === date && b.status === 'pending'
    );

    const bookedSlots = activeForDate.map((b) => ({
      id: b.slotId,
      userId: b.userId || '',
      bookingId: b.id,
      date: b.date,
      time: b.time,
      barber: b.barber,
    }));

    const slots = TIMES.map((time) => {
      const takenBarbers = activeForDate
        .filter((b) => b.time === time)
        .map((b) => b.barber);
      const openCount = Math.max(0, BARBER_NAMES.length - new Set(takenBarbers).size);
      return {
        time,
        available: openCount > 0,
        openCount,
        takenBarbers,
      };
    });

    res.json({ date, slots, bookedSlots });
  });

  // List bookings
  app.get('/api/bookings', (req, res) => {
    let list = [...bookingsStore];
    const userId = req.query.userId ? String(req.query.userId) : '';
    const date = req.query.date ? String(req.query.date) : '';
    const barber = req.query.barber ? String(req.query.barber) : '';

    if (userId) list = list.filter((b) => b.userId === userId);
    if (date) list = list.filter((b) => b.date === date);
    if (barber) list = list.filter((b) => b.barber === barber);

    list.sort((a, b) => {
      if (a.status !== b.status) return a.status === 'pending' ? -1 : 1;
      if (a.date !== b.date) return a.date.localeCompare(b.date);
      return a.time.localeCompare(b.time);
    });

    res.json({ bookings: list, total: list.length });
  });

  // Create booking
  app.post('/api/bookings', (req, res) => {
    const result = createBookingInStore((req.body || {}) as CreateBookingInput);
    if (!result.ok) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    res.status(201).json({ booking: result.booking });
  });

  // Cancel booking
  app.patch('/api/bookings/:id/cancel', (req, res) => {
    const { id } = req.params;
    const found = bookingsStore.find((b) => b.id === id);
    if (!found) {
      res.status(404).json({ error: 'Booking not found' });
      return;
    }
    found.status = 'cancelled';
    res.json({ booking: found });
  });

  app.delete('/api/bookings/:id', (req, res) => {
    const { id } = req.params;
    const idx = bookingsStore.findIndex((b) => b.id === id);
    if (idx === -1) {
      res.status(404).json({ error: 'Booking not found' });
      return;
    }
    bookingsStore.splice(idx, 1);
    res.status(204).end();
  });

  // Daniel AI Chat (SSE streaming with optional Google Maps Grounding)
  app.post('/api/ai/chat', async (req, res) => {
    const ai = getGenAiClient();
    if (!ai) {
      res.status(503).json({
        error: 'GEMINI_API_KEY is not configured on the server.',
      });
      return;
    }

    const body = req.body || {};
    const message = String(body.message || '').trim();
    const language: 'ES' | 'EN' = body.language === 'EN' ? 'EN' : 'ES';
    const modelMode = String(body.modelMode || 'FLASH_BALANCED');
    const useMapsGrounding = Boolean(body.useMapsGrounding);
    const userLat = typeof body.userLat === 'number' ? body.userLat : 31.306705;
    const userLng = typeof body.userLng === 'number' ? body.userLng : -113.5394319;
    const rawHistory = Array.isArray(body.history) ? body.history : [];
    const contextSummary =
      typeof body.contextSummary === 'string' ? body.contextSummary.trim().slice(0, 1200) : '';

    if (!message) {
      res.status(400).json({ error: 'Message is required.' });
      return;
    }

    const modelName =
      modelMode === 'FLASH_FAST' ? 'gemini-3.1-flash-lite' : 'gemini-4-hydrogen';

    const historyContents = rawHistory
      .slice(-12)
      .filter((m: { text?: string }) => typeof m?.text === 'string' && m.text.trim().length > 0)
      .map((m: { fromUser?: boolean; text: string }) => ({
        role: m.fromUser ? 'user' : 'model',
        parts: [{ text: m.text }],
      }));

    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');

    try {
      const baseInstruction = buildDanielSystemInstruction(language);
      const systemInstruction = contextSummary
        ? `${baseInstruction}\n\nLive User Session Context:\n${contextSummary}`
        : baseInstruction;

      const config: Record<string, unknown> = {
        systemInstruction,
      };

      if (useMapsGrounding) {
        config.tools = [{ googleMaps: {} }];
        config.toolConfig = {
          retrievalConfig: {
            latLng: { latitude: userLat, longitude: userLng },
            languageCode: language === 'ES' ? 'es-MX' : 'en-US',
          },
        };
      }

      const stream = await ai.models.generateContentStream({
        model: modelName,
        contents: [
          ...historyContents,
          { role: 'user', parts: [{ text: message }] },
        ],
        config,
      });

      const discoveredSources = new Map<string, { title: string; uri: string; placeId?: string }>();

      for await (const chunk of stream) {
        const delta = chunk.text ?? '';
        const chunks = chunk.candidates?.[0]?.groundingMetadata?.groundingChunks;
        if (Array.isArray(chunks)) {
          for (const gc of chunks) {
            const maps = (gc as { maps?: { uri?: string; title?: string; placeId?: string } }).maps;
            if (maps?.uri && maps?.title) {
              discoveredSources.set(maps.uri, {
                title: maps.title,
                uri: maps.uri,
                placeId: maps.placeId,
              });
            }
          }
        }
        res.write(
          `data: ${JSON.stringify({
            delta,
            mapsSources: Array.from(discoveredSources.values()),
            done: false,
          })}\n\n`
        );
      }

      res.write(
        `data: ${JSON.stringify({
          delta: '',
          mapsSources: Array.from(discoveredSources.values()),
          done: true,
        })}\n\n`
      );
      res.end();
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : 'AI request failed';
      res.write(`data: ${JSON.stringify({ error: errMsg, done: true })}\n\n`);
      res.end();
    }
  });

  // Audio Transcription via gemini-3.5-transcribe
  app.post('/api/ai/transcribe', async (req, res) => {
    const ai = getGenAiClient();
    if (!ai) {
      res.status(503).json({
        error: 'GEMINI_API_KEY is not configured on the server.',
      });
      return;
    }

    const body = req.body || {};
    const audioBase64 = String(body.audioBase64 || '');
    const rawMimeType = String(body.mimeType || 'audio/webm');
    const mimeType = rawMimeType.split(';')[0].trim() || 'audio/webm';
    const language: 'ES' | 'EN' = body.language === 'EN' ? 'EN' : 'ES';

    if (!audioBase64) {
      res.status(400).json({ error: 'Audio payload is empty.' });
      return;
    }

    const promptText =
      language === 'ES'
        ? 'Transcribe con exactitud lo que se dice en este audio. Devuelve solo la transcripción limpia en el idioma hablado.'
        : 'Accurately transcribe what is spoken in this audio recording. Return only the clean transcript in the spoken language.';

    try {
      const response = await ai.models.generateContent({
        model: 'gemini-3.5-transcribe',
        contents: {
          parts: [
            { inlineData: { mimeType, data: audioBase64 } },
            { text: promptText },
          ],
        },
      });

      const transcript = (response.text ?? '').trim();
      if (!transcript) {
        res.status(422).json({
          error:
            language === 'ES'
              ? 'No se detectó voz clara en el audio.'
              : 'No clear speech detected in the audio.',
        });
        return;
      }
      res.json({ text: transcript });
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : 'Transcription failed';
      res.status(500).json({ error: errMsg });
    }
  });

  // Daniel TTS Voice Reply via gemini-3.8-flash-lite-tts
  app.post('/api/ai/tts', async (req, res) => {
    const ai = getGenAiClient();
    if (!ai) {
      res.status(503).json({
        error: 'GEMINI_API_KEY is not configured on the server.',
      });
      return;
    }

    const body = req.body || {};
    const text = String(body.text || '').trim().slice(0, 1200);
    const voiceName = ['Fenrir', 'Puck', 'Charon', 'Kore', 'Aoede'].includes(
      String(body.voiceName || '')
    )
      ? String(body.voiceName)
      : 'Fenrir';

    if (!text) {
      res.status(400).json({ error: 'Text is required for speech synthesis.' });
      return;
    }

    try {
      const response = await ai.models.generateContent({
        model: 'gemini-3.8-flash-lite-tts',
        contents: [
          {
            role: 'user',
            parts: [{ text }],
          },
        ],
        config: {
          responseModalities: ['AUDIO'],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName },
            },
          },
        },
      });

      const audioBase64 =
        response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
      if (!audioBase64) {
        res.status(500).json({ error: 'No audio generated.' });
        return;
      }

      res.json({ audioBase64, mimeType: 'audio/wav' });
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : 'TTS generation failed';
      res.status(500).json({ error: errMsg });
    }
  });

  // Smart Appointment-Capture & Booking Bot (Gemini + live slot knowledge)
  app.post('/api/ai/booking-assistant', async (req, res) => {
    const ai = getGenAiClient();
    if (!ai) {
      res.status(503).json({
        error: 'GEMINI_API_KEY is not configured on the server.',
      });
      return;
    }

    const body = req.body || {};
    const language: 'ES' | 'EN' = body.language === 'EN' ? 'EN' : 'ES';
    const audioBase64 = typeof body.audioBase64 === 'string' ? body.audioBase64 : '';
    const audioMimeType =
      typeof body.mimeType === 'string' && body.mimeType.trim()
        ? body.mimeType.trim()
        : 'audio/webm';
    let userMessage = String(body.message || '').trim();
    const clientName = String(body.clientName || '').trim();
    const clientPhone = String(body.clientPhone || '').trim();
    const userId = body.userId ? String(body.userId) : undefined;
    const rawHistory = Array.isArray(body.history) ? body.history : [];
    const draftBooking =
      body.draftBooking && typeof body.draftBooking === 'object' ? body.draftBooking : {};
    const confirmBook = Boolean(body.confirmBook);
    const ttsEnabled = body.ttsEnabled !== false;

    try {
      // 1. Transcribe voice audio if audio was sent without text
      let transcript = userMessage;
      if (audioBase64 && !userMessage) {
        const promptText =
          language === 'ES'
            ? 'Transcribe con exactitud lo que se dice en este audio en español o inglés. Devuelve solo el texto hablado limpio.'
            : 'Accurately transcribe what is spoken in this audio. Return only the clean spoken text.';
        const transcribeResp = await ai.models.generateContent({
          model: 'gemini-3.5-transcribe',
          contents: {
            parts: [
              { inlineData: { mimeType: audioMimeType, data: audioBase64 } },
              { text: promptText },
            ],
          },
        });
        transcript = (transcribeResp.text ?? '').trim();
        userMessage = transcript;
      }

      if (!userMessage && !confirmBook) {
        res.status(422).json({
          error:
            language === 'ES'
              ? 'No se detectó voz clara ni texto. Intenta hablar más cerca del micrófono.'
              : 'No clear speech or text detected. Try speaking closer to the microphone.',
        });
        return;
      }

      const todayIso = todayLocalISO();
      const weekdayNow = new Intl.DateTimeFormat('es-MX', { weekday: 'long' }).format(
        new Date(`${todayIso}T12:00:00`)
      );
      const availabilitySummary = buildAvailabilitySummary(6);

      const historyText = rawHistory
        .slice(-8)
        .filter((m: { text?: string }) => typeof m?.text === 'string' && m.text.trim())
        .map(
          (m: { fromUser?: boolean; text: string }) =>
            `${m.fromUser ? 'Cliente' : 'Asistente'}: ${m.text.trim()}`
        )
        .join('\n');

      const bookingSystemInstruction = [
        `Eres el asistente de citas de Catrin Men's Barbershop (Puerto Peñasco, Son.).`,
        `REGLAS CRÍTICAS:`,
        `1) NUNCA repitas mensajes genéricos ni el mismo saludo enlatado. Responde de forma directa, natural y específica a lo que pregunta o pide el usuario.`,
        `2) Tu única función es responder dudas reales (servicios, precios, barberos, horarios, disponibilidad en vivo) y CAPTURAR los datos para AGENDAR una cita real.`,
        `3) Idioma: responde en ${language === 'ES' ? 'español' : 'inglés'} (o en el idioma en que te habló el usuario).`,
        `4) Fecha de hoy: ${todayIso} (${weekdayNow}). Cerrado los domingos.`,
        `5) Servicios oficiales (usa estos nombres exactos en captured.service):`,
        `   - "Corte clásico" ($25 USD, 45 min)`,
        `   - "Corte + barba" ($40 USD, 60 min)`,
        `   - "Arreglo de barba" ($20 USD, 30 min)`,
        `   - "Corte infantil" ($20 USD, 45 min)`,
        `6) Barberos oficiales (usa nombre exacto en captured.barber): "Sin preferencia", "Catrin", "Marco", "Javi", "Diego", "Rafa", "Leo".`,
        `7) Horarios válidos (HH:MM): ${TIMES.join(', ')}.`,
        `8) Disponibilidad real de los próximos días:\n${availabilitySummary}`,
        `9) Borrador actual capturado: ${JSON.stringify(draftBooking)}`,
        `10) Perfil conocido del usuario: nombre="${clientName}", teléfono="${clientPhone}". Usa estos valores por defecto si el usuario no da otro nombre/teléfono.`,
        `11) Pon shouldBookNow=true ÚNICAMENTE cuando ya tengas service, date (YYYY-MM-DD válida lun-sáb), time (HH:MM válido), y (clientName o clientPhone de 7+ dígitos) Y el usuario esté pidiendo agendar o confirmando la cita. Si falta algún dato, pon shouldBookNow=false y pídelo brevemente en replyText.`,
      ].join('\n');

      const promptBody = confirmBook
        ? `El usuario presionó Confirmar Cita para el borrador actual. Valida los datos y confirma si está completo.`
        : `${historyText ? `Historial reciente:\n${historyText}\n\n` : ''}Mensaje actual del cliente: "${userMessage}"`;

      const aiResult = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: promptBody,
        config: {
          systemInstruction: bookingSystemInstruction,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              replyText: {
                type: Type.STRING,
                description:
                  'Concise natural reply answering the user question and/or asking for the missing appointment details.',
              },
              captured: {
                type: Type.OBJECT,
                properties: {
                  service: { type: Type.STRING },
                  barber: { type: Type.STRING },
                  date: { type: Type.STRING },
                  time: { type: Type.STRING },
                  clientName: { type: Type.STRING },
                  clientPhone: { type: Type.STRING },
                  notes: { type: Type.STRING },
                },
              },
              missingFields: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              shouldBookNow: { type: Type.BOOLEAN },
            },
            required: ['replyText', 'captured', 'missingFields', 'shouldBookNow'],
          },
        },
      });

      const parsed = JSON.parse(aiResult.text || '{}') as {
        replyText?: string;
        captured?: {
          service?: string;
          barber?: string;
          date?: string;
          time?: string;
          clientName?: string;
          clientPhone?: string;
          notes?: string;
        };
        missingFields?: string[];
        shouldBookNow?: boolean;
      };

      const mergedCaptured = {
        service: parsed.captured?.service || draftBooking.service || '',
        barber: parsed.captured?.barber || draftBooking.barber || 'Sin preferencia',
        date: parsed.captured?.date || draftBooking.date || '',
        time: parsed.captured?.time || draftBooking.time || '',
        clientName: parsed.captured?.clientName || draftBooking.clientName || clientName || '',
        clientPhone: parsed.captured?.clientPhone || draftBooking.clientPhone || clientPhone || '',
        notes: parsed.captured?.notes || draftBooking.notes || '',
      };

      let replyText = (parsed.replyText || '').trim();
      let bookedAppointment: ServerBooking | null = null;
      const missingFields = Array.isArray(parsed.missingFields) ? parsed.missingFields : [];

      if (parsed.shouldBookNow || confirmBook) {
        const bookResult = createBookingInStore({
          userId,
          name: mergedCaptured.clientName,
          phone: mergedCaptured.clientPhone,
          service: mergedCaptured.service,
          barber: mergedCaptured.barber || 'Sin preferencia',
          date: mergedCaptured.date,
          time: mergedCaptured.time,
          notes: mergedCaptured.notes,
        });

        if (bookResult.ok) {
          bookedAppointment = bookResult.booking;
          replyText =
            language === 'ES'
              ? `¡Cita agendada! ${bookedAppointment.service} con ${bookedAppointment.barber} el ${bookedAppointment.date} a las ${bookedAppointment.time} ($${bookedAppointment.price} USD). Folio: ${bookedAppointment.id}.`
              : `Appointment booked! ${bookedAppointment.service} with ${bookedAppointment.barber} on ${bookedAppointment.date} at ${bookedAppointment.time} ($${bookedAppointment.price} USD). Pass ID: ${bookedAppointment.id}.`;
        } else {
          replyText =
            language === 'ES'
              ? `No pude cerrar la cita todavía: ${bookResult.error}`
              : `I couldn't finalize the booking yet: ${bookResult.error}`;
        }
      }

      // Optional TTS audio reply via gemini-3.8-flash-lite-tts
      let replyAudioBase64: string | undefined;
      let replyMimeType: string | undefined;
      if (ttsEnabled && replyText) {
        try {
          const ttsResp = await ai.models.generateContent({
            model: 'gemini-3.8-flash-lite-tts',
            contents: [{ role: 'user', parts: [{ text: replyText.slice(0, 800) }] }],
            config: {
              responseModalities: ['AUDIO'],
              speechConfig: {
                voiceConfig: {
                  prebuiltVoiceConfig: { voiceName: 'Fenrir' },
                },
              },
            },
          });
          const data = ttsResp.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
          if (data) {
            replyAudioBase64 = data;
            replyMimeType = 'audio/wav';
          }
        } catch {
          // Return text + booking result gracefully even if TTS quota/audio temporarily unavailable
        }
      }

      res.json({
        transcript,
        replyText,
        captured: mergedCaptured,
        missingFields,
        readyToConfirm: Boolean(
          !bookedAppointment &&
            mergedCaptured.service &&
            mergedCaptured.date &&
            mergedCaptured.time &&
            (mergedCaptured.clientName || mergedCaptured.clientPhone)
        ),
        bookedAppointment,
        audioBase64: replyAudioBase64,
        mimeType: replyMimeType,
      });
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : 'Booking assistant failed';
      res.status(500).json({ error: errMsg });
    }
  });

  // HTTP server + Real-Time WebSocket Messenger (/ws/messenger)
  const httpServer = http.createServer(app);
  const wss = new WebSocketServer({ server: httpServer, path: '/ws/messenger' });

  wss.on('error', (err) => {
    console.error('WebSocketServer error:', err.message);
  });

  httpServer.on('error', (err) => {
    console.error('HTTP server error:', err.message);
    process.exit(1);
  });

  interface ConnectedPeer {
    clientId: string;
    role: 'client' | 'owner';
    name: string;
  }

  const connectedPeers = new Map<WebSocket, ConnectedPeer>();

  const getPresence = () => {
    let ownerOnline = false;
    for (const peer of connectedPeers.values()) {
      if (peer.role === 'owner') ownerOnline = true;
    }
    return {
      onlineCount: connectedPeers.size,
      ownerOnline,
    };
  };

  const broadcastWs = (payload: Record<string, unknown>) => {
    const serialized = JSON.stringify(payload);
    for (const client of wss.clients) {
      if (client.readyState === WebSocket.OPEN) {
        client.send(serialized);
      }
    }
  };

  const acceptMessengerPayload = (raw: Record<string, unknown>): MessengerMessage | null => {
    const id = String(raw.id || `msg-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`);
    const existing = messengerStore.find((m) => m.id === id);
    if (existing) return existing;

    const audioBase64 = typeof raw.audioBase64 === 'string' ? raw.audioBase64 : '';
    const videoBase64 = typeof raw.videoBase64 === 'string' ? raw.videoBase64 : '';
    const text = typeof raw.text === 'string' ? raw.text.trim().slice(0, 2000) : '';
    const gifUrl =
      typeof raw.gifUrl === 'string' && raw.gifUrl.trim().length > 0
        ? raw.gifUrl.trim().slice(0, 600)
        : undefined;
    if (!audioBase64 && !videoBase64 && !text && !gifUrl) return null;
    if (audioBase64.length > MAX_AUDIO_BASE64_LEN) return null;
    if (videoBase64.length > MAX_VIDEO_BASE64_LEN) return null;

    const msg: MessengerMessage = {
      id,
      senderId: String(raw.senderId || 'anon'),
      senderRole: raw.senderRole === 'owner' ? 'owner' : 'client',
      senderName: String(raw.senderName || (raw.senderRole === 'owner' ? 'Catrin Barbería' : 'Cliente')).slice(0, 60),
      senderPhone: raw.senderPhone ? String(raw.senderPhone).slice(0, 25) : undefined,
      text: text || undefined,
      audioBase64: audioBase64 || undefined,
      mimeType: audioBase64 ? String(raw.mimeType || 'audio/webm') : undefined,
      durationSec: typeof raw.durationSec === 'number' ? Math.max(0, Math.round(raw.durationSec)) : undefined,
      isVoice: Boolean(audioBase64),
      videoBase64: videoBase64 || undefined,
      videoMimeType: videoBase64 ? String(raw.videoMimeType || 'video/webm') : undefined,
      isVideo: Boolean(videoBase64),
      videoDurationSec: typeof raw.videoDurationSec === 'number' ? Math.max(0, Math.round(raw.videoDurationSec)) : undefined,
      gifUrl,
      createdAt: String(raw.createdAt || new Date().toISOString()),
    };

    messengerStore.push(msg);
    if (messengerStore.length > MAX_MESSENGER_HISTORY) {
      messengerStore.splice(0, messengerStore.length - MAX_MESSENGER_HISTORY);
    }
    persistMessengerStore(messengerStore);

    broadcastWs({ type: 'message:created', message: msg });
    return msg;
  };

  // REST Messenger endpoints (sync + reliable large voice upload broadcast)
  app.get('/api/messenger/messages', (_req, res) => {
    res.json({
      messages: messengerStore,
      ...getPresence(),
    });
  });

  app.post('/api/messenger/messages', (req, res) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const saved = acceptMessengerPayload(body);
    if (!saved) {
      res.status(400).json({ error: 'Provide a non-empty text or voice audio payload.' });
      return;
    }
    res.status(201).json({ message: saved });
  });

  app.delete('/api/messenger/messages', (_req, res) => {
    messengerStore.length = 0;
    persistMessengerStore(messengerStore);
    broadcastWs({ type: 'messenger:cleared' });
    res.status(204).end();
  });

  app.delete('/api/messenger/messages/:id', (req, res) => {
    const targetId = String(req.params.id || '').trim();
    if (!targetId) {
      res.status(400).json({ error: 'Message ID is required.' });
      return;
    }
    const idx = messengerStore.findIndex((m) => m.id === targetId);
    if (idx !== -1) {
      messengerStore.splice(idx, 1);
      persistMessengerStore(messengerStore);
    }
    broadcastWs({ type: 'message:deleted', id: targetId });
    res.status(204).end();
  });

  wss.on('connection', (ws) => {
    connectedPeers.set(ws, {
      clientId: `peer-${Date.now().toString(36)}`,
      role: 'client',
      name: 'Cliente',
    });

    ws.send(
      JSON.stringify({
        type: 'init',
        messages: messengerStore,
        ...getPresence(),
      })
    );
    broadcastWs({ type: 'presence', ...getPresence() });

    ws.on('message', (data) => {
      try {
        const parsed = JSON.parse(data.toString()) as {
          type?: string;
          clientId?: string;
          role?: 'client' | 'owner';
          name?: string;
          payload?: Record<string, unknown>;
        };
        if (parsed.type === 'hello') {
          connectedPeers.set(ws, {
            clientId: String(parsed.clientId || 'peer'),
            role: parsed.role === 'owner' ? 'owner' : 'client',
            name: String(parsed.name || 'Usuario').slice(0, 60),
          });
          broadcastWs({ type: 'presence', ...getPresence() });
        } else if (parsed.type === 'message:send' && parsed.payload) {
          acceptMessengerPayload(parsed.payload);
        } else if (parsed.type === 'ping') {
          ws.send(JSON.stringify({ type: 'pong' }));
        }
      } catch {
        // Ignore malformed frames
      }
    });

    ws.on('close', () => {
      connectedPeers.delete(ws);
      broadcastWs({ type: 'presence', ...getPresence() });
    });
  });

  // Vite dev middleware or production static build
  if (process.env.NODE_ENV !== 'production') {
    const { createServer } = await import('vite');
    const vite = await createServer({
      server: { middlewareMode: true, hmr: false },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.join(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Catrin Men's Barbershop running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
