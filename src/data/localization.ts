import type { AppLanguage } from '../types';

export function t(lang: AppLanguage, es: string, en: string): string {
  return lang === 'ES' ? es : en;
}

export const AppStrings = {
  serviceTagline(lang: AppLanguage, name: string): string {
    switch (name) {
      case 'Corte clásico':
        return t(lang, 'Estilo limpio', 'Clean classic style');
      case 'Corte + barba':
        return t(lang, 'Servicio completo', 'Full cut & beard');
      case 'Arreglo de barba':
        return t(lang, 'Perfilado y detalle', 'Shape & razor finish');
      case 'Corte infantil':
        return t(lang, 'Para los pequeños', 'Kids haircut');
      default:
        return '';
    }
  },

  serviceDisplayName(lang: AppLanguage, name: string): string {
    if (lang === 'ES') return name;
    switch (name) {
      case 'Corte clásico':
        return 'Classic Haircut';
      case 'Corte + barba':
        return 'Haircut + Beard';
      case 'Arreglo de barba':
        return 'Beard Trim';
      case 'Corte infantil':
        return 'Kids Haircut';
      default:
        return name;
    }
  },

  serviceDescription(lang: AppLanguage, name: string): string {
    if (lang === 'ES') {
      switch (name) {
        case 'Corte clásico':
          return 'Cortes expertos que mezclan elegancia atemporal con precisión moderna. Sal con un estilo hecho a tu medida.';
        case 'Corte + barba':
          return 'Tu corte estándar elevado a otro nivel: barba, perfilado y detalle para un acabado impecable.';
        case 'Arreglo de barba':
          return 'Perfilado preciso de barba, patillas y contornos. El detalle que distingue tu look.';
        case 'Corte infantil':
          return 'Paciencia y estilo para los más pequeños. Un primer corte para recordar.';
        default:
          return '';
      }
    }
    switch (name) {
      case 'Corte clásico':
        return 'Expert cuts blending timeless elegance with modern precision, tailored to your personal look.';
      case 'Corte + barba':
        return 'Our signature haircut elevated with full beard shaping, razor detailing, and a sharp finish.';
      case 'Arreglo de barba':
        return 'Precision beard sculpting, sideburn alignment, and clean contours that define your style.';
      case 'Corte infantil':
        return 'Patient, friendly care for younger guests—a sharp first haircut to remember.';
      default:
        return '';
    }
  },

  barberRole(lang: AppLanguage, name: string): string {
    if (lang === 'ES') {
      switch (name) {
        case 'Catrin':
          return 'Fundador · Navaja clásica';
        case 'Marco':
          return 'Degradados · Fades precisos';
        case 'Javi':
          return 'Barba · Perfilado y detalle';
        case 'Diego':
          return 'Estilo · Textura y tijera';
        case 'Rafa':
          return 'Infantil · Paciencia y estilo';
        case 'Leo':
          return 'Maestro · Corte clásico';
        default:
          return '';
      }
    }
    switch (name) {
      case 'Catrin':
        return 'Founder · Straight Razor';
      case 'Marco':
        return 'Fades · Precision Blends';
      case 'Javi':
        return 'Beards · Lineup & Detail';
      case 'Diego':
        return 'Styling · Texture & Scissor';
      case 'Rafa':
        return 'Kids · Patience & Care';
      case 'Leo':
        return 'Master · Traditional Cuts';
      default:
        return '';
    }
  },

  barberBio(lang: AppLanguage, name: string): string {
    if (lang === 'ES') {
      switch (name) {
        case 'Catrin':
          return 'El alma de la casa. Afeitado a navaja y cortes clásicos con más de una década de oficio.';
        case 'Marco':
          return 'Transiciones limpias y contornos marcados. Si buscas un fade impecable, es tu hombre.';
        case 'Javi':
          return 'Arquitecto de barbas: perfilado, simetría y acabado a navaja para un look definido.';
        case 'Diego':
          return 'Textura, movimiento y acabados modernos. Ideal si quieres renovar tu estilo.';
        case 'Rafa':
          return 'El favorito de los pequeños: trato amable, paciencia y cortes que les encantan.';
        case 'Leo':
          return 'Décadas de experiencia en el corte tradicional. Precisión de la vieja escuela.';
        default:
          return '';
      }
    }
    switch (name) {
      case 'Catrin':
        return 'The heart of the house. Straight-razor shaves and timeless classic cuts backed by over a decade of craft.';
      case 'Marco':
        return 'Seamless transitions and razor-sharp edges. Your go-to specialist for clean skin fades.';
      case 'Javi':
        return 'Beard architect: symmetrical shaping, lineups, and hot-blade detailing for a crisp finish.';
      case 'Diego':
        return 'Texture, movement, and contemporary scissor work—ideal when refreshing your look.';
      case 'Rafa':
        return 'A favorite with kids: warm patience and clean cuts that little ones actually enjoy.';
      case 'Leo':
        return 'Decades of old-school barbering mastery with traditional shear and clipper precision.';
      default:
        return '';
    }
  },
};
