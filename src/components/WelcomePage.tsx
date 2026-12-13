import React from 'react';
import { Mic, MicOff, ArrowRight, Globe } from 'lucide-react';
import { LanguageCode } from '../types';
import { LANGUAGES, t } from '../i18n/translations';
import { FarmAssistLogo } from './Logo';

interface WelcomePageProps {
  language: LanguageCode;
  voiceEnabled: boolean;
  onLanguageChange: (lang: LanguageCode) => void;
  onVoiceToggle: (enabled: boolean) => void;
  onContinue: () => void;
}

export const WelcomePage: React.FC<WelcomePageProps> = ({
  language,
  voiceEnabled,
  onLanguageChange,
  onVoiceToggle,
  onContinue,
}) => {
  return (
    <div className="min-h-screen bg-white text-neutral-950 flex flex-col items-center justify-center px-4 py-10">
      <div className="w-full max-w-md border border-neutral-200 rounded-2xl bg-white shadow-sm p-8 sm:p-10 transition-all">
        <div className="flex flex-col items-center text-center">
          <FarmAssistLogo size={64} />
          <p className="mt-4 text-xs uppercase tracking-[0.2em] text-neutral-500 font-medium">
            {t(language, 'brandName')}
          </p>
          <h1 className="mt-2 text-2xl sm:text-3xl font-semibold tracking-tight text-neutral-950">
            {t(language, 'welcomeTitle')}
          </h1>
          <p className="mt-2 text-sm sm:text-base text-neutral-600">
            {t(language, 'welcomeSubtitle')}
          </p>
        </div>

        <div className="mt-8 space-y-6">
          {/* Language selection dropdown */}
          <div>
            <label
              htmlFor="welcome-language-select"
              className="flex items-center gap-2 text-sm font-medium text-neutral-900 mb-2"
            >
              <Globe className="w-4 h-4 text-neutral-600" />
              {t(language, 'selectLanguage')}
            </label>
            <select
              id="welcome-language-select"
              value={language}
              onChange={(e) => onLanguageChange(e.target.value as LanguageCode)}
              className="w-full rounded-xl border border-neutral-300 bg-white px-4 py-3 text-sm font-medium text-neutral-900 focus:outline-none focus:ring-2 focus:ring-neutral-950 transition"
            >
              {LANGUAGES.map((lang, idx) => (
                <option key={lang.code} value={lang.code}>
                  {idx + 1}. {lang.name} ({lang.nativeName})
                </option>
              ))}
            </select>
          </div>

          {/* Voice Assistant ON/OFF toggle */}
          <div className="rounded-xl border border-neutral-200 bg-neutral-50/70 p-4">
            <div className="flex items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <div
                  className={`w-10 h-10 rounded-full flex items-center justify-center transition ${
                    voiceEnabled ? 'bg-green-600 text-white' : 'bg-neutral-200 text-neutral-600'
                  }`}
                >
                  {voiceEnabled ? <Mic className="w-5 h-5" /> : <MicOff className="w-5 h-5" />}
                </div>
                <div>
                  <p className="text-sm font-medium text-neutral-900">
                    {t(language, 'voiceAssistant')}
                  </p>
                  <p className="text-xs text-neutral-500">
                    {voiceEnabled ? t(language, 'voiceOn') : t(language, 'voiceOff')}
                  </p>
                </div>
              </div>

              <button
                type="button"
                role="switch"
                aria-checked={voiceEnabled}
                aria-label={t(language, 'voiceAssistant')}
                onClick={() => onVoiceToggle(!voiceEnabled)}
                className={`relative inline-flex h-7 w-14 shrink-0 cursor-pointer items-center rounded-full border transition-colors ${
                  voiceEnabled
                    ? 'bg-green-600 border-green-600'
                    : 'bg-neutral-300 border-neutral-300'
                }`}
              >
                <span
                  className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${
                    voiceEnabled ? 'translate-x-8' : 'translate-x-1'
                  }`}
                />
              </button>
            </div>
            {!voiceEnabled && (
              <p className="mt-2.5 text-xs text-neutral-500">
                {t(language, 'voiceDisabledNote')}
              </p>
            )}
          </div>

          {/* Prominent Continue button */}
          <button
            type="button"
            onClick={onContinue}
            className="w-full flex items-center justify-center gap-2 rounded-xl bg-neutral-950 hover:bg-neutral-800 text-white font-medium py-3.5 px-6 text-base shadow-sm transition cursor-pointer"
          >
            <span>{t(language, 'continueBtn')}</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
};
