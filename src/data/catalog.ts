import serviceClassicCut from '../assets/images/service_classic_cut_1795887318320.jpg';
import serviceCutBeard from '../assets/images/service_cut_beard_1795887319824.jpg';
import serviceBeardTrim from '../assets/images/service_beard_trim_1795887319717.jpg';
import serviceKidsCut from '../assets/images/service_kids_cut_1795887321123.jpg';
import barberCatrin from '../assets/images/barber_catrin_1795887320078.jpg';
import barberMarco from '../assets/images/barber_marco_1795887320939.jpg';
import type {
  AppLanguage,
  BarberProfile,
  BarberService,
  Booking,
  ClientReview,
  GalleryWork,
  ShopLocation,
} from '../types';

export const BarbershopCatalog = {
  INSTAGRAM_URL: 'https://www.instagram.com/catrin_mens_barbershop/',
  INSTAGRAM_HANDLE: '@catrin_mens_barbershop',
  BARBER_ANY: 'Sin preferencia',

  REFERRAL_DISCOUNT_USD: 5,
  REFERRAL_POINTS_EARNED: 100,
  BOOKING_LOYALTY_POINTS: 50,
  POINTS_REDEMPTION_COST: 200,

  flagshipLocations: [
    {
      id: 'mexico',
      countryEs: 'México',
      countryEn: 'Mexico',
      cityLabel: 'Puerto Peñasco, Son.',
      titleEs: "Catrin Men's Barber Shop · Puerto Peñasco",
      titleEn: "Catrin Men's Barber Shop · Puerto Peñasco",
      address: 'Av. Coahuila 444, Benito Juárez, 83554 Puerto Peñasco, Son.',
      phone: '+52 638 690 0967',
      hoursEs: 'Lun – Sáb · 9:15 a. m. – 8:00 p. m. (apertura 9:00 a. m.)',
      hoursEn: 'Mon – Sat · 9:15 AM – 8:00 PM (opens 9:00 AM)',
      latitude: 31.306705,
      longitude: -113.5394319,
      searchQuery: 'Av. Coahuila 444, Benito Juárez, 83554 Puerto Peñasco, Son.',
      mapsUrl: 'https://maps.app.goo.gl/pQAGbNZB6USnxyFR8',
      ratingLabel: '4.7 ★ (11)',
      amenitiesEs:
        'Acceso y estacionamiento para silla de ruedas · Estacionamiento y Wi-Fi gratis · Débito y NFC',
      amenitiesEn:
        'Wheelchair-accessible entrance & parking · Free parking & Wi-Fi · Debit card & NFC',
    },
  ] satisfies ShopLocation[],

  times: [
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
  ],

  services: [
    {
      name: 'Corte clásico',
      priceUsd: 25,
      durationLabel: '45 min',
      tagline: 'Estilo limpio',
      description:
        'Cortes expertos que mezclan elegancia atemporal con precisión moderna. Sal con un estilo hecho a tu medida.',
      imageUrl: serviceClassicCut,
    },
    {
      name: 'Corte + barba',
      priceUsd: 40,
      durationLabel: '60 min',
      tagline: 'Servicio completo',
      description:
        'Tu corte estándar elevado a otro nivel: barba, perfilado y detalle para un acabado impecable.',
      imageUrl: serviceCutBeard,
    },
    {
      name: 'Arreglo de barba',
      priceUsd: 20,
      durationLabel: '30 min',
      tagline: 'Perfilado y detalle',
      description:
        'Perfilado preciso de barba, patillas y contornos. El detalle que distingue tu look.',
      imageUrl: serviceBeardTrim,
    },
    {
      name: 'Corte infantil',
      priceUsd: 20,
      durationLabel: '45 min',
      tagline: 'Para los pequeños',
      description:
        'Paciencia y estilo para los más pequeños. Un primer corte para recordar.',
      imageUrl: serviceKidsCut,
    },
  ] satisfies BarberService[],

  barbers: [
    {
      name: 'Catrin',
      role: 'Fundador',
      specialty: 'Navaja clásica',
      experience: '12 años',
      schedule: 'Lun – Sáb',
      bio: 'El alma de la casa. Afeitado a navaja y cortes clásicos con más de una década de oficio.',
      imageUrl: barberCatrin,
      initials: 'CT',
    },
    {
      name: 'Marco',
      role: 'Degradados',
      specialty: 'Fades precisos',
      experience: '8 años',
      schedule: 'Lun – Sáb',
      bio: 'Transiciones limpias y contornos marcados. Si buscas un fade impecable, es tu hombre.',
      imageUrl: barberMarco,
      initials: 'MC',
    },
    {
      name: 'Javi',
      role: 'Barba',
      specialty: 'Perfilado y detalle',
      experience: '7 años',
      schedule: 'Lun – Sáb',
      bio: 'Arquitecto de barbas: perfilado, simetría y acabado a navaja para un look definido.',
      initials: 'JV',
    },
    {
      name: 'Diego',
      role: 'Estilo',
      specialty: 'Textura y tijera',
      experience: '6 años',
      schedule: 'Lun – Sáb',
      bio: 'Textura, movimiento y acabados modernos. Ideal si quieres renovar tu estilo.',
      initials: 'DG',
    },
    {
      name: 'Rafa',
      role: 'Infantil',
      specialty: 'Cortes infantiles',
      experience: '5 años',
      schedule: 'Lun – Sáb',
      bio: 'El favorito de los pequeños: trato amable, paciencia y cortes que les encantan.',
      initials: 'RF',
    },
    {
      name: 'Leo',
      role: 'Maestro',
      specialty: 'Corte clásico',
      experience: '20 años',
      schedule: 'Lun – Sáb',
      bio: 'Décadas de experiencia en el corte tradicional. Precisión de la vieja escuela.',
      initials: 'LE',
    },
  ] satisfies BarberProfile[],

  get barberNames(): string[] {
    return this.barbers.map((b) => b.name);
  },

  shopPhotos: [
    '/images/catrin_shop_2.jpg',
    '/images/catrin_shop_3.jpg',
    '/images/catrin_shop_4.jpg',
    '/images/catrin_shop_1.jpg',
  ],

  galleryWorks: [
    {
      title: '‘La Casa’ — Interior Puerto Peñasco',
      subtitle: 'Estaciones equipadas, aire acondicionado, Wi-Fi gratis y pago NFC',
      imageUrl: '/images/catrin_shop_2.jpg',
    },
    {
      title: '‘Av. Coahuila 444’ — Benito Juárez',
      subtitle: 'Acceso y estacionamiento accesible · 83554 Puerto Peñasco, Son.',
      imageUrl: '/images/catrin_shop_3.jpg',
    },
    {
      title: '‘Degradado & Diseño’ — Corte en silla',
      subtitle: 'Degradado limpio con diseño y perfilado a navaja',
      imageUrl: '/images/catrin_shop_4.jpg',
    },
    {
      title: '‘Fachada Catrín’ — Entrada principal',
      subtitle: '@catrin_mens_barbershop · Lun – Sáb 9:15 a. m. – 8:00 p. m.',
      imageUrl: '/images/catrin_shop_1.jpg',
    },
  ] satisfies GalleryWork[],

  reviews: [
    {
      author: 'Daniel G.',
      dateLabel: 'Nov 2023',
      quote: 'De las mejores barberías de la zona. El corte clásico me quedó impecable.',
      rating: 5,
    },
    {
      author: 'Esteban B.',
      dateLabel: 'Oct 2023',
      quote: 'Lugar confiable para cortarse el pelo. Catrin nunca me falla.',
      rating: 5,
    },
    {
      author: 'Marcos A.',
      dateLabel: 'Abr 2023',
      quote: 'Siempre salgo fresco. ¡Aquí traigo también a mis hijos!',
      rating: 5,
    },
    {
      author: 'José A.',
      dateLabel: 'Abr 2023',
      quote: 'Buen lugar, me gustó mucho cómo me dejaron el degradado.',
      rating: 5,
    },
    {
      author: 'Jorge L.',
      dateLabel: 'Abr 2023',
      quote: 'Buen servicio. Seguro vuelvo la próxima vez.',
      rating: 5,
    },
    {
      author: 'Paola S.',
      dateLabel: 'Abr 2023',
      quote: '¡Atendieron de lujo a mi esposo! Degradado medio con textura arriba.',
      rating: 5,
    },
  ] satisfies ClientReview[],

  serviceByName(name: string): BarberService | undefined {
    return this.services.find((s) => s.name === name);
  },
};

export const DateUtils = {
  todayIso(): string {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  },

  isSunday(dateIso: string): boolean {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dateIso)) return false;
    const d = new Date(`${dateIso}T12:00:00`);
    return d.getDay() === 0;
  },

  isValidBookableDate(dateIso: string): boolean {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dateIso)) return false;
    if (dateIso < this.todayIso()) return false;
    return !this.isSunday(dateIso);
  },

  formatShortDate(dateIso: string, lang: AppLanguage = 'ES'): string {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dateIso)) return dateIso;
    const date = new Date(`${dateIso}T12:00:00`);
    const label = new Intl.DateTimeFormat(lang === 'ES' ? 'es-ES' : 'en-US', {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
    }).format(date);
    return label.charAt(0).toUpperCase() + label.slice(1);
  },

  upcomingOpenDates(daysAhead = 14, lang: AppLanguage = 'ES'): Array<{ iso: string; label: string }> {
    const list: Array<{ iso: string; label: string }> = [];
    const cursor = new Date();
    cursor.setHours(12, 0, 0, 0);
    while (list.length < daysAhead) {
      if (cursor.getDay() !== 0) {
        const y = cursor.getFullYear();
        const m = String(cursor.getMonth() + 1).padStart(2, '0');
        const d = String(cursor.getDate()).padStart(2, '0');
        const iso = `${y}-${m}-${d}`;
        list.push({ iso, label: this.formatShortDate(iso, lang) });
      }
      cursor.setDate(cursor.getDate() + 1);
    }
    return list;
  },

  availableTimesForDate(dateIso: string): string[] {
    if (!this.isValidBookableDate(dateIso)) return [];
    const today = this.todayIso();
    if (dateIso !== today) return BarbershopCatalog.times;
    const now = new Date();
    const nowMinutes = now.getHours() * 60 + now.getMinutes();
    return BarbershopCatalog.times.filter((slot) => {
      const [h, m] = slot.split(':').map(Number);
      return h * 60 + m > nowMinutes;
    });
  },
};

export function formatInstagramSummary(booking: Booking): string {
  const lines: string[] = [
    'Hola, quiero consultar disponibilidad para una cita:',
    `Nombre: ${booking.clientName}`,
  ];
  if (booking.clientPhone) {
    lines.push(`Teléfono: ${booking.clientPhone}`);
  }
  lines.push(`Servicio: ${booking.serviceName}`);
  lines.push(
    `Barbero: ${booking.anyBarber ? `Sin preferencia (${booking.barber})` : booking.barber}`
  );
  lines.push(`Fecha: ${booking.date}`);
  lines.push(`Hora: ${booking.time}`);
  if (booking.discountUsd > 0) {
    lines.push(
      `Descuento: -$${booking.discountUsd}${booking.promoCodeUsed ? ` (${booking.promoCodeUsed})` : ''}`
    );
  }
  lines.push(`Total: $${booking.price}`);
  if (booking.notes) {
    lines.push(`Notas: ${booking.notes}`);
  }
  if (booking.id) {
    lines.push(`Folio: ${booking.id}`);
  }
  return lines.join('\n');
}

export function buildGoogleMapsDirectionsUrl(
  shop: ShopLocation,
  userCoordinates: [number, number] | null
): string {
  const params = new URLSearchParams({ api: '1' });
  if (userCoordinates) {
    params.set('origin', `${userCoordinates[0]},${userCoordinates[1]}`);
  }
  params.set('destination', `${shop.latitude},${shop.longitude}`);
  params.set('travelmode', 'driving');
  return `https://www.google.com/maps/dir/?${params.toString()}`;
}

export function buildShopMapsUrl(shop: ShopLocation): string {
  return (
    shop.mapsUrl ||
    `https://www.google.com/maps/search/?api=1&query=${shop.latitude},${shop.longitude}`
  );
}
