import React, { useState } from 'react';
import {
  Mic,
  MicOff,
  Search,
  User,
  Settings,
  Menu,
  X,
  ChevronDown,
} from 'lucide-react';
import { LanguageCode, PageId } from '../types';
import { t } from '../i18n/translations';
import { FarmAssistLogo } from './Logo';

interface NavbarProps {
  activePage: PageId;
  language: LanguageCode;
  voiceEnabled: boolean;
  onNavigate: (page: PageId) => void;
  onSearchSubmit: (query: string) => void;
  onVoiceToggle: (enabled: boolean) => void;
}

export const Navbar: React.FC<NavbarProps> = ({
  activePage,
  language,
  voiceEnabled,
  onNavigate,
  onSearchSubmit,
  onVoiceToggle,
}) => {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [searchInput, setSearchInput] = useState('');

  const primaryNav: Array<{ id: PageId; label: string }> = [
    { id: 'home', label: t(language, 'navHome') },
    { id: 'weather', label: t(language, 'navWeather') },
    { id: 'crop-adviser', label: t(language, 'navCropAdviser') },
    { id: 'crop-disease', label: t(language, 'navCropDisease') },
    { id: 'crop-yield', label: t(language, 'navCropYield') },
  ];

  const secondaryNav: Array<{ id: PageId; label: string }> = [
    { id: 'soil-analysis', label: t(language, 'navSoilAnalysis') },
    { id: 'cost-estimation', label: t(language, 'navCostEstimation') },
    { id: 'pest-management', label: t(language, 'navPestManagement') },
    { id: 'voice-assistant', label: t(language, 'navVoiceAssistant') },
    { id: 'history', label: t(language, 'navHistory') },
    { id: 'profile', label: t(language, 'navProfile') },
    { id: 'settings', label: t(language, 'navSettings') },
  ];

  const go = (page: PageId) => {
    onNavigate(page);
    setMobileOpen(false);
    setMoreOpen(false);
  };

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    onSearchSubmit(searchInput.trim());
    setMobileOpen(false);
  };

  return (
    <header className="sticky top-0 z-40 bg-white border-b border-slate-200">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
        {/* Left: Farm-Assist Logo */}
        <button
          type="button"
          onClick={() => go('home')}
          className="flex items-center gap-2.5 text-left cursor-pointer shrink-0"
        >
          <FarmAssistLogo size={34} />
          <span className="text-lg font-bold tracking-tight text-slate-950">
            {t(language, 'brandName')}
          </span>
        </button>

        {/* Center: Clean 5 Primary Navigation Links */}
        <nav className="hidden lg:flex items-center gap-1" aria-label="Primary Navigation">
          {primaryNav.map((item) => {
            const active = activePage === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => go(item.id)}
                className={`px-3.5 py-2 rounded-lg text-sm font-medium transition cursor-pointer whitespace-nowrap ${
                  active
                    ? 'text-[#162D4C] bg-slate-100 font-semibold'
                    : 'text-slate-700 hover:text-slate-950 hover:bg-slate-50'
                }`}
              >
                {item.label}
              </button>
            );
          })}

          {/* Subtle More Modules Dropdown */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setMoreOpen((v) => !v)}
              className={`inline-flex items-center gap-1 px-3 py-2 rounded-lg text-sm font-medium transition cursor-pointer ${
                secondaryNav.some((s) => s.id === activePage)
                  ? 'text-[#162D4C] bg-slate-100 font-semibold'
                  : 'text-slate-600 hover:text-slate-950 hover:bg-slate-50'
              }`}
            >
              <span>{t(language, 'moreMenu')}</span>
              <ChevronDown className="w-3.5 h-3.5" />
            </button>
            {moreOpen && (
              <div className="absolute right-0 mt-2 w-52 rounded-xl border border-slate-200 bg-white shadow-lg py-1.5 z-50">
                {secondaryNav.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => go(item.id)}
                    className={`w-full text-left px-4 py-2 text-sm transition cursor-pointer ${
                      activePage === item.id
                        ? 'bg-slate-100 text-[#162D4C] font-semibold'
                        : 'text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            )}
          </div>
        </nav>

        {/* Right: Search Bar + Voice Toggle + Profile/Settings */}
        <div className="flex items-center gap-2">
          <form onSubmit={handleSearch} className="hidden md:flex items-center relative">
            <input
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder={t(language, 'searchPlaceholderShort')}
              aria-label={t(language, 'navSearch')}
              className="w-44 lg:w-52 rounded-lg border border-slate-300 bg-slate-50/60 pl-3 pr-9 py-1.5 text-sm text-slate-900 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#162D4C]"
            />
            <button
              type="submit"
              aria-label={t(language, 'navSearch')}
              className="absolute right-2.5 text-slate-500 hover:text-slate-900 cursor-pointer"
            >
              <Search className="w-4 h-4" />
            </button>
          </form>

          <button
            type="button"
            onClick={() => onVoiceToggle(!voiceEnabled)}
            title={`${t(language, 'voiceAssistant')}: ${voiceEnabled ? t(language, 'voiceOn') : t(language, 'voiceOff')}`}
            className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-xs font-medium transition cursor-pointer ${
              voiceEnabled
                ? 'border-green-600 bg-green-50 text-green-800'
                : 'border-slate-200 bg-slate-50 text-slate-500'
            }`}
          >
            {voiceEnabled ? <Mic className="w-3.5 h-3.5 text-green-600" /> : <MicOff className="w-3.5 h-3.5" />}
            <span className="hidden xl:inline">
              {voiceEnabled ? t(language, 'voiceOn') : t(language, 'voiceOff')}
            </span>
          </button>

          <button
            type="button"
            onClick={() => go('profile')}
            aria-label={t(language, 'navProfile')}
            className={`hidden sm:inline-flex p-2 rounded-lg border transition cursor-pointer ${
              activePage === 'profile'
                ? 'bg-[#162D4C] text-white border-[#162D4C]'
                : 'border-slate-200 text-slate-700 hover:bg-slate-50'
            }`}
          >
            <User className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => go('settings')}
            aria-label={t(language, 'navSettings')}
            className={`hidden sm:inline-flex p-2 rounded-lg border transition cursor-pointer ${
              activePage === 'settings'
                ? 'bg-[#162D4C] text-white border-[#162D4C]'
                : 'border-slate-200 text-slate-700 hover:bg-slate-50'
            }`}
          >
            <Settings className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => setMobileOpen((v) => !v)}
            aria-label="Toggle Menu"
            className="lg:hidden p-2 rounded-lg border border-slate-200 text-slate-800 hover:bg-slate-50 cursor-pointer"
          >
            {mobileOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="lg:hidden border-t border-slate-200 bg-white px-4 py-3 space-y-2">
          <form onSubmit={handleSearch} className="flex items-center gap-2 pb-2">
            <input
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder={t(language, 'searchPlaceholderShort')}
              className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <button
              type="submit"
              className="rounded-lg bg-[#162D4C] text-white px-3.5 py-2 text-sm font-medium cursor-pointer"
            >
              <Search className="w-4 h-4" />
            </button>
          </form>
          {[...primaryNav, ...secondaryNav].map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => go(item.id)}
              className={`w-full text-left px-3 py-2 rounded-lg text-sm font-medium transition cursor-pointer ${
                activePage === item.id
                  ? 'bg-[#162D4C] text-white'
                  : 'text-slate-700 hover:bg-slate-100'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      )}
    </header>
  );
};
