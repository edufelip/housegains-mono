import {
  accountDeDE,
  accountEnUS,
  accountEsES,
  accountFrFR,
  accountItIT,
  accountPtBR,
} from './account';
import authDeDE from './auth/de-DE';
import authEnUS from './auth/en-US';
import authEsES from './auth/es-ES';
import authFrFR from './auth/fr-FR';
import authItIT from './auth/it-IT';
import authPtBR from './auth/pt-BR';
import { deDE } from './de-DE';
import { enUS } from './en-US';
import { esES } from './es-ES';
import { frFR } from './fr-FR';
import {
  gamificationDeDE,
  gamificationEnUS,
  gamificationEsES,
  gamificationFrFR,
  gamificationItIT,
  gamificationPtBR,
} from './gamification';
import { itIT } from './it-IT';
import { ptBR } from './pt-BR';
import { ratingDeDE, ratingEnUS, ratingEsES, ratingFrFR, ratingItIT, ratingPtBR } from './rating';
import { todayDeDE, todayEnUS, todayEsES, todayFrFR, todayItIT, todayPtBR } from './today';
import type { SupportedLocale } from '@/localization/core';

export type HouseGainsLocale = SupportedLocale;
export type HouseGainsTranslationDictionary = Record<string, string>;

export const HOUSEGAINS_DICTIONARIES: Record<HouseGainsLocale, HouseGainsTranslationDictionary> = {
  'en-US': {
    ...enUS,
    ...authEnUS,
    ...accountEnUS,
    ...gamificationEnUS,
    ...ratingEnUS,
    ...todayEnUS,
  },
  'pt-BR': {
    ...ptBR,
    ...authPtBR,
    ...accountPtBR,
    ...gamificationPtBR,
    ...ratingPtBR,
    ...todayPtBR,
  },
  'es-ES': {
    ...esES,
    ...authEsES,
    ...accountEsES,
    ...gamificationEsES,
    ...ratingEsES,
    ...todayEsES,
  },
  'fr-FR': {
    ...frFR,
    ...authFrFR,
    ...accountFrFR,
    ...gamificationFrFR,
    ...ratingFrFR,
    ...todayFrFR,
  },
  'de-DE': {
    ...deDE,
    ...authDeDE,
    ...accountDeDE,
    ...gamificationDeDE,
    ...ratingDeDE,
    ...todayDeDE,
  },
  'it-IT': {
    ...itIT,
    ...authItIT,
    ...accountItIT,
    ...gamificationItIT,
    ...ratingItIT,
    ...todayItIT,
  },
};

function humanizeKey(key: string): string {
  const words = key
    .replace(/^housegains\./, '')
    .replace(/[._-]+/g, ' ')
    .trim();
  return words.length > 0 ? `${words[0].toUpperCase()}${words.slice(1)}` : key;
}

function usesSingularCount(locale: HouseGainsLocale, count: string | number): boolean {
  if (typeof count === 'string' && count.trim() === '') return false;
  const magnitude = Math.abs(Number(count));
  return magnitude === 1 || (magnitude === 0 && (locale === 'pt-BR' || locale === 'fr-FR'));
}

function selectCountTemplate(
  dictionary: HouseGainsTranslationDictionary,
  key: string,
  singular: boolean,
): string | undefined {
  // Both celebration keys are still used by callers.
  const contributor = 'housegains.screens.celebration.contributor';
  if (key === contributor || key === `${contributor}s`) {
    return dictionary[singular ? contributor : `${contributor}s`];
  }

  // Older streak callers pass a suffix. Re-select the form for the active locale.
  const base = key.replace(/(?:One|Other)$/, '');
  const one = dictionary[`${base}One`];
  const other = dictionary[`${base}Other`];
  if (one !== undefined && other !== undefined) {
    return singular ? one : other;
  }

  return (singular ? dictionary[`${key}One`] : undefined) ?? dictionary[key];
}

export function translateHouseGains(
  locale: HouseGainsLocale,
  key: string,
  params?: Record<string, string | number>,
): string {
  const localized = HOUSEGAINS_DICTIONARIES[locale];
  const templateLocale =
    localized?.[key] === undefined && localized?.[`${key}Other`] === undefined ? 'en-US' : locale;
  const dictionary = HOUSEGAINS_DICTIONARIES[templateLocale];
  const count =
    key === 'housegains.screens.choreDetail.progress' ||
    key === 'housegains.screens.dashboard.doneCount'
      ? (params?.total ?? params?.count)
      : params?.count;
  const template =
    (count === undefined
      ? dictionary[key]
      : selectCountTemplate(dictionary, key, usesSingularCount(templateLocale, count))) ??
    humanizeKey(key);
  if (!params) return template;
  return Object.entries(params).reduce(
    (result, [name, value]) => result.replaceAll(`{${name}}`, String(value)),
    template,
  );
}

export { enUS as houseGainsEnUS } from './en-US';
export { ptBR as houseGainsPtBR } from './pt-BR';
export { esES as houseGainsEsES } from './es-ES';

export { frFR as houseGainsFrFR, deDE as houseGainsDeDE, itIT as houseGainsItIT };
