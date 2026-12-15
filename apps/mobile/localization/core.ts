import { getDeviceLocale } from './get-device-locale';

export const SUPPORTED_LOCALES = ['en-US', 'pt-BR', 'es-ES', 'fr-FR', 'de-DE', 'it-IT'] as const;
export type SupportedLocale = (typeof SUPPORTED_LOCALES)[number];

export function resolveLocale(rawLocale?: string): SupportedLocale {
  const normalized = (rawLocale ?? '').trim().replaceAll('_', '-');

  const exact = SUPPORTED_LOCALES.find((locale) => locale === normalized);
  if (exact) return exact;

  const lower = normalized.toLowerCase();
  if (lower.startsWith('pt')) {
    return 'pt-BR';
  }

  if (lower.startsWith('es')) {
    return 'es-ES';
  }

  if (lower.startsWith('fr')) return 'fr-FR';
  if (lower.startsWith('de')) return 'de-DE';
  if (lower.startsWith('it')) return 'it-IT';
  return 'en-US';
}

export { getDeviceLocale };

/** Native language names remain recognizable after an accidental language change. */
export const LANGUAGE_NAMES: Record<SupportedLocale, string> = {
  'en-US': 'English',
  'pt-BR': 'Português (Brasil)',
  'es-ES': 'Español',
  'fr-FR': 'Français',
  'de-DE': 'Deutsch',
  'it-IT': 'Italiano',
};
