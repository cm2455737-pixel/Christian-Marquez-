export type AppLanguage = 'ES' | 'EN';

export type AppRoute = 'home' | 'booking' | 'appointments' | 'studio' | 'contact';

export type BookingStatus = 'pending' | 'cancelled';

export interface BarberService {
  name: string;
  priceUsd: number;
  durationLabel: string;
  tagline: string;
  description: string;
  imageUrl: string;
}

export interface BarberProfile {
  name: string;
  role: string;
  specialty: string;
  experience: string;
  schedule: string;
  bio: string;
  imageUrl?: string;
  initials: string;
}

export interface GalleryWork {
  title: string;
  subtitle: string;
  imageUrl: string;
}

export interface ClientReview {
  author: string;
  dateLabel: string;
  quote: string;
  rating: number;
}

export interface ShopLocation {
  id: string;
  countryEs: string;
  countryEn: string;
  cityLabel: string;
  titleEs: string;
  titleEn: string;
  address: string;
  phone: string;
  hoursEs: string;
  hoursEn: string;
  latitude: number;
  longitude: number;
  searchQuery: string;
  mapsUrl: string;
  ratingLabel: string;
  amenitiesEs: string;
  amenitiesEn: string;
}

export interface Booking {
  id: string;
  userId: string;
  clientName: string;
  clientPhone?: string;
  serviceName: string;
  barber: string;
  anyBarber: boolean;
  date: string;
  time: string;
  price: number;
  duration: string;
  status: BookingStatus;
  slotId: string;
  notes?: string;
  promoCodeUsed?: string;
  discountUsd: number;
  createdAt: string;
}

export interface BookedSlot {
  id: string;
  userId: string;
  bookingId: string;
  date: string;
  time: string;
  barber: string;
}

export interface BookingFormState {
  clientName: string;
  clientPhone: string;
  selectedService: string;
  selectedBarber: string;
  selectedDate: string;
  selectedTime: string;
  notes: string;
  referralCodeInput: string;
  appliedReferralCode: string | null;
  redeemPointsSelected: boolean;
  discountUsd: number;
  referralFeedback: string | null;
  referralError: string | null;
  isSubmitting: boolean;
  errorMessage: string | null;
  confirmedBooking: Booking | null;
}

export interface ReferralProfile {
  userId: string;
  inviteCode: string;
  pointsBalance: number;
  totalInvites: number;
  updatedAt: number;
}

export interface ReferralEvent {
  id: string;
  userId: string;
  bookingId: string;
  codeUsed: string;
  pointsDelta: number;
  discountUsd: number;
  summary: string;
  createdAt: number;
}

export interface AiHistoryRecord {
  id: string;
  userId: string;
  kind: 'CHAT' | 'MAPS' | 'TRANSCRIPT' | 'VOICE';
  prompt: string;
  response: string;
  modelId: string;
  createdAt: number;
  messageId?: string;
  senderId?: string;
  senderRole?: MessengerRole;
  senderName?: string;
  senderPhone?: string;
  text?: string;
  audioBase64?: string;
  mimeType?: string;
  durationSec?: number;
  isVoice?: boolean;
  videoBase64?: string;
  videoMimeType?: string;
  isVideo?: boolean;
  videoDurationSec?: number;
  gifUrl?: string;
  createdIso?: string;
}

export type CatrinAiModelMode = 'FLASH_FAST' | 'FLASH_BALANCED';

export type CatrinVoicePersona = 'Fenrir' | 'Puck' | 'Charon' | 'Aoede';

export interface MapsGroundingSource {
  title: string;
  uri: string;
  placeId?: string;
}

export interface DanielMessage {
  id: string;
  text: string;
  fromUser: boolean;
  isStreaming?: boolean;
  modelLabel?: string;
  mapsSources?: MapsGroundingSource[];
  showServicesShortcut?: boolean;
  showBookingShortcut?: boolean;
  audioUrl?: string;
}

export type MessengerRole = 'client' | 'owner';

export interface MessengerMessage {
  id: string;
  senderId: string;
  senderRole: MessengerRole;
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

export interface BookingAssistantDraft {
  service?: string;
  barber?: string;
  date?: string;
  time?: string;
  clientName?: string;
  clientPhone?: string;
  notes?: string;
}
