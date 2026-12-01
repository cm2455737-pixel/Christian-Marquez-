import { BarbershopCatalog, DateUtils, buildShopMapsUrl } from './catalog';
import { AppStrings } from './localization';
import type {
  AppLanguage,
  Booking,
  ChatBotAction,
  ReferralProfile,
} from '../types';

export interface ChatBotReply {
  text: string;
  actions?: ChatBotAction[];
}

export interface ChatBotContext {
  language: AppLanguage;
  clientName?: string;
  referralProfile?: ReferralProfile;
  nextPendingBooking?: Booking | null;
}

function normalizeText(input: string): string {
  return input
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

function detectReplyLanguage(norm: string, fallback: AppLanguage): AppLanguage {
  const spanishHits = [
    'hola',
    'buenos',
    'buenas',
    'precio',
    'cuanto',
    'cuesta',
    'corte',
    'barba',
    'cita',
    'horario',
    'hoy',
    'manana',
    'barbero',
    'donde',
    'ubicacion',
    'direccion',
    'punto',
    'codigo',
    'descuento',
    'cancelar',
    'gracias',
    'ayuda',
    'quiero',
    'tienen',
    'disponible',
    'nino',
    'infantil',
  ].filter((w) => norm.includes(w)).length;

  const englishHits = [
    'hello',
    'price',
    'cost',
    'how much',
    'haircut',
    'beard',
    'book',
    'appointment',
    'schedule',
    'hours',
    'today',
    'tomorrow',
    'barber',
    'where',
    'address',
    'location',
    'points',
    'discount',
    'cancel',
    'thanks',
    'thank you',
    'help',
    'available',
    'kids',
    'open',
  ].filter((w) => norm.includes(w)).length;

  if (spanishHits > englishHits) return 'ES';
  if (englishHits > spanishHits) return 'EN';
  return fallback;
}

function hasAny(norm: string, keywords: string[]): boolean {
  return keywords.some((kw) => norm.includes(kw));
}

async function fetchOpenSlotsSummary(
  lang: AppLanguage,
  preferTomorrow: boolean
): Promise<{ dateLabel: string; times: string[]; nextDateIso: string } | null> {
  try {
    const upcoming = DateUtils.upcomingOpenDates(3, lang);
    const todayIso = DateUtils.todayIso();
    const todayTimes = DateUtils.availableTimesForDate(todayIso);

    let target = upcoming[0];
    if (preferTomorrow || (target?.iso === todayIso && todayTimes.length === 0)) {
      target = upcoming.find((d) => d.iso !== todayIso) || upcoming[0];
    }
    if (!target) return null;

    const validTimes = DateUtils.availableTimesForDate(target.iso);
    const res = await fetch(`/api/slots?date=${encodeURIComponent(target.iso)}`);
    if (!res.ok) {
      return {
        dateLabel: target.label,
        times: validTimes.slice(0, 6),
        nextDateIso: target.iso,
      };
    }

    const data = (await res.json()) as {
      slots?: Array<{ time: string; available: boolean; openCount: number }>;
    };
    const available = Array.isArray(data.slots)
      ? data.slots
          .filter((s) => s.available && validTimes.includes(s.time))
          .map((s) => `${s.time} (${s.openCount})`)
      : validTimes;

    return {
      dateLabel: target.label,
      times: available,
      nextDateIso: target.iso,
    };
  } catch {
    return null;
  }
}

export async function generateChatBotReply(
  rawMessage: string,
  ctx: ChatBotContext
): Promise<ChatBotReply> {
  const cleaned = rawMessage.replace(/^(\/bot|@bot)\s*/i, '').trim();
  const norm = normalizeText(cleaned);
  const lang = detectReplyLanguage(norm, ctx.language);
  const shop = BarbershopCatalog.flagshipLocations[0];
  const firstName = ctx.clientName?.trim().split(/\s+/)[0] || '';

  // 1. Specific appointment / QR / cancellation check
  if (
    hasAny(norm, [
      'mis citas',
      'mi cita',
      'proxima cita',
      'qr',
      'folio',
      'cancelar',
      'cancelacion',
      'politica',
      'my booking',
      'my appointment',
      'cancel',
      'policy',
      'pass',
    ])
  ) {
    const pending = ctx.nextPendingBooking;
    if (pending && !hasAny(norm, ['cancel', 'politica', 'policy'])) {
      const svc = AppStrings.serviceDisplayName(lang, pending.serviceName);
      return {
        text:
          lang === 'ES'
            ? `Tu próxima cita es **${svc}** con **${pending.barber}** el ${DateUtils.formatShortDate(pending.date, 'ES')} a las ${pending.time} (Folio: ${pending.id}). Presenta tu pase QR al llegar.`
            : `Your next appointment is **${svc}** with **${pending.barber}** on ${DateUtils.formatShortDate(pending.date, 'EN')} at ${pending.time} (Folio: ${pending.id}). Show your QR pass at check-in.`,
        actions: [
          {
            label: lang === 'ES' ? 'Ver Mis Citas y QR' : 'View Passes & QR',
            type: 'appointments',
          },
        ],
      };
    }

    return {
      text:
        lang === 'ES'
          ? 'Puedes cancelar o reprogramar al menos **3 horas antes** desde la pestaña "Citas" para liberar el horario sin cargo. Las ausencias sin aviso generan cargo completo del servicio.'
          : 'You can cancel or reschedule at least **3 hours in advance** from the "Passes" tab to release your chair without charge. No-shows without notice are subject to the full service fee.',
      actions: [
        {
          label: lang === 'ES' ? 'Ir a Mis Citas' : 'Go to My Passes',
          type: 'appointments',
        },
        {
          label: lang === 'ES' ? 'Nueva cita' : 'Book appointment',
          type: 'book',
        },
      ],
    };
  }

  // 2. Loyalty / Referral / Discounts
  if (
    hasAny(norm, [
      'punto',
      'referido',
      'invit',
      'codigo',
      'descuento',
      'promo',
      'lealtad',
      'point',
      'referral',
      'code',
      'discount',
      'loyalty',
      'reward',
    ])
  ) {
    const code = ctx.referralProfile?.inviteCode || 'CATRIN';
    const pts = ctx.referralProfile?.pointsBalance ?? 0;
    return {
      text:
        lang === 'ES'
          ? `Tu código personal es **${code}** y tienes **${pts} pts**.\n• Comparte tu código: tus amigos reciben **-$${BarbershopCatalog.REFERRAL_DISCOUNT_MXN} MXN** y tú ganas **+${BarbershopCatalog.REFERRAL_POINTS_EARNED} pts**.\n• Cada cita suma **+${BarbershopCatalog.BOOKING_LOYALTY_POINTS} pts**.\n• Con **${BarbershopCatalog.POINTS_REDEMPTION_COST} pts** canjeas **-$${BarbershopCatalog.REFERRAL_DISCOUNT_MXN} MXN**.`
          : `Your personal code is **${code}** and you have **${pts} pts**.\n• Share your code: friends get **-$${BarbershopCatalog.REFERRAL_DISCOUNT_MXN} MXN** off and you earn **+${BarbershopCatalog.REFERRAL_POINTS_EARNED} pts**.\n• Every booking earns **+${BarbershopCatalog.BOOKING_LOYALTY_POINTS} pts**.\n• Redeem **${BarbershopCatalog.POINTS_REDEMPTION_COST} pts** for **-$${BarbershopCatalog.REFERRAL_DISCOUNT_MXN} MXN** off.`,
      actions: [
        {
          label: lang === 'ES' ? 'Reservar y usar puntos' : 'Book & use points',
          type: 'book',
        },
      ],
    };
  }

  // 3. Location, Hours, Directions, Amenities
  if (
    hasAny(norm, [
      'donde',
      'ubicacion',
      'direccion',
      'mapa',
      'llegar',
      'abierto',
      'abre',
      'cierran',
      'cierra',
      'domingo',
      'telefono',
      'llamar',
      'wifi',
      'estacionamiento',
      'tarjeta',
      'nfc',
      'pago',
      'where',
      'address',
      'location',
      'map',
      'directions',
      'open',
      'close',
      'sunday',
      'phone',
      'call',
      'parking',
      'card',
      'pay',
    ])
  ) {
    return {
      text:
        lang === 'ES'
          ? `Estamos en **${shop.address}** (Puerto Peñasco, Son.).\n• Horario: ${shop.hoursEs} (cerrado domingos).\n• Teléfono: ${shop.phone}\n• Servicios en local: ${shop.amenitiesEs}.`
          : `We are located at **${shop.address}** (Puerto Peñasco, Son.).\n• Hours: ${shop.hoursEn} (closed Sundays).\n• Phone: ${shop.phone}\n• Amenities: ${shop.amenitiesEn}.`,
      actions: [
        {
          label: lang === 'ES' ? 'Abrir Google Maps' : 'Open Google Maps',
          type: 'map',
          href: buildShopMapsUrl(shop),
        },
        {
          label: lang === 'ES' ? 'Ver Mapa y Contacto' : 'View Map & Contact',
          type: 'contact',
        },
      ],
    };
  }

  // 4. Live Availability / Booking Slots
  if (
    hasAny(norm, [
      'disponib',
      'horario',
      'hoy',
      'manana',
      'espacio',
      'lugar',
      'turno',
      'agendar',
      'reservar',
      'available',
      'availability',
      'slot',
      'today',
      'tomorrow',
      'book',
      'schedule',
      'time',
    ]) &&
    !hasAny(norm, ['precio', 'cuanto', 'price', 'cost'])
  ) {
    const preferTomorrow = hasAny(norm, ['manana', 'tomorrow']);
    const summary = await fetchOpenSlotsSummary(lang, preferTomorrow);
    if (summary && summary.times.length > 0) {
      const preview = summary.times.slice(0, 6).join(' · ');
      return {
        text:
          lang === 'ES'
            ? `Horarios disponibles para **${summary.dateLabel}** (hora y sillas libres):\n${preview}${summary.times.length > 6 ? ' ...' : ''}\n¿Te gustaría apartar tu silla ahora?`
            : `Open slots for **${summary.dateLabel}** (time and open chairs):\n${preview}${summary.times.length > 6 ? ' ...' : ''}\nWould you like to lock in a chair now?`,
        actions: [
          {
            label: lang === 'ES' ? 'Reservar horario' : 'Book a slot',
            type: 'book',
          },
        ],
      };
    }

    return {
      text:
        lang === 'ES'
          ? `Atendemos de lunes a sábado de 09:15 a 20:00. Puedes ver y apartar sillas disponibles al instante en la pestaña Reservar.`
          : `We are open Monday through Saturday from 09:15 to 20:00. You can view and reserve open chairs anytime in the Book tab.`,
      actions: [
        {
          label: lang === 'ES' ? 'Ver horarios' : 'View open times',
          type: 'book',
        },
      ],
    };
  }

  // 5. Barbers & Style Recommendations
  if (
    hasAny(norm, [
      'barbero',
      'quien',
      'equipo',
      'estilo',
      'recomienda',
      'catrin',
      'jose',
      'eley',
      'gema',
      'rafa',
      'barber',
      'team',
      'staff',
      'who',
      'recommend',
      'style',
      'fade',
      'degradado',
      'navaja',
      'tijera',
    ]) &&
    !hasAny(norm, ['precio', 'cuanto', 'price', 'cost'])
  ) {
    const matchedBarber = BarbershopCatalog.barbers.find((b) =>
      norm.includes(normalizeText(b.name))
    );

    if (matchedBarber) {
      return {
        text:
          lang === 'ES'
            ? `**${matchedBarber.name}** (${matchedBarber.role} · ${matchedBarber.experience}): ${matchedBarber.bio} Atiende ${matchedBarber.schedule}.`
            : `**${matchedBarber.name}** (${matchedBarber.experience}, specialty: ${matchedBarber.specialty}): ${matchedBarber.bio} Available ${matchedBarber.schedule}.`,
        actions: [
          {
            label:
              lang === 'ES'
                ? `Reservar con ${matchedBarber.name}`
                : `Book with ${matchedBarber.name}`,
            type: 'book',
            barberName: matchedBarber.name,
          },
        ],
      };
    }

    return {
      text:
        lang === 'ES'
          ? `Nuestro equipo de 5 barberos (Lun–Sáb):\n• **Jose**: Degradados / fades precisos (8 años)\n• **Eley**: Perfilado y diseño de barba (7 años)\n• **Catrin**: Navaja clásica y corte tradicional (12 años)\n• **Gema**: Textura y tijera moderna (6 años)\n• **Rafa**: Cortes infantiles con paciencia (5 años)`
          : `Our 5 master barbers (Mon–Sat):\n• **Jose**: Precision fades (8 yrs)\n• **Eley**: Beard sculpting & detailing (7 yrs)\n• **Catrin**: Classic straight-razor craft (12 yrs)\n• **Gema**: Textured & scissor cuts (6 yrs)\n• **Rafa**: Kids cuts specialist (5 yrs)`,
      actions: [
        {
          label: lang === 'ES' ? 'Elegir barbero y reservar' : 'Choose barber & book',
          type: 'book',
        },
      ],
    };
  }

  // 6. Services & Prices
  if (
    hasAny(norm, [
      'precio',
      'cuanto',
      'cuesta',
      'servicio',
      'corte',
      'barba',
      'infantil',
      'nino',
      'menu',
      'tarifa',
      'price',
      'cost',
      'how much',
      'service',
      'haircut',
      'cut',
      'beard',
      'kids',
      'child',
    ])
  ) {
    if (hasAny(norm, ['infantil', 'nino', 'kid', 'child'])) {
      const s = BarbershopCatalog.services[3];
      return {
        text:
          lang === 'ES'
            ? `**Corte infantil**: $${s.priceMxn} MXN (${s.durationLabel}). ${s.description} Te recomendamos a **Rafa** (especialista infantil).`
            : `**Kids Cut**: $${s.priceMxn} MXN (${s.durationLabel}). Patient, welcoming service for young clients—**Rafa** is our kids specialist.`,
        actions: [
          {
            label: lang === 'ES' ? 'Reservar Corte infantil' : 'Book Kids Cut',
            type: 'service',
            serviceName: s.name,
            barberName: 'Rafa',
          },
        ],
      };
    }

    if (hasAny(norm, ['barba', 'beard']) && !hasAny(norm, ['corte', 'cut', 'combo', '+'])) {
      const s = BarbershopCatalog.services[2];
      return {
        text:
          lang === 'ES'
            ? `**Arreglo de barba**: $${s.priceMxn} MXN (${s.durationLabel}). ${s.description} Ideal con **Eley** o **Catrin**.`
            : `**Beard Trim**: $${s.priceMxn} MXN (${s.durationLabel}). Precision beard, sideburns, and contour detailing—great with **Eley** or **Catrin**.`,
        actions: [
          {
            label: lang === 'ES' ? 'Reservar Arreglo de barba' : 'Book Beard Trim',
            type: 'service',
            serviceName: s.name,
            barberName: 'Eley',
          },
        ],
      };
    }

    if (hasAny(norm, ['+', 'combo', 'completo', 'full']) || (hasAny(norm, ['corte', 'cut']) && hasAny(norm, ['barba', 'beard']))) {
      const s = BarbershopCatalog.services[1];
      return {
        text:
          lang === 'ES'
            ? `**Corte + barba**: $${s.priceMxn} MXN (${s.durationLabel}). ${s.description}`
            : `**Cut & Beard**: $${s.priceMxn} MXN (${s.durationLabel}). Complete haircut plus beard sculpting and straight-razor detail.`,
        actions: [
          {
            label: lang === 'ES' ? 'Reservar Corte + barba' : 'Book Cut & Beard',
            type: 'service',
            serviceName: s.name,
          },
        ],
      };
    }

    const lines = BarbershopCatalog.services.map(
      (s) => `• **${AppStrings.serviceDisplayName(lang, s.name)}**: $${s.priceMxn} MXN (${s.durationLabel})`
    );
    return {
      text:
        lang === 'ES'
          ? `Menú oficial de Catrin Men's Barbershop:\n${lines.join('\n')}\n¿Cuál te gustaría agendar?`
          : `Catrin Men's Barbershop service menu:\n${lines.join('\n')}\nWhich service would you like to book?`,
      actions: [
        {
          label: lang === 'ES' ? 'Corte clásico ($500 MXN)' : 'Classic Cut ($500 MXN)',
          type: 'service',
          serviceName: 'Corte clásico',
        },
        {
          label: lang === 'ES' ? 'Corte + barba ($800 MXN)' : 'Cut & Beard ($800 MXN)',
          type: 'service',
          serviceName: 'Corte + barba',
        },
      ],
    };
  }

  // 7. Thanks / Sign-off
  if (hasAny(norm, ['gracias', 'thank', 'perfecto', 'excelente', 'listo', 'awesome', 'great'])) {
    return {
      text:
        lang === 'ES'
          ? `¡Con gusto${firstName ? `, ${firstName}` : ''}! Aquí sigo en el chat si necesitas revisar precios, barberos o apartar tu cita.`
          : `You're welcome${firstName ? `, ${firstName}` : ''}! I'm right here in the chat anytime you need prices, barbers, or to book a chair.`,
      actions: [
        {
          label: lang === 'ES' ? 'Reservar cita' : 'Book appointment',
          type: 'book',
        },
      ],
    };
  }

  // 8. Greeting or General Help Fallback
  const isGreeting = hasAny(norm, [
    'hola',
    'buenos',
    'buenas',
    'hey',
    'hi',
    'hello',
    'que tal',
    'saludos',
    'ayuda',
    'help',
  ]);

  return {
    text:
      lang === 'ES'
        ? `${isGreeting ? `¡Hola${firstName ? ` ${firstName}` : ''}! Soy el asistente de Catrin Men's Barbershop.` : 'Puedo ayudarte al instante con información de la barbería.'} Pregúntame sobre:\n• Precios y servicios ($400 – $800 MXN)\n• Horarios disponibles hoy\n• Barberos y estilos recomendados\n• Ubicación en Av. Coahuila 444 y tus puntos`
        : `${isGreeting ? `Hi${firstName ? ` ${firstName}` : ''}! I'm the Catrin Men's Barbershop assistant.` : 'I can help you right away with shop info.'} Ask me about:\n• Services & pricing ($400 – $800 MXN)\n• Today's open appointment slots\n• Barbers & style recommendations\n• Av. Coahuila 444 location & your points`,
    actions: [
      {
        label: lang === 'ES' ? 'Reservar cita' : 'Book appointment',
        type: 'book',
      },
      {
        label: lang === 'ES' ? 'Ver Mis Citas' : 'View My Passes',
        type: 'appointments',
      },
    ],
  };
}
