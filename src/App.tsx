import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CalendarCheck2,
  CalendarPlus,
  Home,
  LogOut,
  MapPin,
  Mic,
  Scissors,
  Volume2,
} from 'lucide-react';
import { BookingConfirmationModal } from './components/BookingConfirmationModal';
import { LiveMessengerSheet } from './components/LiveMessengerSheet';
import { useAuth } from './contexts/AuthContext';
import { useVoiceMessenger } from './hooks/useVoiceMessenger';
import { BarbershopCatalog, DateUtils } from './data/catalog';
import { t } from './data/localization';
import {
  ClientProfileStore,
  LocalAiHistoryStore,
  LocalBookingsStore,
  LocalReferralStore,
} from './data/storage';
import { AppointmentsScreen } from './screens/AppointmentsScreen';
import { AuthScreen } from './screens/AuthScreen';
import { BookingScreen } from './screens/BookingScreen';
import { ContactScreen } from './screens/ContactScreen';
import { HomeScreen } from './screens/HomeScreen';
import { StudioScreen } from './screens/StudioScreen';
import type {
  AiHistoryRecord,
  AppLanguage,
  AppRoute,
  BookedSlot,
  Booking,
  BookingFormState,
  ReferralEvent,
  ReferralProfile,
} from './types';

function initialBookableDate(): string {
  const upcoming = DateUtils.upcomingOpenDates(1, 'ES');
  return upcoming[0]?.iso ?? DateUtils.todayIso();
}

export function App() {
  const { user: authUser, idToken, signInWithGoogle, signOut: firebaseSignOut } = useAuth();
  const [language, setLanguage] = useState<AppLanguage>('ES');
  const [route, setRoute] = useState<AppRoute>('home');
  const [profile, setProfile] = useState(() => ClientProfileStore.load());
  const [isSignedIn, setIsSignedIn] = useState(() => ClientProfileStore.isPhoneSessionActive());

  const userId = useMemo(() => {
    if (authUser) return authUser.uid;
    return ClientProfileStore.getUserId(profile);
  }, [authUser, profile]);

  const [bookings, setBookings] = useState<Booking[]>(() =>
    LocalBookingsStore.getForUser(ClientProfileStore.getUserId(ClientProfileStore.load()))
  );
  const [serverSlots, setServerSlots] = useState<BookedSlot[]>([]);
  const [isLoadingSlots, setIsLoadingSlots] = useState(false);

  const [referralProfile, setReferralProfile] = useState<ReferralProfile>(() =>
    LocalReferralStore.ensureProfile(userId, profile.phone)
  );
  const [referralEvents, setReferralEvents] = useState<ReferralEvent[]>(() =>
    LocalReferralStore.getEvents(userId)
  );
  const [aiHistory, setAiHistory] = useState<AiHistoryRecord[]>(() =>
    LocalAiHistoryStore.getAll(userId)
  );

  const [userCoords, setUserCoords] = useState<[number, number] | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [mapsQuotaExceeded, setMapsQuotaExceeded] = useState(false);

  useEffect(() => {
    const onQuotaExceeded = () => setMapsQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', onQuotaExceeded);
    return () => window.removeEventListener('gmp-quota-exceeded', onQuotaExceeded);
  }, []);

  // Live Voice Messenger state
  const [messengerOpen, setMessengerOpen] = useState(false);
  const [studioTab, setStudioTab] = useState<'barbers' | 'gallery' | 'video'>('barbers');

  // Booking form state
  const [form, setForm] = useState<BookingFormState>(() => ({
    clientName: ClientProfileStore.load().name,
    clientPhone: ClientProfileStore.load().phone,
    selectedService: BarbershopCatalog.services[0].name,
    selectedBarber: BarbershopCatalog.BARBER_ANY,
    selectedDate: initialBookableDate(),
    selectedTime: '',
    notes: '',
    referralCodeInput: '',
    appliedReferralCode: null,
    redeemPointsSelected: false,
    discountUsd: 0,
    referralFeedback: null,
    referralError: null,
    isSubmitting: false,
    errorMessage: null,
    confirmedBooking: null,
  }));

  const showToast = useCallback((message: string) => {
    setToast(message);
  }, []);

  const messenger = useVoiceMessenger({
    enabled: isSignedIn,
    userId,
    senderName: profile.name || profile.phone || 'Cliente',
    senderPhone: profile.phone,
    isSheetVisible: messengerOpen,
    onLocalHistoryChanged: setAiHistory,
    onIncomingVoiceNotification: (msg) => {
      if (!messengerOpen) {
        showToast(
          msg.isVoice
            ? t(
                language,
                `Nuevo mensaje de voz de ${msg.senderName}`,
                `New voice message from ${msg.senderName}`
              )
            : t(
                language,
                `Mensaje de ${msg.senderName}: ${(msg.text || '').slice(0, 40)}`,
                `Message from ${msg.senderName}: ${(msg.text || '').slice(0, 40)}`
              )
        );
      }
    },
  });

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 3200);
    return () => clearTimeout(timer);
  }, [toast]);

  const copyText = useCallback(
    (text: string, label?: string) => {
      if (navigator.clipboard?.writeText) {
        navigator.clipboard
          .writeText(text)
          .then(() =>
            showToast(label || t(language, 'Copiado al portapapeles', 'Copied to clipboard'))
          )
          .catch(() =>
            showToast(t(language, 'No se pudo copiar automáticamente', 'Could not copy'))
          );
      } else {
        showToast(t(language, 'Portapapeles no disponible', 'Clipboard unavailable'));
      }
    },
    [language, showToast]
  );

  // Refresh user-scoped local state when userId changes
  useEffect(() => {
    setBookings(LocalBookingsStore.getForUser(userId));
    setReferralProfile(LocalReferralStore.ensureProfile(userId, profile.phone));
    setReferralEvents(LocalReferralStore.getEvents(userId));
    setAiHistory(LocalAiHistoryStore.getAll(userId));
  }, [userId, profile.phone]);

  // Fetch booked slots from Express server for selectedDate
  const refreshSlotsForDate = useCallback(async (dateIso: string) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dateIso)) {
      setServerSlots([]);
      return;
    }
    setIsLoadingSlots(true);
    try {
      const res = await fetch(`/api/slots?date=${encodeURIComponent(dateIso)}`);
      if (res.ok) {
        const data = (await res.json()) as { bookedSlots?: BookedSlot[] };
        setServerSlots(Array.isArray(data.bookedSlots) ? data.bookedSlots : []);
      }
    } catch {
      // Offline / local fallback still works via LocalBookingsStore
    } finally {
      setIsLoadingSlots(false);
    }
  }, []);

  useEffect(() => {
    if (isSignedIn) {
      void refreshSlotsForDate(form.selectedDate);
    }
  }, [isSignedIn, form.selectedDate, refreshSlotsForDate]);

  // Merge server slots + local pending slots (deduped by slotId)
  const mergedSlotsForDate = useMemo(() => {
    const localSlots = LocalBookingsStore.getPendingSlotsForDate(form.selectedDate);
    const byId = new Map<string, BookedSlot>();
    for (const s of serverSlots) byId.set(s.id, s);
    for (const s of localSlots) byId.set(s.id, s);
    for (const b of bookings) {
      if (b.date === form.selectedDate && b.status === 'pending') {
        byId.set(b.slotId, {
          id: b.slotId,
          userId: b.userId,
          bookingId: b.id,
          date: b.date,
          time: b.time,
          barber: b.barber,
        });
      }
    }
    return Array.from(byId.values());
  }, [serverSlots, form.selectedDate, bookings]);

  const handleSignIn = (phone: string, name: string) => {
    const saved = ClientProfileStore.save(name, phone, true);
    setProfile(saved);
    setIsSignedIn(true);
    setForm((prev) => ({
      ...prev,
      clientPhone: saved.phone,
      clientName: saved.name || prev.clientName,
    }));
    showToast(t(language, 'Sesión iniciada', 'Signed in'));
  };

  const handleSignOut = async () => {
    if (authUser) {
      await firebaseSignOut();
    }
    ClientProfileStore.setPhoneSessionActive(false);
    setIsSignedIn(false);
    setRoute('home');
  };

  const updateForm = (patch: Partial<BookingFormState>) => {
    setForm((prev) => ({ ...prev, ...patch, errorMessage: null }));
  };

  const handleApplyReferralCode = () => {
    const check = LocalReferralStore.validateFriendCode(userId, form.referralCodeInput);
    if (!check.valid) {
      setForm((prev) => ({
        ...prev,
        referralError: t(language, check.reasonEs, check.reasonEn),
        referralFeedback: null,
      }));
      return;
    }
    setForm((prev) => ({
      ...prev,
      appliedReferralCode: check.normalizedCode,
      referralCodeInput: check.normalizedCode,
      redeemPointsSelected: false,
      discountUsd: check.discountUsd,
      referralError: null,
      referralFeedback: t(
        language,
        `Código ${check.normalizedCode} aplicado (-$${check.discountUsd} MXN).`,
        `Code ${check.normalizedCode} applied (-$${check.discountUsd} MXN).`
      ),
    }));
  };

  const handleClearReferralCode = () => {
    setForm((prev) => ({
      ...prev,
      appliedReferralCode: null,
      referralCodeInput: '',
      discountUsd: prev.redeemPointsSelected ? BarbershopCatalog.REFERRAL_DISCOUNT_MXN : 0,
      referralFeedback: null,
      referralError: null,
    }));
  };

  const handleToggleRedeemPoints = () => {
    setForm((prev) => {
      const nextRedeem = !prev.redeemPointsSelected;
      return {
        ...prev,
        redeemPointsSelected: nextRedeem,
        appliedReferralCode: nextRedeem ? null : prev.appliedReferralCode,
        discountUsd: nextRedeem ? BarbershopCatalog.REFERRAL_DISCOUNT_MXN : 0,
        referralError: null,
        referralFeedback: nextRedeem
          ? t(
              language,
              `Canje activo: -${BarbershopCatalog.POINTS_REDEMPTION_COST} pts (-$${BarbershopCatalog.REFERRAL_DISCOUNT_MXN} MXN).`,
              `Points redemption active: -${BarbershopCatalog.POINTS_REDEMPTION_COST} pts (-$${BarbershopCatalog.REFERRAL_DISCOUNT_MXN} MXN).`
            )
          : null,
      };
    });
  };

  const handleSubmitBooking = async () => {
    const svc = BarbershopCatalog.serviceByName(form.selectedService);
    if (!svc) {
      updateForm({ errorMessage: t(language, 'Elige un servicio válido.', 'Choose a valid service.') });
      return;
    }
    if (!DateUtils.isValidBookableDate(form.selectedDate)) {
      updateForm({
        errorMessage: t(
          language,
          'Elige una fecha válida de lunes a sábado.',
          'Choose a valid date (Monday through Saturday).'
        ),
      });
      return;
    }
    if (!form.selectedTime) {
      updateForm({
        errorMessage: t(language, 'Selecciona un horario disponible.', 'Select an available time slot.'),
      });
      return;
    }

    const cleanPhone = form.clientPhone.trim();
    const digits = cleanPhone.replace(/\D/g, '');
    const cleanName = form.clientName.trim() || (digits.length >= 4 ? `Cliente ${digits.slice(-4)}` : '');

    if (!cleanName && digits.length < 7) {
      updateForm({
        errorMessage: t(
          language,
          'Ingresa tu nombre o teléfono (mínimo 7 dígitos).',
          'Enter your name or a valid phone number (7+ digits).'
        ),
      });
      return;
    }

    setForm((prev) => ({ ...prev, isSubmitting: true, errorMessage: null }));

    try {
      const authHeaders: Record<string, string> = {
        'Content-Type': 'application/json',
      };
      if (idToken) {
        authHeaders.Authorization = `Bearer ${idToken}`;
      }
      const res = await fetch('/api/bookings', {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({
          userId,
          name: cleanName,
          phone: cleanPhone,
          service: svc.name,
          barber: form.selectedBarber,
          date: form.selectedDate,
          time: form.selectedTime,
          notes: form.notes.trim(),
          promoCode: form.redeemPointsSelected
            ? `PTS-${BarbershopCatalog.POINTS_REDEMPTION_COST}`
            : form.appliedReferralCode || undefined,
          discountUsd: form.discountUsd,
        }),
      });

      const payload = (await res.json().catch(() => ({}))) as {
        booking?: {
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
        };
        error?: string;
      };

      if (!res.ok || !payload.booking) {
        throw new Error(payload.error || `HTTP ${res.status}`);
      }

      const sb = payload.booking;
      const savedBooking: Booking = {
        id: sb.id,
        userId,
        clientName: sb.name,
        clientPhone: sb.phone,
        serviceName: sb.service,
        barber: sb.barber,
        anyBarber: Boolean(sb.anyBarber),
        date: sb.date,
        time: sb.time,
        price: sb.price,
        duration: sb.duration,
        status: sb.status,
        slotId: sb.slotId,
        notes: sb.notes,
        promoCodeUsed: sb.promoCode,
        discountUsd: sb.discountUsd ?? 0,
        createdAt: sb.createdAt,
      };

      LocalBookingsStore.saveBooking(savedBooking);
      ClientProfileStore.save(cleanName, cleanPhone, true);

      const rewards = LocalReferralStore.recordBookingRewards({
        currentUserId: userId,
        phone: cleanPhone,
        bookingId: savedBooking.id,
        friendCodeUsed: form.appliedReferralCode,
        redeemPoints: form.redeemPointsSelected,
        discountUsd: savedBooking.discountUsd,
      });

      setReferralProfile(rewards.profile);
      setReferralEvents(rewards.events);
      setBookings(LocalBookingsStore.getForUser(userId));
      void refreshSlotsForDate(form.selectedDate);

      setForm((prev) => ({
        ...prev,
        isSubmitting: false,
        selectedTime: '',
        notes: '',
        referralCodeInput: '',
        appliedReferralCode: null,
        redeemPointsSelected: false,
        discountUsd: 0,
        referralFeedback: null,
        referralError: null,
        confirmedBooking: savedBooking,
      }));
    } catch (err) {
      setForm((prev) => ({
        ...prev,
        isSubmitting: false,
        errorMessage:
          err instanceof Error
            ? err.message
            : t(language, 'No se pudo completar la reserva.', 'Could not complete booking.'),
      }));
    }
  };

  const handleCancelBooking = async (booking: Booking) => {
    try {
      await fetch(`/api/bookings/${encodeURIComponent(booking.id)}/cancel`, {
        method: 'PATCH',
      });
    } catch {
      // Local store remains authoritative if server restarted
    }
    LocalBookingsStore.markCancelled(booking.id);
    setBookings(LocalBookingsStore.getForUser(userId));
    void refreshSlotsForDate(booking.date);
    showToast(t(language, 'Cita cancelada y horario liberado', 'Booking cancelled & slot released'));
  };

  const handleSyncPendingToServer = async (booking: Booking): Promise<boolean> => {
    try {
      const res = await fetch('/api/bookings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: booking.userId,
          name: booking.clientName,
          phone: booking.clientPhone,
          service: booking.serviceName,
          barber: booking.barber,
          date: booking.date,
          time: booking.time,
          notes: booking.notes,
          promoCode: booking.promoCodeUsed,
          discountUsd: booking.discountUsd,
        }),
      });
      return res.ok || res.status === 409;
    } catch {
      return false;
    }
  };



  const nextPendingBooking = useMemo(
    () => bookings.find((b) => b.status === 'pending') ?? null,
    [bookings]
  );

  const quotaBanner = mapsQuotaExceeded ? (
    <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm">
      <span>
        Google Maps Platform quota reached. If you are the app owner, visit{' '}
        <a
          href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
          target="_blank"
          rel="noopener noreferrer"
          className="underline font-semibold text-amber-950 hover:text-amber-800"
        >
          maps developer site
        </a>{' '}
        for instructions to update your account.
      </span>
    </div>
  ) : null;

  const handleQuickVoiceEnter = (asOwner: boolean) => {
    const guestPhone = asOwner ? '6380009999' : '6380000001';
    const guestName = asOwner
      ? t(language, 'Control Barbería', 'Shop Control')
      : t(language, 'Cliente Invitado', 'Guest Client');
    const saved = ClientProfileStore.save(guestName, guestPhone, true);
    setProfile(saved);
    setIsSignedIn(true);
    setForm((prev) => ({
      ...prev,
      clientPhone: saved.phone,
      clientName: saved.name || prev.clientName,
    }));
    messenger.setRole(asOwner ? 'owner' : 'client');
    setMessengerOpen(true);
  };

  if (!isSignedIn) {
    return (
      <>
        {quotaBanner}
        <AuthScreen
          language={language}
          onToggleLanguage={setLanguage}
          initialPhone={profile.phone}
          initialName={profile.name}
          onSignIn={handleSignIn}
          onQuickVoiceEnter={handleQuickVoiceEnter}
        />
      </>
    );
  }

  const navItems: Array<{ id: AppRoute; label: string; icon: typeof Home }> = [
    { id: 'home', label: t(language, 'Inicio', 'Home'), icon: Home },
    { id: 'booking', label: t(language, 'Reservar', 'Book'), icon: CalendarPlus },
    { id: 'appointments', label: t(language, 'Citas', 'Passes'), icon: CalendarCheck2 },
    { id: 'studio', label: t(language, 'Estudio', 'Studio'), icon: Scissors },
    { id: 'contact', label: t(language, 'Contacto', 'Contact'), icon: MapPin },
  ];

  const openMessenger = () => {
    setMessengerOpen(true);
  };

  const openAssistant = (_prompt?: string) => {
    setMessengerOpen(true);
  };

  return (
    <div className="min-h-screen bg-catrin-ink pb-20 text-catrin-cream md:pb-10">
      {quotaBanner}
      {/* Top 3-Zone Header Bar */}
      <header className="sticky top-0 z-40 border-b border-white/10 bg-catrin-ink/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
          {/* Left: Logo / Wordmark */}
          <button
            type="button"
            onClick={() => setRoute('home')}
            className="flex items-center gap-2.5 text-left"
          >
            <img
              src="/images/img_catrin_logo.png"
              alt="Catrin Barber"
              className="h-9 w-9 rounded-xl border border-catrin-gold/40 bg-catrin-panel object-cover"
            />
            <div>
              <div className="font-display text-base leading-tight text-catrin-cream">
                Catrin Barber
              </div>
              <div className="text-[10px] uppercase tracking-[0.16em] text-catrin-gold-bright">
                Puerto Peñasco
              </div>
            </div>
          </button>

          {/* Center: Desktop Nav Links */}
          <nav className="hidden items-center gap-1 md:flex" aria-label="Main navigation">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = route === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    if (item.id === 'studio') setStudioTab('barbers');
                    setRoute(item.id);
                  }}
                  className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
                    active
                      ? 'border border-catrin-gold/40 bg-catrin-gold/15 text-catrin-gold-light'
                      : 'text-catrin-warm hover:bg-catrin-panel hover:text-catrin-cream'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Right: Language + User + Sign Out */}
          <div className="flex items-center gap-2">
            <div className="inline-flex rounded-xl border border-white/10 bg-catrin-panel p-0.5 text-[11px]">
              {(['ES', 'EN'] as const).map((code) => (
                <button
                  key={code}
                  type="button"
                  onClick={() => setLanguage(code)}
                  className={`rounded-lg px-2 py-1 font-semibold transition ${
                    language === code
                      ? 'bg-catrin-gold/25 text-catrin-gold-light'
                      : 'text-catrin-muted hover:text-catrin-cream'
                  }`}
                >
                  {code}
                </button>
              ))}
            </div>

            {authUser ? (
              <div className="flex items-center gap-2">
                {authUser.photoURL ? (
                  <img
                    src={authUser.photoURL}
                    alt={authUser.displayName || 'Usuario'}
                    className="h-6 w-6 rounded-full border border-catrin-gold/50 object-cover"
                  />
                ) : null}
                <span className="hidden text-xs text-catrin-cream lg:inline font-medium">
                  {authUser.displayName || authUser.email || profile.name}
                </span>
                <button
                  type="button"
                  onClick={handleSignOut}
                  title={t(language, 'Cerrar sesión', 'Sign out')}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-catrin-panel px-2.5 py-1.5 text-xs text-catrin-warm transition hover:border-catrin-gold/40 hover:text-catrin-cream"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">{t(language, 'Salir', 'Sign out')}</span>
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={async () => {
                    const signedUser = await signInWithGoogle();
                    if (signedUser) {
                      if (signedUser.displayName && !profile.name) {
                        const updated = ClientProfileStore.save(signedUser.displayName, profile.phone, true);
                        setProfile(updated);
                      }
                      setIsSignedIn(true);
                      showToast(t(language, '¡Bienvenido con Google!', 'Welcome via Google!'));
                    }
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-catrin-gold/40 bg-catrin-gold/15 px-2.5 py-1.5 text-xs font-semibold text-catrin-gold-light transition hover:bg-catrin-gold/25"
                >
                  <svg className="h-3.5 w-3.5" viewBox="0 0 24 24">
                    <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                    <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                    <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z" />
                    <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z" />
                  </svg>
                  <span>{t(language, 'Entrar con Google', 'Sign in with Google')}</span>
                </button>
                {isSignedIn && (
                  <button
                    type="button"
                    onClick={handleSignOut}
                    title={t(language, 'Cerrar sesión', 'Sign out')}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-catrin-panel px-2.5 py-1.5 text-xs text-catrin-warm transition hover:border-catrin-gold/40 hover:text-catrin-cream"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto max-w-6xl px-4 pt-6 sm:px-6 sm:pt-8">
        {route === 'home' && (
          <HomeScreen
            language={language}
            onToggleLanguage={setLanguage}
            onNavigate={setRoute}
            onSelectService={(serviceName) => {
              updateForm({ selectedService: serviceName });
              setRoute('booking');
            }}
            onOpenLiveVoice={openMessenger}
            onOpenAssistant={openAssistant}
            onOpenVideoPlayer={() => {
              setStudioTab('video');
              setRoute('studio');
            }}
            liveOnlineCount={messenger.onlineCount}
            liveUnreadCount={messenger.unreadCount}
            referralProfile={referralProfile}
            nextPendingBooking={nextPendingBooking}
            bookings={bookings}
            onCopyText={copyText}
          />
        )}

        {route === 'booking' && (
          <BookingScreen
            language={language}
            form={form}
            onUpdateForm={updateForm}
            slotsForDate={mergedSlotsForDate}
            isLoadingSlots={isLoadingSlots}
            referralProfile={referralProfile}
            bookings={bookings}
            onApplyReferralCode={handleApplyReferralCode}
            onClearReferralCode={handleClearReferralCode}
            onToggleRedeemPoints={handleToggleRedeemPoints}
            onSubmitBooking={() => void handleSubmitBooking()}
          />
        )}

        {route === 'appointments' && (
          <AppointmentsScreen
            language={language}
            bookings={bookings}
            aiHistory={aiHistory}
            onCancelBooking={handleCancelBooking}
            onSyncPendingToServer={handleSyncPendingToServer}
            onClearAiHistory={() => {
              LocalAiHistoryStore.clearForUser(userId);
              setAiHistory([]);
              showToast(t(language, 'Historial local limpiado', 'Local history cleared'));
            }}
            onGoToBooking={() => setRoute('booking')}
            onCopyText={copyText}
          />
        )}

        {route === 'studio' && (
          <StudioScreen
            language={language}
            initialTab={studioTab}
            savedVideos={aiHistory.filter((r) => Boolean(r.videoBase64) || Boolean(r.isVideo))}
            onOpenVideoChat={openMessenger}
            onSelectBarberAndBook={(barberName) => {
              updateForm({ selectedBarber: barberName, selectedTime: '' });
              setRoute('booking');
            }}
            onSelectServiceAndBook={(serviceName, barberName) => {
              updateForm({
                selectedService: serviceName,
                ...(barberName ? { selectedBarber: barberName } : {}),
                selectedTime: '',
              });
              setRoute('booking');
            }}
            onGoToBooking={() => setRoute('booking')}
          />
        )}

        {route === 'contact' && (
          <ContactScreen
            language={language}
            userCoords={userCoords}
            onUpdateUserCoords={setUserCoords}
            onGoToBooking={() => setRoute('booking')}
            referralProfile={referralProfile}
            referralEvents={referralEvents}
            onCopyText={copyText}
          />
        )}
      </main>

      {/* Mobile Bottom Navigation */}
      <nav
        className="fixed bottom-0 left-0 right-0 z-40 grid grid-cols-5 border-t border-white/10 bg-catrin-ink/95 backdrop-blur-md md:hidden"
        aria-label="Mobile navigation"
      >
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = route === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                if (item.id === 'studio') setStudioTab('barbers');
                setRoute(item.id);
              }}
              className={`flex flex-col items-center justify-center gap-0.5 py-2.5 text-[10px] font-semibold ${
                active ? 'text-catrin-gold-light' : 'text-catrin-muted'
              }`}
            >
              <Icon className="h-4 w-4" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Floating Blocked Autoplay Alert Banner when Drawer is Closed */}
      {!messengerOpen && messenger.blockedAutoPlayMsg && (
        <button
          type="button"
          onClick={() => {
            void messenger.unlockAudioAndPlayPending();
            openMessenger();
          }}
          className="fixed bottom-36 right-4 z-40 inline-flex items-center gap-2 rounded-2xl border border-emerald-400/60 bg-emerald-950/95 px-3.5 py-2.5 text-xs font-semibold text-emerald-200 shadow-2xl backdrop-blur md:bottom-20 md:right-6"
        >
          <Volume2 className="h-4 w-4 animate-bounce text-emerald-400" />
          <span>
            {t(
              language,
              `Escuchar nota de voz de ${messenger.blockedAutoPlayMsg.senderName}`,
              `Listen to ${messenger.blockedAutoPlayMsg.senderName}'s voice note`
            )}
          </span>
        </button>
      )}

      {/* Floating Voice Messenger & Booking Trigger */}
      <button
        type="button"
        onClick={openMessenger}
        className="catrin-gold-btn fixed bottom-20 right-4 z-40 inline-flex items-center gap-2 rounded-2xl px-4 py-3 text-xs font-bold shadow-2xl transition md:bottom-6 md:right-6"
      >
        <span
          className={`h-2 w-2 rounded-full ${
            messenger.connectionState === 'connected' ? 'bg-emerald-500' : 'bg-amber-300'
          }`}
        />
        <Mic className="h-4 w-4" />
        <span>{t(language, 'Voz & Citas', 'Voice & Book')}</span>
        {messenger.unreadCount > 0 && (
          <span className="ml-0.5 inline-flex min-w-5 items-center justify-center rounded-full bg-red-600 px-1.5 py-0.5 text-[10px] font-extrabold text-white">
            {messenger.unreadCount}
          </span>
        )}
      </button>

      {/* Voice Messenger & Chat Drawer */}
      <LiveMessengerSheet
        isOpen={messengerOpen}
        onClose={() => setMessengerOpen(false)}
        language={language}
        clientName={profile.name || ''}
        referralProfile={referralProfile}
        nextPendingBooking={nextPendingBooking}
        onSelectService={(serviceName, barberName) => {
          updateForm({
            selectedService: serviceName,
            ...(barberName ? { selectedBarber: barberName, selectedTime: '' } : {}),
          });
          setRoute('booking');
        }}
        onNavigate={setRoute}
        messenger={messenger}
      />

      {/* Booking Confirmation QR Modal */}
      {form.confirmedBooking && (
        <BookingConfirmationModal
          booking={form.confirmedBooking}
          language={language}
          onCopySummary={(summaryText) =>
            copyText(
              summaryText,
              t(language, 'Resumen de cita copiado', 'Booking summary copied')
            )
          }
          onViewAppointments={() => {
            updateForm({ confirmedBooking: null });
            setRoute('appointments');
          }}
          onClose={() => updateForm({ confirmedBooking: null })}
        />
      )}

      {/* Non-blocking Toast */}
      {toast && (
        <div
          role="status"
          className="fixed bottom-20 left-4 z-50 rounded-xl border border-catrin-gold/45 bg-catrin-elevated px-4 py-2.5 text-xs font-semibold text-catrin-gold-light shadow-xl md:bottom-6 md:left-6"
        >
          {toast}
        </div>
      )}
    </div>
  );
}

export default App;
