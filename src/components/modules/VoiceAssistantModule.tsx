import React, { useEffect, useState } from 'react';
import {
  Volume2,
  Play,
  Pause,
  Square,
  SkipForward,
  RotateCcw,
  Mic,
  MicOff,
  Globe,
} from 'lucide-react';
import { LanguageCode } from '../../types';
import { LANGUAGES, t } from '../../i18n/translations';
import { voiceAssistant, VoiceReaderState } from '../../utils/voiceAssistant';

interface VoiceAssistantModuleProps {
  language: LanguageCode;
  voiceEnabled: boolean;
  onLanguageChange: (lang: LanguageCode) => void;
  onVoiceToggle: (enabled: boolean) => void;
}

export const VoiceAssistantModule: React.FC<VoiceAssistantModuleProps> = ({
  language,
  voiceEnabled,
  onLanguageChange,
  onVoiceToggle,
}) => {
  const [state, setState] = useState<VoiceReaderState | null>(null);

  useEffect(() => {
    return voiceAssistant.subscribe(setState);
  }, []);

  if (!state) return null;

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 pb-6">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-950">
            {t(language, 'voiceConsoleTitle')}
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            {t(language, 'voiceConsoleDesc')}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-2">
            <Globe className="w-4 h-4 text-slate-600" />
            <select
              value={language}
              onChange={(e) => onLanguageChange(e.target.value as LanguageCode)}
              className="text-xs font-medium bg-transparent focus:outline-none"
            >
              {LANGUAGES.map((l) => (
                <option key={l.code} value={l.code}>
                  {l.name} ({l.nativeName})
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            onClick={() => onVoiceToggle(!voiceEnabled)}
            className={`inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-medium cursor-pointer ${
              voiceEnabled
                ? 'border-green-600 bg-green-50 text-green-800'
                : 'border-slate-300 bg-slate-100 text-slate-600'
            }`}
          >
            {voiceEnabled ? <Volume2 className="w-4 h-4 text-green-600" /> : <MicOff className="w-4 h-4" />}
            <span>
              {t(language, 'voiceAssistant')}: {voiceEnabled ? t(language, 'voiceOn') : t(language, 'voiceOff')}
            </span>
          </button>
        </div>
      </div>

      <div data-voice-ui="true" className="rounded-2xl border border-slate-200 bg-white p-6 space-y-5 shadow-sm">
        <div aria-live="polite" className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-1">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            {t(language, 'voiceAssistant')}
          </p>
          <p className="text-sm font-semibold text-slate-950">{state.statusMessage}</p>
          {state.currentText && <p className="text-sm text-slate-700 mt-1">"{state.currentText}"</p>}
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-sm font-medium">
          <button
            type="button"
            onClick={() => {
              if (!voiceEnabled) onVoiceToggle(true);
              setTimeout(() => voiceAssistant.startReading(0), 50);
            }}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#162D4C] hover:bg-[#0D1E35] text-white py-3 px-4 cursor-pointer"
          >
            <Play className="w-4 h-4" />
            <span>{t(language, 'voiceStartFull')}</span>
          </button>

          {state.status === 'paused' ? (
            <button
              type="button"
              onClick={() => voiceAssistant.resumeReading()}
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-300 hover:bg-slate-100 py-3 px-4 cursor-pointer"
            >
              <Play className="w-4 h-4 text-green-600" />
              <span>{t(language, 'voiceResumeFull')}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => voiceAssistant.pauseReading()}
              disabled={state.status !== 'reading'}
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-300 hover:bg-slate-100 disabled:opacity-40 py-3 px-4 cursor-pointer"
            >
              <Pause className="w-4 h-4" />
              <span>{t(language, 'voicePauseFull')}</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => voiceAssistant.stopReading()}
            className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-300 hover:bg-slate-100 py-3 px-4 cursor-pointer"
          >
            <Square className="w-4 h-4" />
            <span>{t(language, 'voiceStopFull')}</span>
          </button>

          <button
            type="button"
            onClick={() => voiceAssistant.readNextSection()}
            className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-300 hover:bg-slate-100 py-3 px-4 cursor-pointer"
          >
            <SkipForward className="w-4 h-4" />
            <span>{t(language, 'voiceNextFull')}</span>
          </button>

          <button
            type="button"
            onClick={() => voiceAssistant.repeatPrevious()}
            className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-300 hover:bg-slate-100 py-3 px-4 cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
            <span>{t(language, 'voiceRepeatFull')}</span>
          </button>

          <button
            type="button"
            onClick={() => voiceAssistant.startCommandMic()}
            className={`inline-flex items-center justify-center gap-2 rounded-xl border py-3 px-4 cursor-pointer ${
              state.micListening
                ? 'border-green-600 bg-green-600 text-white'
                : 'border-slate-300 hover:bg-slate-100'
            }`}
          >
            {state.micListening ? <Mic className="w-4 h-4" /> : <MicOff className="w-4 h-4" />}
            <span>{state.micListening ? t(language, 'voiceListening') : t(language, 'voiceCmdMicFull')}</span>
          </button>
        </div>

        <div className="grid sm:grid-cols-2 gap-4 border-t border-slate-200 pt-4 text-sm">
          <div className="flex items-center justify-between gap-3">
            <label htmlFor="console-speed" className="font-medium text-slate-700">
              {t(language, 'voiceSpeedLabel')}: {state.speed.toFixed(1)}x
            </label>
            <input
              id="console-speed"
              type="range"
              min="0.5"
              max="2"
              step="0.1"
              value={state.speed}
              onChange={(e) => voiceAssistant.setSpeed(Number(e.target.value))}
              className="w-40 accent-[#162D4C]"
            />
          </div>
          <label className="flex items-center justify-between gap-3 cursor-pointer">
            <span className="font-medium text-slate-700">{t(language, 'voiceAutoReadLabel')}</span>
            <input
              type="checkbox"
              checked={state.autoReadOnNavigate}
              onChange={(e) => voiceAssistant.setAutoReadOnNavigate(e.target.checked)}
              className="h-4 w-4 accent-[#162D4C]"
            />
          </label>
        </div>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-slate-50 p-5 space-y-2 text-xs sm:text-sm text-slate-700">
        <p className="font-semibold text-slate-950">{t(language, 'voiceSupportedCmdsTitle')}</p>
        <p>{t(language, 'voiceSupportedCmdsBody')}</p>
        <p>{t(language, 'voiceShortcutsHint')}</p>
      </div>
    </div>
  );
};
