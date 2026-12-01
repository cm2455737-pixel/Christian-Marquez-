import express from 'express';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { WebSocketServer, WebSocket } from 'ws';
import {
  cancelDbBooking,
  deleteDbBooking,
  getActiveDbBookingsForDate,
  getDbBookings,
  insertDbBooking,
  type DbBooking,
} from './src/db/bookings.ts';
import { getOrCreateUser } from './src/db/users.ts';
import { optionalAuth, requireAuth, type AuthRequest } from './src/middleware/auth.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;

interface ServiceInfo {
  price: number;
  duration: string;
}

const SERVICES: Record<string, ServiceInfo> = {
  'Corte clásico': { price: 500, duration: '45 min' },
  'Corte + barba': { price: 800, duration: '60 min' },
  'Arreglo de barba': { price: 400, duration: '30 min' },
  'Corte infantil': { price: 400, duration: '45 min' },
};

const BARBER_NAMES = ['Catrin', 'Jose', 'Eley', 'Gema', 'Rafa'];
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

async function seedInitialBookingsIfEmpty(): Promise<void> {
  try {
    const current = await getDbBookings();
    if (current.length === 0) {
      const companionFile = path.join(__dirname, 'data', 'bookings.json');
      if (fs.existsSync(companionFile)) {
        const parsed = JSON.parse(fs.readFileSync(companionFile, 'utf8'));
        if (Array.isArray(parsed)) {
          for (const item of parsed) {
            const service = String(item.service || 'Corte clásico');
            const svc = SERVICES[service] || SERVICES['Corte clásico'];
            const barber = BARBER_NAMES.includes(item.barber) ? String(item.barber) : 'Catrin';
            const date = String(item.date || '2027-10-11');
            const time = String(item.time || '15:00');
            await insertDbBooking({
              id: String(item.id || `cb-${Date.now().toString(36)}`),
              userId: item.userId ? String(item.userId) : undefined,
              name: String(item.name || 'Cliente'),
              phone: item.phone ? String(item.phone) : undefined,
              service,
              barber,
              anyBarber: false,
              date,
              time,
              price: Number(item.price || svc.price),
              duration: String(item.duration || svc.duration),
              status: 'pending',
              slotId: `${date}_${time.replace(':', '')}_${barber}`,
              notes: item.notes ? String(item.notes) : undefined,
              promoCode: item.promoCode ? String(item.promoCode) : undefined,
              discountUsd: Number(item.discountUsd || 0),
              createdAt: new Date(),
            });
          }
        }
      }
    }
  } catch (err) {
    console.warn('Initial bookings seed notice:', err);
  }
}

interface MessengerBotAction {
  label: string;
  type: 'book' | 'service' | 'appointments' | 'contact' | 'map';
  serviceName?: string;
  barberName?: string;
  href?: string;
}

interface MessengerMessage {
  id: string;
  senderId: string;
  senderRole: 'client' | 'owner' | 'bot';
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
  botActions?: MessengerBotAction[];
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

async function createBookingInDatabase(
  body: CreateBookingInput,
  authUserId?: string
): Promise<
  | { ok: true; status: 201; booking: DbBooking }
  | { ok: false; status: 400 | 409 | 500; error: string }
> {
  const rawName = String(body.name || body.clientName || '').trim();
  const phone = String(body.phone || body.clientPhone || '').trim();
  const digits = phone.replace(/\D/g, '');
  const name = rawName || (digits.length >= 7 ? `Cliente ${digits.slice(-4)}` : '');
  const service = String(body.service || body.serviceName || '');
  const requestedBarber = String(body.barber || 'Sin preferencia');
  const date = String(body.date || '');
  const time = String(body.time || '');
  const notes = String(body.notes || '').trim().slice(0, 200);
  const userId = authUserId || (body.userId ? String(body.userId) : undefined);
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

  try {
    const activeForDate = await getActiveDbBookingsForDate(date);
    const takenBarbers = new Set(
      activeForDate
        .filter((b) => b.time === time)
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

    const saved = await insertDbBooking({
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
      createdAt: new Date(),
    });

    return { ok: true, status: 201, booking: saved };
  } catch (err) {
    console.error('Failed to create booking in database:', err);
    return { ok: false, status: 500, error: 'No se pudo guardar la reserva en el servidor.' };
  }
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

  // User sync endpoint (Firebase Auth -> Cloud SQL)
  app.post('/api/users/sync', requireAuth, async (req: AuthRequest, res) => {
    try {
      if (!req.user) {
        res.status(401).json({ error: 'Unauthorized' });
        return;
      }
      const user = await getOrCreateUser(
        req.user.uid,
        req.user.email || `${req.user.uid}@auth.local`,
        req.body?.name || req.user.name
      );
      res.json({ ok: true, user });
    } catch (err) {
      console.error('Error syncing user in database:', err);
      res.status(500).json({ error: 'Failed to sync user' });
    }
  });

  // Booked slots for a date
  app.get('/api/slots', async (req, res) => {
    const date = String(req.query.date || '');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      res.status(400).json({ error: 'Provide ?date=YYYY-MM-DD' });
      return;
    }

    try {
      const activeForDate = await getActiveDbBookingsForDate(date);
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
    } catch (err) {
      console.error('Failed to get slots from database:', err);
      res.status(500).json({ error: 'Failed to retrieve available slots' });
    }
  });

  // List bookings
  app.get('/api/bookings', optionalAuth, async (req: AuthRequest, res) => {
    try {
      const queryUserId = req.query.userId ? String(req.query.userId) : '';
      const authUserId = req.user?.uid;
      const effectiveUserId = queryUserId || authUserId || undefined;
      const date = req.query.date ? String(req.query.date) : undefined;
      const barber = req.query.barber ? String(req.query.barber) : undefined;

      const list = await getDbBookings({
        userId: effectiveUserId,
        date,
        barber,
      });

      res.json({ bookings: list, total: list.length });
    } catch (err) {
      console.error('Failed to fetch bookings from database:', err);
      res.status(500).json({ error: 'Failed to fetch bookings' });
    }
  });

  // Create booking
  app.post('/api/bookings', optionalAuth, async (req: AuthRequest, res) => {
    const result = await createBookingInDatabase(
      (req.body || {}) as CreateBookingInput,
      req.user?.uid
    );
    if (!result.ok) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    res.status(201).json({ booking: result.booking });
  });

  // Cancel booking
  app.patch('/api/bookings/:id/cancel', async (req, res) => {
    const { id } = req.params;
    try {
      const updated = await cancelDbBooking(id);
      if (!updated) {
        res.status(404).json({ error: 'Booking not found' });
        return;
      }
      res.json({ booking: updated });
    } catch (err) {
      console.error('Failed to cancel booking in database:', err);
      res.status(500).json({ error: 'Failed to cancel booking' });
    }
  });

  // Delete booking
  app.delete('/api/bookings/:id', async (req, res) => {
    const { id } = req.params;
    try {
      const ok = await deleteDbBooking(id);
      if (!ok) {
        res.status(404).json({ error: 'Booking not found' });
        return;
      }
      res.status(204).end();
    } catch (err) {
      console.error('Failed to delete booking in database:', err);
      res.status(500).json({ error: 'Failed to delete booking' });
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

    const senderRole: 'client' | 'owner' | 'bot' =
      raw.senderRole === 'owner'
        ? 'owner'
        : raw.senderRole === 'bot'
          ? 'bot'
          : 'client';

    const rawActions = Array.isArray(raw.botActions) ? raw.botActions : [];
    const allowedActionTypes = new Set(['book', 'service', 'appointments', 'contact', 'map']);
    const botActions: MessengerBotAction[] | undefined =
      rawActions.length > 0
        ? rawActions
            .slice(0, 4)
            .filter(
              (a): a is Record<string, unknown> =>
                Boolean(a) &&
                typeof a === 'object' &&
                typeof (a as Record<string, unknown>).label === 'string' &&
                allowedActionTypes.has(String((a as Record<string, unknown>).type))
            )
            .map((a) => ({
              label: String(a.label).slice(0, 60),
              type: String(a.type) as MessengerBotAction['type'],
              serviceName: typeof a.serviceName === 'string' ? a.serviceName.slice(0, 60) : undefined,
              barberName: typeof a.barberName === 'string' ? a.barberName.slice(0, 40) : undefined,
              href: typeof a.href === 'string' ? a.href.slice(0, 300) : undefined,
            }))
        : undefined;

    const defaultSenderName =
      senderRole === 'owner'
        ? 'Catrin Barbería'
        : senderRole === 'bot'
          ? 'Catrin Bot'
          : 'Cliente';

    const msg: MessengerMessage = {
      id,
      senderId: String(raw.senderId || 'anon'),
      senderRole,
      senderName: String(raw.senderName || defaultSenderName).slice(0, 60),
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
      botActions: botActions && botActions.length > 0 ? botActions : undefined,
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
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        const indexPath = path.join(distDir, 'index.html');
        if (fs.existsSync(indexPath)) {
          res.sendFile(indexPath);
        } else {
          res.status(200).send('Catrin Barbershop');
        }
      });
    }
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Catrin Men's Barbershop running on http://0.0.0.0:${PORT}`);
    // Run seed lazily in background so serverless health probes pass immediately
    seedInitialBookingsIfEmpty().catch((err) => {
      console.warn('Initial bookings seed notice:', err);
    });
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});

