import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI } from '@google/genai';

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

function todayLocalISO(): string {
  const now = new Date();
  const local = new Date(now.getTime() - now.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 10);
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
    const body = req.body || {};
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
    const promoCode = body.promoCode || body.promoCodeUsed ? String(body.promoCode || body.promoCodeUsed).trim().toUpperCase() : undefined;
    const discountRaw = Number(body.discountUsd || 0);

    if (!name || name.length > 70) {
      res.status(400).json({ error: 'Escribe tu teléfono (al menos 7 dígitos) o tu nombre.' });
      return;
    }
    if (phone && (digits.length < 7 || phone.length > 25)) {
      res.status(400).json({ error: 'Teléfono inválido (mínimo 7 dígitos).' });
      return;
    }
    const svc = SERVICES[service];
    if (!svc) {
      res.status(400).json({ error: 'Elige un servicio válido.' });
      return;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      res.status(400).json({ error: 'Fecha inválida (YYYY-MM-DD).' });
      return;
    }
    if (date < todayLocalISO()) {
      res.status(400).json({ error: 'La fecha no puede ser pasada.' });
      return;
    }
    const weekday = new Date(`${date}T12:00:00`).getDay();
    if (weekday === 0) {
      res.status(400).json({ error: 'Los domingos la barbería permanece cerrada.' });
      return;
    }
    if (!TIMES.includes(time)) {
      res.status(400).json({ error: 'Selecciona un horario válido.' });
      return;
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
        res.status(409).json({
          error: 'Todos los barberos están ocupados en ese horario. Elige otro.',
        });
        return;
      }
      assignedBarber = open;
    } else {
      if (!BARBER_NAMES.includes(requestedBarber)) {
        res.status(400).json({ error: 'Barbero inválido.' });
        return;
      }
      if (takenBarbers.has(requestedBarber)) {
        res.status(409).json({
          error: `${requestedBarber} ya tiene ocupado ese horario. Elige otro.`,
        });
        return;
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
    res.status(201).json({ booking: saved });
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
      const config: Record<string, unknown> = {
        systemInstruction: buildDanielSystemInstruction(language),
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
    const mimeType = String(body.mimeType || 'audio/webm');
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

  // Vite dev middleware or production static build
  if (process.env.NODE_ENV !== 'production') {
    const { createServer } = await import('vite');
    const vite = await createServer({
      server: { middlewareMode: true },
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

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Catrin Men's Barbershop running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
