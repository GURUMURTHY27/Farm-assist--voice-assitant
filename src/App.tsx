import React, { useEffect, useState } from 'react';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import { LanguageCode, LocationInfo, PageId, UserPreferences, WeatherForecast } from './types';
import { api } from './utils/api';
import { t } from './i18n/translations';
import { WelcomePage } from './components/WelcomePage';
import { Navbar } from './components/Navbar';
import { HomePage } from './components/HomePage';
import { WeatherModule } from './components/modules/WeatherModule';
import { CropAdviserModule } from './components/modules/CropAdviserModule';
import { CropDiseaseModule } from './components/modules/CropDiseaseModule';
import { CropYieldModule } from './components/modules/CropYieldModule';
import { SoilAnalysisModule } from './components/modules/SoilAnalysisModule';
import { CostEstimationModule } from './components/modules/CostEstimationModule';
import { PestManagementModule } from './components/modules/PestManagementModule';
import { VoiceAssistantModule } from './components/modules/VoiceAssistantModule';
import { VoiceReaderWidget } from './components/VoiceReaderWidget';
import {
  SearchPage,
  ProfilePage,
  HistoryPage,
  SettingsPage,
} from './components/modules/SearchProfileHistorySettings';

const PREFS_KEY = 'farm_assist_preferences_v1';
const LOCATION_KEY = 'farm_assist_location_v1';

const DEFAULT_PREFS: UserPreferences = {
  hasCompletedWelcome: false,
  language: 'en',
  voiceEnabled: true,
  tempUnit: 'C',
};

const DEFAULT_LOCATION: LocationInfo = {
  pincode: '560048',
  area: 'Mahadevapura',
  district: 'Bengaluru',
  state: 'Karnataka',
  fullLabel: 'Mahadevapura, Bengaluru, Karnataka',
  latitude: 12.9901,
  longitude: 77.7119,
};

function loadPrefs(): UserPreferences {
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    if (raw) return { ...DEFAULT_PREFS, ...JSON.parse(raw) };
  } catch {
    // ignore
  }
  return DEFAULT_PREFS;
}

function loadLocation(): LocationInfo {
  try {
    const raw = localStorage.getItem(LOCATION_KEY);
    if (raw) return { ...DEFAULT_LOCATION, ...JSON.parse(raw) };
  } catch {
    // ignore
  }
  return DEFAULT_LOCATION;
}

const VALID_PAGES: PageId[] = [
  'home',
  'weather',
  'crop-adviser',
  'crop-disease',
  'crop-yield',
  'soil-analysis',
  'cost-estimation',
  'pest-management',
  'voice-assistant',
  'search',
  'profile',
  'history',
  'settings',
  'about',
];

function getInitialPageFromUrl(): PageId {
  if (typeof window === 'undefined') return 'home';
  const rawHash = window.location.hash.replace(/^#/, '') as PageId;
  return VALID_PAGES.includes(rawHash) ? rawHash : 'home';
}

export function App() {
  const [prefs, setPrefs] = useState<UserPreferences>(loadPrefs);
  const [activePage, setActivePage] = useState<PageId>(getInitialPageFromUrl);
  const [historyState, setHistoryState] = useState<{ stack: PageId[]; index: number }>(() => {
    const initial = getInitialPageFromUrl();
    return { stack: [initial], index: 0 };
  });
  const [location, setLocation] = useState<LocationInfo>(loadLocation);
  const [weather, setWeather] = useState<WeatherForecast | null>(null);
  const [searchQuery, setSearchQuery] = useState('');

  // Keep <html lang="..."> synchronized with user's selected language
  useEffect(() => {
    document.documentElement.lang = prefs.language;
  }, [prefs.language]);

  // Synchronize SPA navigation with real browser history (pushState / popstate)
  useEffect(() => {
    const initialPage = getInitialPageFromUrl();
    const existingState = window.history.state as { page?: PageId; idx?: number } | null;
    if (!existingState || !existingState.page) {
      window.history.replaceState({ page: initialPage, idx: 0 }, '', `#${initialPage}`);
    }

    const onPopState = (event: PopStateEvent) => {
      const state = event.state as { page?: PageId; idx?: number } | null;
      const hashPage = getInitialPageFromUrl();
      const targetPage = state?.page && VALID_PAGES.includes(state.page) ? state.page : hashPage;

      setActivePage(targetPage);
      setHistoryState((prev) => {
        if (typeof state?.idx === 'number' && state.idx >= 0 && state.idx < prev.stack.length) {
          return { ...prev, index: state.idx };
        }
        // Fallback if browser history moved past tracked indices
        const foundIdx = prev.stack.lastIndexOf(targetPage);
        if (foundIdx >= 0) {
          return { ...prev, index: foundIdx };
        }
        const nextStack = [...prev.stack, targetPage];
        return { stack: nextStack, index: nextStack.length - 1 };
      });
      window.scrollTo({ top: 0, behavior: 'smooth' });
    };

    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const persistPrefs = (next: UserPreferences) => {
    setPrefs(next);
    localStorage.setItem(PREFS_KEY, JSON.stringify(next));
    api.updateProfile({ language: next.language, voice_enabled: next.voiceEnabled }).catch(() => {});
  };

  const handleLanguageChange = (language: LanguageCode) => {
    persistPrefs({ ...prefs, language });
  };

  const handleVoiceToggle = (voiceEnabled: boolean) => {
    if (!voiceEnabled && typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    persistPrefs({ ...prefs, voiceEnabled });
  };

  const handleTempUnitChange = (tempUnit: 'C' | 'F') => {
    persistPrefs({ ...prefs, tempUnit });
  };

  const handleContinueFromWelcome = () => {
    persistPrefs({ ...prefs, hasCompletedWelcome: true });
    setActivePage('home');
    setHistoryState({ stack: ['home'], index: 0 });
    window.history.replaceState({ page: 'home', idx: 0 }, '', '#home');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleLocationChange = (loc: LocationInfo) => {
    setLocation(loc);
    localStorage.setItem(LOCATION_KEY, JSON.stringify(loc));
    api
      .getWeather({ lat: loc.latitude, lon: loc.longitude, name: loc.fullLabel })
      .then((w) => setWeather(w))
      .catch(() => {});
  };

  useEffect(() => {
    const fetchCurrentWeather = () => {
      api
        .getWeather({
          lat: location.latitude,
          lon: location.longitude,
          name: location.fullLabel,
        })
        .then((w) => setWeather(w))
        .catch(() => {});
    };
    fetchCurrentWeather();
    const timer = setInterval(fetchCurrentWeather, 20 * 60 * 1000); // Auto-refresh every 20 minutes
    return () => clearInterval(timer);
  }, [location.latitude, location.longitude, location.fullLabel]);

  const navigate = (page: PageId) => {
    if (page !== activePage) {
      const trimmed = historyState.stack.slice(0, historyState.index + 1);
      const nextIdx = trimmed.length;
      window.history.pushState({ page, idx: nextIdx }, '', `#${page}`);
      setHistoryState({ stack: [...trimmed, page], index: nextIdx });
    }
    setActivePage(page);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const canGoBack = historyState.index > 0;
  const canGoForward = historyState.index < historyState.stack.length - 1;

  // PAGE 1 – Welcome & Preferences
  if (!prefs.hasCompletedWelcome) {
    return (
      <WelcomePage
        language={prefs.language}
        voiceEnabled={prefs.voiceEnabled}
        onLanguageChange={handleLanguageChange}
        onVoiceToggle={handleVoiceToggle}
        onContinue={handleContinueFromWelcome}
      />
    );
  }

  // PAGE 2 & ALL FARMING MODULES
  return (
    <div className="min-h-screen flex flex-col bg-white text-neutral-950">
      <Navbar
        activePage={activePage}
        language={prefs.language}
        voiceEnabled={prefs.voiceEnabled}
        onNavigate={navigate}
        onSearchSubmit={(q) => {
          setSearchQuery(q);
          navigate('search');
        }}
        onVoiceToggle={handleVoiceToggle}
      />

      <main className="flex-1">
        {activePage === 'home' && (
          <HomePage
            language={prefs.language}
            location={location}
            weather={weather}
            tempUnit={prefs.tempUnit}
            onLocationChange={handleLocationChange}
            onNavigate={navigate}
          />
        )}

        {activePage === 'weather' && (
          <WeatherModule
            language={prefs.language}
            location={location}
            weather={weather}
            tempUnit={prefs.tempUnit}
            onTempUnitChange={handleTempUnitChange}
            onWeatherLoaded={(w, loc) => {
              setWeather(w);
              if (loc) {
                setLocation(loc);
                localStorage.setItem(LOCATION_KEY, JSON.stringify(loc));
              }
            }}
          />
        )}

        {activePage === 'crop-adviser' && (
          <CropAdviserModule
            language={prefs.language}
            location={location}
            weather={weather}
            onLocationChange={handleLocationChange}
          />
        )}

        {activePage === 'crop-disease' && (
          <CropDiseaseModule
            language={prefs.language}
            location={location}
            weather={weather}
            tempUnit={prefs.tempUnit}
            onNavigate={navigate}
          />
        )}

        {activePage === 'crop-yield' && (
          <CropYieldModule
            language={prefs.language}
            location={location}
            weather={weather}
            onLocationChange={handleLocationChange}
          />
        )}

        {activePage === 'soil-analysis' && (
          <SoilAnalysisModule language={prefs.language} location={location} />
        )}

        {activePage === 'cost-estimation' && <CostEstimationModule language={prefs.language} />}

        {activePage === 'pest-management' && (
          <PestManagementModule language={prefs.language} weather={weather} />
        )}

        {activePage === 'voice-assistant' && (
          <VoiceAssistantModule
            language={prefs.language}
            voiceEnabled={prefs.voiceEnabled}
            onLanguageChange={handleLanguageChange}
            onVoiceToggle={handleVoiceToggle}
          />
        )}

        {activePage === 'search' && (
          <SearchPage language={prefs.language} initialQuery={searchQuery} onNavigate={navigate} />
        )}

        {activePage === 'profile' && <ProfilePage language={prefs.language} />}

        {activePage === 'history' && <HistoryPage language={prefs.language} />}

        {activePage === 'settings' && (
          <SettingsPage
            language={prefs.language}
            voiceEnabled={prefs.voiceEnabled}
            tempUnit={prefs.tempUnit}
            onLanguageChange={handleLanguageChange}
            onVoiceToggle={handleVoiceToggle}
            onTempUnitChange={handleTempUnitChange}
            onReopenWelcome={() => persistPrefs({ ...prefs, hasCompletedWelcome: false })}
          />
        )}
      </main>

      {/* Bottom BACK & FORWARD Browser History Navigation Bar */}
      <nav
        aria-label="Page history navigation"
        className="border-t border-slate-200 bg-slate-50/90 backdrop-blur-sm py-3 px-4 sm:px-6 lg:px-8 pb-20 sm:pb-4"
      >
        <div className="max-w-7xl mx-auto flex items-center justify-between gap-3 sm:pr-52">
          <button
            type="button"
            disabled={!canGoBack}
            onClick={() => window.history.back()}
            aria-label={t(prefs.language, 'backAriaLabel')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold border transition ${
              canGoBack
                ? 'bg-white border-slate-300 text-slate-900 hover:bg-slate-100 hover:border-slate-400 shadow-xs cursor-pointer'
                : 'bg-slate-100 border-slate-200 text-slate-400 cursor-not-allowed opacity-60'
            }`}
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            <span>{t(prefs.language, 'backBtn')}</span>
          </button>

          <button
            type="button"
            disabled={!canGoForward}
            onClick={() => window.history.forward()}
            aria-label={t(prefs.language, 'forwardAriaLabel')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold border transition ${
              canGoForward
                ? 'bg-white border-slate-300 text-slate-900 hover:bg-slate-100 hover:border-slate-400 shadow-xs cursor-pointer'
                : 'bg-slate-100 border-slate-200 text-slate-400 cursor-not-allowed opacity-60'
            }`}
          >
            <span>{t(prefs.language, 'forwardBtn')}</span>
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      </nav>

      {/* Floating Voice Website Reader & Navigation Guide on every page */}
      <VoiceReaderWidget
        activePage={activePage}
        language={prefs.language}
        voiceEnabled={prefs.voiceEnabled}
        onLanguageChange={handleLanguageChange}
        onVoiceToggle={handleVoiceToggle}
      />
    </div>
  );
}

export default App;
