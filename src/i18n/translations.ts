import { LanguageCode } from '../types';
import { en, type TranslationDict, type TranslationKey } from './locales/en';
import { kn } from './locales/kn';
import { hi } from './locales/hi';
import { te } from './locales/te';
import { ta } from './locales/ta';
import { ml } from './locales/ml';

export { translateCrop, translateDisease, translateSoil } from './cropsAndDiseases';
export type { TranslationKey };

export const LANGUAGES: Array<{ code: LanguageCode; name: string; nativeName: string; speechLocale: string }> = [
  { code: 'en', name: 'English', nativeName: 'English', speechLocale: 'en-IN' },
  { code: 'kn', name: 'Kannada', nativeName: 'ಕನ್ನಡ', speechLocale: 'kn-IN' },
  { code: 'hi', name: 'Hindi', nativeName: 'हिन्दी', speechLocale: 'hi-IN' },
  { code: 'te', name: 'Telugu', nativeName: 'తెలుగు', speechLocale: 'te-IN' },
  { code: 'ta', name: 'Tamil', nativeName: 'தமிழ்', speechLocale: 'ta-IN' },
  { code: 'ml', name: 'Malayalam', nativeName: 'മലയാളം', speechLocale: 'ml-IN' },
];

const TRANSLATIONS: Record<LanguageCode, TranslationDict> = { en, kn, hi, te, ta, ml };

export function t(lang: LanguageCode, key: TranslationKey | string): string {
  const dict = TRANSLATIONS[lang] as Record<string, string> | undefined;
  const fallback = en as Record<string, string>;
  return dict?.[key] || fallback[key] || key;
}

export function getSpeechLocale(lang: LanguageCode): string {
  return LANGUAGES.find((l) => l.code === lang)?.speechLocale || 'en-IN';
}
