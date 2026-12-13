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
  X,
} from 'lucide-react';
import { LanguageCode, PageId } from '../types';
import { LANGUAGES, t } from '../i18n/translations';
import { voiceAssistant, VoiceReaderState } from '../utils/voiceAssistant';

interface VoiceReaderWidgetProps {
  activePage: PageId;
  language: LanguageCode;
  voiceEnabled: boolean;
  onLanguageChange: (lang: LanguageCode) => void;
  onVoiceToggle: (enabled: boolean) => void;
}

export const VoiceReaderWidget: React.FC<VoiceReaderWidgetProps> = ({
  activePage,
  language,
  voiceEnabled,
  onLanguageChange,
  onVoiceToggle,
}) => {
  const [open, setOpen] = useState(false);
  const [state, setState] = useState<VoiceReaderState | null>(null);

  useEffect(() => {
    const unsub = voiceAssistant.subscribe(setState);
    return unsub;
  }, []);

  useEffect(() => {
    voiceAssistant.setConfig({ language, voiceEnabled, activePage });
  }, [language, voiceEnabled, activePage]);

  useEffect(() => {
    voiceAssistant.attachDomObserver();
    return () => voiceAssistant.detachDomObserver();
  }, [activePage]);

  // Global keyboard shortcuts: Alt+R (Read), Alt+P (Pause/Resume), Alt+S (Stop), Alt+N (Next), Alt+B (Repeat)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!e.altKey) return;
      const key = e.key.toLowerCase();
      if (key === 'r') {
        e.preventDefault();
        setOpen(true);
        if (!voiceEnabled) onVoiceToggle(true);
        voiceAssistant.startReading(0);
      } else if (key === 'p') {
        e.preventDefault();
        if (state?.status === 'reading') voiceAssistant.pauseReading();
        else if (state?.status === 'paused') voiceAssistant.resumeReading();
      } else if (key === 's') {
        e.preventDefault();
        voiceAssistant.stopReading();
      } else if (key === 'n') {
        e.preventDefault();
        voiceAssistant.readNextSection();
      } else if (key === 'b') {
        e.preventDefault();
        voiceAssistant.repeatPrevious();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [voiceEnabled, state?.status, onVoiceToggle]);

  if (!state) return null;

  return (
    <div data-voice-ui="true" className="fixed bottom-5 right-5 z-50 flex flex-col items-end gap-3">
      {/* On-Screen Accessibility & Website Reading Control Panel (NOT a chat UI) */}
      {open && (
        <div
          role="region"
          aria-label={t(language, 'voiceWidgetTitle')}
          className="w-80 sm:w-96 rounded-2xl border border-slate-300 bg-white text-slate-950 shadow-2xl p-4 space-y-3.5"
        >
          <div className="flex items-center justify-between border-b border-slate-200 pb-2.5">
            <div className="flex items-center gap-2">
              <Volume2 className="w-4 h-4 text-green-600" />
              <span className="text-sm font-bold text-[#0F2440]">{t(language, 'voiceWidgetTitle')}</span>
            </div>
            <button
              type="button"
              aria-label={t(language, 'closeBtn')}
              onClick={() => setOpen(false)}
              className="p-1 rounded-lg hover:bg-slate-100 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Live aria-live status */}
          <div
            aria-live="polite"
            className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-700"
          >
            <p className="font-semibold text-slate-900">{state.statusMessage}</p>
            {state.currentText && (
              <p className="mt-1 text-slate-600 line-clamp-2">"{state.currentText}"</p>
            )}
          </div>

          {/* Fixed Playback Controls */}
          <div className="grid grid-cols-3 gap-2 text-xs font-medium">
            <button
              type="button"
              onClick={() => {
                if (!voiceEnabled) onVoiceToggle(true);
                setTimeout(() => voiceAssistant.startReading(0), 50);
              }}
              className="inline-flex items-center justify-center gap-1 rounded-lg bg-[#162D4C] hover:bg-[#0D1E35] text-white py-2 px-2.5 cursor-pointer"
            >
              <Play className="w-3.5 h-3.5" />
              <span>{t(language, 'voiceStart')}</span>
            </button>

            {state.status === 'paused' ? (
              <button
                type="button"
                onClick={() => voiceAssistant.resumeReading()}
                className="inline-flex items-center justify-center gap-1 rounded-lg border border-slate-300 hover:bg-slate-100 py-2 px-2.5 cursor-pointer"
              >
                <Play className="w-3.5 h-3.5 text-green-600" />
                <span>{t(language, 'voiceResume')}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => voiceAssistant.pauseReading()}
                disabled={state.status !== 'reading'}
                className="inline-flex items-center justify-center gap-1 rounded-lg border border-slate-300 hover:bg-slate-100 disabled:opacity-40 py-2 px-2.5 cursor-pointer"
              >
                <Pause className="w-3.5 h-3.5" />
                <span>{t(language, 'voicePause')}</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => voiceAssistant.stopReading()}
              className="inline-flex items-center justify-center gap-1 rounded-lg border border-slate-300 hover:bg-slate-100 py-2 px-2.5 cursor-pointer"
            >
              <Square className="w-3.5 h-3.5" />
              <span>{t(language, 'voiceStop')}</span>
            </button>

            <button
              type="button"
              onClick={() => voiceAssistant.readNextSection()}
              className="inline-flex items-center justify-center gap-1 rounded-lg border border-slate-300 hover:bg-slate-100 py-2 px-2.5 cursor-pointer"
            >
              <SkipForward className="w-3.5 h-3.5" />
              <span>{t(language, 'voiceNext')}</span>
            </button>

            <button
              type="button"
              onClick={() => voiceAssistant.repeatPrevious()}
              className="inline-flex items-center justify-center gap-1 rounded-lg border border-slate-300 hover:bg-slate-100 py-2 px-2.5 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>{t(language, 'voiceRepeat')}</span>
            </button>

            <button
              type="button"
              onClick={() => voiceAssistant.startCommandMic()}
              className={`inline-flex items-center justify-center gap-1 rounded-lg border py-2 px-2.5 cursor-pointer ${
                state.micListening
                  ? 'border-green-600 bg-green-600 text-white'
                  : 'border-slate-300 hover:bg-slate-100'
              }`}
              title={t(language, 'voiceSupportedCmdsBody')}
            >
              {state.micListening ? <Mic className="w-3.5 h-3.5" /> : <MicOff className="w-3.5 h-3.5" />}
              <span>{state.micListening ? t(language, 'voiceListening') : t(language, 'voiceCmdMic')}</span>
            </button>
          </div>

          {state.micError && (
            <p className="text-[11px] text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1.5">
              {state.micError}
            </p>
          )}

          {/* Speed & Language & Auto-Read */}
          <div className="space-y-2.5 border-t border-slate-200 pt-2.5 text-xs">
            <div className="flex items-center justify-between gap-3">
              <label htmlFor="voice-speed-slider" className="font-medium text-slate-700">
                {t(language, 'voiceSpeedLabel')} ({state.speed.toFixed(1)}x)
              </label>
              <input
                id="voice-speed-slider"
                type="range"
                min="0.5"
                max="2"
                step="0.1"
                value={state.speed}
                onChange={(e) => voiceAssistant.setSpeed(Number(e.target.value))}
                className="w-40 accent-[#162D4C]"
              />
            </div>

            <div className="flex items-center justify-between gap-2">
              <label htmlFor="voice-lang-select" className="font-medium text-slate-700">
                {t(language, 'voiceLangLabel')}
              </label>
              <select
                id="voice-lang-select"
                value={language}
                onChange={(e) => onLanguageChange(e.target.value as LanguageCode)}
                className="rounded-lg border border-slate-300 px-2.5 py-1 text-xs bg-white"
              >
                {LANGUAGES.map((l) => (
                  <option key={l.code} value={l.code}>
                    {l.name} ({l.nativeName})
                  </option>
                ))}
              </select>
            </div>

            <label className="flex items-center justify-between gap-2 cursor-pointer">
              <span className="font-medium text-slate-700">{t(language, 'voiceAutoReadLabel')}</span>
              <input
                type="checkbox"
                checked={state.autoReadOnNavigate}
                onChange={(e) => voiceAssistant.setAutoReadOnNavigate(e.target.checked)}
                className="h-4 w-4 accent-[#162D4C]"
              />
            </label>

            <p className="text-[10px] text-slate-400">
              {t(language, 'voiceShortcutsHint')}
            </p>
          </div>
        </div>
      )}

      {/* Floating Speaker / Microphone Button on Every Page */}
      <button
        type="button"
        onClick={() => {
          const nextOpen = !open;
          setOpen(nextOpen);
          if (nextOpen && voiceEnabled && state.status === 'idle') {
            voiceAssistant.startReading(0);
          }
        }}
        aria-label={t(language, 'voiceWidgetTitle')}
        className={`inline-flex items-center gap-2 rounded-full shadow-lg border px-4 py-3 text-sm font-semibold transition cursor-pointer ${
          state.status === 'reading'
            ? 'bg-green-600 border-green-700 text-white'
            : 'bg-[#162D4C] hover:bg-[#0D1E35] border-[#162D4C] text-white'
        }`}
      >
        <Volume2 className="w-5 h-5" />
        <Mic className="w-4 h-4 opacity-90" />
        <span className="hidden sm:inline">
          {state.status === 'reading' ? t(language, 'voiceReadingBtn') : t(language, 'voiceWidgetBtn')}
        </span>
      </button>
    </div>
  );
};
