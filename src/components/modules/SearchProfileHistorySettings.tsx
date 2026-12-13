import React, { useEffect, useState } from 'react';
import {
  Search,
  User,
  History,
  Settings,
  Bookmark,
  Trash2,
  Download,
  Loader2,
  ArrowRight,
  RotateCcw,
} from 'lucide-react';
import { FarmerProfile, LanguageCode, PageId, PredictionRecord } from '../../types';
import { LANGUAGES, t, translateCrop, translateSoil } from '../../i18n/translations';
import { api } from '../../utils/api';
import { downloadPdfReport } from '../../utils/pdfExport';

/* ---------------- SEARCH PAGE ---------------- */
export const SearchPage: React.FC<{
  language: LanguageCode;
  initialQuery?: string;
  onNavigate: (page: PageId) => void;
}> = ({ language, initialQuery = '', onNavigate }) => {
  const [query, setQuery] = useState(initialQuery);
  const [results, setResults] = useState<any>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (initialQuery.trim()) {
      setQuery(initialQuery);
      setLoading(true);
      api
        .searchAll(initialQuery.trim())
        .then(setResults)
        .finally(() => setLoading(false));
    }
  }, [initialQuery]);

  const runSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!query.trim()) return;
    setLoading(true);
    try {
      const data = await api.searchAll(query.trim());
      setResults(data);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight">{t(language, 'navSearch')}</h1>

      <form onSubmit={runSearch} className="flex gap-2">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-neutral-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t(language, 'searchFullPlaceholder')}
            className="w-full rounded-xl border border-neutral-300 bg-white pl-10 pr-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-neutral-950"
          />
        </div>
        <button
          type="submit"
          disabled={loading}
          className="rounded-xl bg-neutral-950 text-white px-5 py-3 text-sm font-medium cursor-pointer"
        >
          {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : t(language, 'navSearch')}
        </button>
      </form>

      {results && (
        <div className="space-y-6">
          {results.modules.length > 0 && (
            <div className="space-y-2">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-neutral-500">{t(language, 'searchModulesHeading')}</h2>
              <div className="grid sm:grid-cols-2 gap-3">
                {results.modules.map((m: any) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => onNavigate(m.id as PageId)}
                    className="text-left rounded-xl border border-neutral-200 bg-white p-4 hover:border-neutral-950 flex items-center justify-between cursor-pointer"
                  >
                    <div>
                      <p className="font-semibold text-sm">{m.name}</p>
                      <p className="text-xs text-neutral-600">{m.desc}</p>
                    </div>
                    <ArrowRight className="w-4 h-4 text-neutral-400 shrink-0" />
                  </button>
                ))}
              </div>
            </div>
          )}

          {results.crops.length > 0 && (
            <div className="space-y-2">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-neutral-500">{t(language, 'searchCropsHeading')}</h2>
              <div className="flex flex-wrap gap-2">
                {results.crops.map((c: any) => (
                  <button
                    key={c.crop}
                    type="button"
                    onClick={() => onNavigate('crop-yield')}
                    className="rounded-xl border border-neutral-200 bg-white px-4 py-2 text-sm hover:border-neutral-950 cursor-pointer"
                  >
                    <strong>{translateCrop(language, c.crop).label}</strong> <span className="text-xs text-neutral-500">({c.seasons.join(', ')})</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {results.pests.length > 0 && (
            <div className="space-y-2">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-neutral-500">{t(language, 'searchPestsHeading')}</h2>
              {results.pests.map((p: any) => (
                <button
                  key={p.crop}
                  type="button"
                  onClick={() => onNavigate('pest-management')}
                  className="w-full text-left rounded-xl border border-neutral-200 bg-white p-4 hover:border-neutral-950 cursor-pointer"
                >
                  <p className="font-semibold text-sm">{translateCrop(language, p.crop).label}</p>
                  <p className="text-xs text-neutral-600 mt-1">
                    {p.diseases.map((d: any) => d.name).join(', ')}
                  </p>
                </button>
              ))}
            </div>
          )}

          {results.history.length > 0 && (
            <div className="space-y-2">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-neutral-500">{t(language, 'searchHistoryHeading')}</h2>
              {results.history.map((h: any) => (
                <button
                  key={h.id}
                  type="button"
                  onClick={() => onNavigate('history')}
                  className="w-full text-left rounded-xl border border-neutral-200 bg-white p-4 hover:border-neutral-950 cursor-pointer"
                >
                  <p className="font-semibold text-sm">{h.title}</p>
                  <p className="text-xs text-neutral-500">{h.location} · {h.created_at}</p>
                </button>
              ))}
            </div>
          )}

          {results.modules.length === 0 &&
            results.crops.length === 0 &&
            results.pests.length === 0 &&
            results.history.length === 0 && (
              <p className="text-sm text-neutral-500">{t(language, 'searchNoResults')} "{query}".</p>
            )}
        </div>
      )}
    </div>
  );
};

/* ---------------- FARMER PROFILE PAGE ---------------- */
export const ProfilePage: React.FC<{ language: LanguageCode }> = ({ language }) => {
  const [profile, setProfile] = useState<FarmerProfile | null>(null);
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState('');

  useEffect(() => {
    api.getProfile().then(setProfile).catch(() => {});
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    setSaving(true);
    setStatus('');
    try {
      const updated = await api.updateProfile(profile as unknown as Record<string, unknown>);
      setProfile(updated);
      localStorage.setItem('farm_assist_profile_cache', JSON.stringify(updated));
      setStatus(t(language, 'profileSavedMsg'));
    } catch (err: any) {
      setStatus(err.message || 'Save failed');
    } finally {
      setSaving(false);
    }
  };

  if (!profile) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-12 text-sm text-neutral-500">
        {t(language, 'loadingProfile')}
      </div>
    );
  }

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="flex items-center gap-3 border-b border-neutral-200 pb-5">
        <div className="w-12 h-12 rounded-2xl bg-neutral-950 text-white flex items-center justify-center">
          <User className="w-6 h-6" />
        </div>
        <div>
          <h1 className="text-2xl font-semibold">{t(language, 'navProfile')}</h1>
          <p className="text-xs text-neutral-500">{t(language, 'profileSubtitle')}</p>
        </div>
      </div>

      <form onSubmit={handleSave} className="rounded-2xl border border-neutral-200 bg-white p-6 space-y-4">
        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-neutral-700 mb-1">{t(language, 'farmerNameLabel')}</label>
            <input
              type="text"
              required
              value={profile.name}
              onChange={(e) => setProfile({ ...profile, name: e.target.value })}
              className="w-full rounded-lg border border-neutral-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-neutral-700 mb-1">{t(language, 'phoneNumberLabel')}</label>
            <input
              type="text"
              value={profile.phone}
              onChange={(e) => setProfile({ ...profile, phone: e.target.value })}
              className="w-full rounded-lg border border-neutral-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-neutral-700 mb-1">{t(language, 'villageAreaLabel')}</label>
            <input
              type="text"
              value={profile.village}
              onChange={(e) => setProfile({ ...profile, village: e.target.value })}
              className="w-full rounded-lg border border-neutral-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-neutral-700 mb-1">{t(language, 'pincodeLabel')}</label>
            <input
              type="text"
              maxLength={6}
              value={profile.pincode}
              onChange={(e) => setProfile({ ...profile, pincode: e.target.value })}
              className="w-full rounded-lg border border-neutral-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-neutral-700 mb-1">{t(language, 'districtLabel')}</label>
            <input
              type="text"
              value={profile.district}
              onChange={(e) => setProfile({ ...profile, district: e.target.value })}
              className="w-full rounded-lg border border-neutral-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-neutral-700 mb-1">{t(language, 'stateLabel')}</label>
            <input
              type="text"
              value={profile.state}
              onChange={(e) => setProfile({ ...profile, state: e.target.value })}
              className="w-full rounded-lg border border-neutral-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-neutral-700 mb-1">{t(language, 'landAreaAcresLabel')}</label>
            <input
              type="number"
              step="0.1"
              value={profile.land_area_acres}
              onChange={(e) => setProfile({ ...profile, land_area_acres: Number(e.target.value) })}
              className="w-full rounded-lg border border-neutral-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-neutral-700 mb-1">{t(language, 'primarySoilTypeLabel')}</label>
            <select
              value={profile.soil_type}
              onChange={(e) => setProfile({ ...profile, soil_type: e.target.value })}
              className="w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm"
            >
              {['Red Loam', 'Alluvial', 'Black Cotton', 'Laterite', 'Sandy Loam', 'Clay Loam'].map((s) => (
                <option key={s} value={s}>{translateSoil(language, s)}</option>
              ))}
            </select>
          </div>
        </div>

        <button
          type="submit"
          disabled={saving}
          className="rounded-xl bg-neutral-950 hover:bg-neutral-800 text-white text-sm font-medium px-6 py-2.5 cursor-pointer"
        >
          {saving ? t(language, 'savingText') : t(language, 'saveProfileBtn')}
        </button>
        {status && <p className="text-xs text-green-700">{status}</p>}
      </form>
    </div>
  );
};

/* ---------------- HISTORY & SAVED RECOMMENDATIONS PAGE ---------------- */
export const HistoryPage: React.FC<{ language: LanguageCode }> = ({ language }) => {
  const [records, setRecords] = useState<PredictionRecord[]>([]);
  const [savedOnly, setSavedOnly] = useState(false);

  const load = () => {
    api.getHistory(savedOnly).then((rows) => {
      setRecords(rows);
      localStorage.setItem('farm_assist_history_cache', JSON.stringify(rows));
    }).catch(() => {
      const cached = localStorage.getItem('farm_assist_history_cache');
      if (cached) setRecords(JSON.parse(cached));
    });
  };

  useEffect(() => {
    load();
  }, [savedOnly]);

  const toggleSave = async (rec: PredictionRecord) => {
    await api.toggleSaveHistory(rec.id, !rec.is_saved);
    load();
  };

  const remove = async (id: number) => {
    await api.deleteHistory(id);
    load();
  };

  const exportItemPdf = (rec: PredictionRecord) => {
    downloadPdfReport(
      {
        title: rec.title,
        subtitle: `Module: ${rec.module} · Recorded: ${rec.created_at}`,
        location: rec.location,
        sections: [
          {
            heading: 'Inputs',
            rows: Object.entries(rec.input).map(([k, v]) => [k, String(v)]),
          },
          {
            heading: 'Result Summary',
            rows: Object.entries(rec.result)
              .filter(([, v]) => typeof v !== 'object')
              .map(([k, v]) => [k, String(v)]),
          },
        ],
      },
      `farm-assist-record-${rec.id}.pdf`
    );
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-neutral-200 pb-5">
        <div className="flex items-center gap-2.5">
          <History className="w-6 h-6 text-neutral-900" />
          <div>
            <h1 className="text-2xl font-semibold">{t(language, 'historyTitle')}</h1>
            <p className="text-xs text-neutral-500">{t(language, 'historySubtitle')}</p>
          </div>
        </div>

        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setSavedOnly(false)}
            className={`px-3.5 py-1.5 rounded-full text-xs font-medium cursor-pointer ${
              !savedOnly ? 'bg-neutral-950 text-white' : 'bg-neutral-100 text-neutral-700'
            }`}
          >
            {t(language, 'allHistoryTab')}
          </button>
          <button
            type="button"
            onClick={() => setSavedOnly(true)}
            className={`px-3.5 py-1.5 rounded-full text-xs font-medium cursor-pointer ${
              savedOnly ? 'bg-neutral-950 text-white' : 'bg-neutral-100 text-neutral-700'
            }`}
          >
            {t(language, 'savedOnlyTab')}
          </button>
        </div>
      </div>

      {records.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-neutral-300 bg-neutral-50 p-10 text-center text-sm text-neutral-500">
          {t(language, 'noHistoryMsg')}
        </div>
      ) : (
        <div className="space-y-3">
          {records.map((rec) => (
            <div
              key={rec.id}
              className="rounded-2xl border border-neutral-200 bg-white p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
            >
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-[11px] uppercase tracking-wider font-semibold bg-neutral-100 px-2 py-0.5 rounded">
                    {rec.module}
                  </span>
                  {rec.is_saved && (
                    <span className="text-[11px] font-medium text-green-700 bg-green-50 border border-green-200 px-2 py-0.5 rounded">
                      {t(language, 'savedBadge')}
                    </span>
                  )}
                </div>
                <h3 className="mt-1.5 font-semibold text-neutral-950">{rec.title}</h3>
                <p className="text-xs text-neutral-500">
                  {rec.location || 'General'} · {rec.created_at}
                </p>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => toggleSave(rec)}
                  className={`p-2 rounded-lg border cursor-pointer ${
                    rec.is_saved ? 'border-green-600 bg-green-50 text-green-700' : 'border-neutral-200 hover:bg-neutral-100'
                  }`}
                  title="Bookmark"
                >
                  <Bookmark className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => exportItemPdf(rec)}
                  className="inline-flex items-center gap-1 rounded-lg border border-neutral-300 px-3 py-2 text-xs font-medium hover:bg-neutral-100 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>PDF</span>
                </button>
                <button
                  type="button"
                  onClick={() => remove(rec.id)}
                  className="p-2 rounded-lg border border-neutral-200 text-neutral-500 hover:text-red-600 cursor-pointer"
                  title="Delete"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

/* ---------------- SETTINGS PAGE ---------------- */
export const SettingsPage: React.FC<{
  language: LanguageCode;
  voiceEnabled: boolean;
  tempUnit: 'C' | 'F';
  onLanguageChange: (lang: LanguageCode) => void;
  onVoiceToggle: (enabled: boolean) => void;
  onTempUnitChange: (unit: 'C' | 'F') => void;
  onReopenWelcome: () => void;
}> = ({
  language,
  voiceEnabled,
  tempUnit,
  onLanguageChange,
  onVoiceToggle,
  onTempUnitChange,
  onReopenWelcome,
}) => {
  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="flex items-center gap-2.5 border-b border-neutral-200 pb-5">
        <Settings className="w-6 h-6" />
        <h1 className="text-2xl font-semibold">{t(language, 'settingsTitle')}</h1>
      </div>

      <div className="rounded-2xl border border-neutral-200 bg-white p-6 space-y-6">
        <div>
          <label className="block text-sm font-semibold text-neutral-950">{t(language, 'selectLanguage')}</label>
          <p className="text-xs text-neutral-500 mb-2">{t(language, 'changeLanguageDesc')}</p>
          <select
            value={language}
            onChange={(e) => onLanguageChange(e.target.value as LanguageCode)}
            className="w-full rounded-xl border border-neutral-300 bg-white px-4 py-2.5 text-sm"
          >
            {LANGUAGES.map((l, idx) => (
              <option key={l.code} value={l.code}>
                {idx + 1}. {l.name} ({l.nativeName})
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center justify-between gap-4 border-t border-neutral-100 pt-5">
          <div>
            <p className="text-sm font-semibold text-neutral-950">{t(language, 'voiceAssistant')}</p>
            <p className="text-xs text-neutral-500">{t(language, 'voiceToggleDesc')}</p>
          </div>
          <button
            type="button"
            onClick={() => onVoiceToggle(!voiceEnabled)}
            className={`relative inline-flex h-7 w-14 shrink-0 cursor-pointer items-center rounded-full border transition-colors ${
              voiceEnabled ? 'bg-green-600 border-green-600' : 'bg-neutral-300 border-neutral-300'
            }`}
          >
            <span
              className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${
                voiceEnabled ? 'translate-x-8' : 'translate-x-1'
              }`}
            />
          </button>
        </div>

        <div className="flex items-center justify-between gap-4 border-t border-neutral-100 pt-5">
          <div>
            <p className="text-sm font-semibold text-neutral-950">{t(language, 'tempDisplayUnitTitle')}</p>
            <p className="text-xs text-neutral-500">{t(language, 'tempDefaultNote')}</p>
          </div>
          <div className="flex rounded-xl border border-neutral-300 overflow-hidden text-xs font-medium">
            <button
              type="button"
              onClick={() => onTempUnitChange('C')}
              className={`px-3.5 py-2 cursor-pointer ${tempUnit === 'C' ? 'bg-neutral-950 text-white' : 'bg-white'}`}
            >
              °C
            </button>
            <button
              type="button"
              onClick={() => onTempUnitChange('F')}
              className={`px-3.5 py-2 cursor-pointer ${tempUnit === 'F' ? 'bg-neutral-950 text-white' : 'bg-white'}`}
            >
              °F
            </button>
          </div>
        </div>

        <div className="border-t border-neutral-100 pt-5">
          <button
            type="button"
            onClick={onReopenWelcome}
            className="inline-flex items-center gap-2 rounded-xl border border-neutral-300 px-4 py-2 text-xs font-medium hover:bg-neutral-100 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>{t(language, 'resetWelcome')}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
