import React, { useState } from 'react';
import { TrendingUp, Loader2, Download, Bookmark } from 'lucide-react';
import { LanguageCode, LocationInfo, WeatherForecast } from '../../types';
import { t, translateCrop, translateSoil } from '../../i18n/translations';
import { PincodeTracker } from '../PincodeTracker';
import { api } from '../../utils/api';
import { downloadPdfReport } from '../../utils/pdfExport';

const CROPS = [
  'Rice', 'Maize', 'Ragi', 'Cotton', 'Chickpea', 'Pigeonpeas', 'Mungbean', 'Blackgram',
  'Lentil', 'Banana', 'Mango', 'Coconut', 'Coffee', 'Pomegranate', 'Grapes', 'Watermelon',
  'Muskmelon', 'Apple', 'Orange', 'Papaya', 'Jute', 'Kidneybeans',
];

const SOILS = ['Alluvial', 'Black Cotton', 'Red Loam', 'Clay Loam', 'Sandy Loam', 'Laterite'];

interface CropYieldModuleProps {
  language: LanguageCode;
  location: LocationInfo;
  weather: WeatherForecast | null;
  onLocationChange: (loc: LocationInfo) => void;
}

export const CropYieldModule: React.FC<CropYieldModuleProps> = ({
  language,
  location,
  weather,
  onLocationChange,
}) => {
  const [form, setForm] = useState({
    crop: 'Rice',
    landAreaAcres: '2.5',
    soilType: 'Red Loam',
    N: '80',
    P: '48',
    K: '40',
    rainfall: '210',
    temperature: String(weather?.current?.tempC ?? 25),
    irrigation: 'Irrigated',
    season: 'Kharif',
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<any>(null);
  const [saved, setSaved] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSaved(false);
    setLoading(true);
    try {
      const res = await api.predictYield({
        ...form,
        landAreaAcres: Number(form.landAreaAcres),
        N: Number(form.N),
        P: Number(form.P),
        K: Number(form.K),
        rainfall: Number(form.rainfall),
        temperature: Number(form.temperature),
        location: location.fullLabel,
      });
      setResult(res);
    } catch (err: any) {
      setError(err.message || 'Yield prediction failed');
    } finally {
      setLoading(false);
    }
  };

  const handleSave = async () => {
    if (!result?.historyId) return;
    await api.toggleSaveHistory(result.historyId, !saved);
    setSaved(!saved);
  };

  const handleDownloadPdf = () => {
    if (!result) return;
    downloadPdfReport(
      {
        title: `Crop Yield Prediction Report — ${result.crop}`,
        subtitle: `Model: ${result.modelInfo.modelType} (MAPE ${result.modelInfo.testMAPE_percent}%)`,
        location: location.fullLabel,
        sections: [
          {
            heading: 'Production Forecast',
            rows: [
              ['Crop & Season', `${result.crop} (${form.season})`],
              ['Land Area', `${result.landAreaAcres} acres (${result.landAreaHectares} ha)`],
              ['Yield per Hectare', `${result.estimatedYieldTonnesPerHa} tonnes/ha`],
              ['Yield per Acre', `${result.estimatedYieldQuintalsPerAcre} quintals/acre`],
              ['Total Expected Production', `${result.totalEstimatedTonnes} tonnes (${result.totalEstimatedQuintals} quintals)`],
              ['Expected Range', `${result.expectedRangeTonnes.min} – ${result.expectedRangeTonnes.max} tonnes`],
            ],
          },
          {
            heading: 'Influencing Factors',
            rows: result.influencingFactors.map((f: any) => [f.factor, `${f.status} — ${f.detail}`]),
          },
        ],
        notes: result.improvementSuggestions,
      },
      `crop-yield-${result.crop.toLowerCase()}.pdf`
    );
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4 border-b border-neutral-200 pb-6">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-2 text-xs font-medium text-green-700 bg-green-50 border border-green-200 px-2.5 py-1 rounded-full">
            <TrendingUp className="w-3.5 h-3.5" />
            <span>{t(language, 'yieldBadge')}</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-neutral-950">
            {t(language, 'cropYieldTitle')}
          </h1>
          <p className="text-sm text-neutral-600">{t(language, 'cropYieldDesc')}</p>
        </div>

        <div className="w-full lg:w-[440px]">
          <PincodeTracker language={language} location={location} onLocationResolved={onLocationChange} />
        </div>
      </div>

      <div className="grid lg:grid-cols-12 gap-6">
        <form onSubmit={handleSubmit} className="lg:col-span-5 rounded-2xl border border-neutral-200 bg-white p-6 space-y-4 h-fit">
          <h2 className="text-base font-semibold">{t(language, 'cropFieldInputs')}</h2>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-neutral-700 mb-1">{t(language, 'cropTypeLabel')}</label>
              <select
                value={form.crop}
                onChange={(e) => setForm({ ...form, crop: e.target.value })}
                className="w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm"
              >
                {CROPS.map((c) => (
                  <option key={c} value={c}>{translateCrop(language, c).label}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-neutral-700 mb-1">{t(language, 'landAreaAcresLabel')}</label>
              <input
                type="number"
                step="0.1"
                min="0.1"
                required
                value={form.landAreaAcres}
                onChange={(e) => setForm({ ...form, landAreaAcres: e.target.value })}
                className="w-full rounded-lg border border-neutral-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-neutral-700 mb-1">{t(language, 'soilTypeLabel')}</label>
              <select
                value={form.soilType}
                onChange={(e) => setForm({ ...form, soilType: e.target.value })}
                className="w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm"
              >
                {SOILS.map((s) => (
                  <option key={s} value={s}>{translateSoil(language, s)}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-neutral-700 mb-1">{t(language, 'irrigationLabel')}</label>
              <select
                value={form.irrigation}
                onChange={(e) => setForm({ ...form, irrigation: e.target.value })}
                className="w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm"
              >
                <option value="Irrigated">{t(language, 'irrigIrrigated')}</option>
                <option value="Drip / Micro">{t(language, 'irrigDrip')}</option>
                <option value="Supplemental">{t(language, 'irrigSupplemental')}</option>
                <option value="Rainfed">{t(language, 'irrigRainfed')}</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            {[
              ['N', `${t(language, 'nitrogenLabel')} (kg/ha)`],
              ['P', `${t(language, 'phosphorusLabel')} (kg/ha)`],
              ['K', `${t(language, 'potassiumLabel')} (kg/ha)`],
            ].map(([k, lbl]) => (
              <div key={k}>
                <label className="block text-xs font-medium text-neutral-700 mb-1">{lbl}</label>
                <input
                  type="number"
                  required
                  value={(form as any)[k]}
                  onChange={(e) => setForm({ ...form, [k]: e.target.value })}
                  className="w-full rounded-lg border border-neutral-300 px-3 py-2 text-sm"
                />
              </div>
            ))}
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-neutral-700 mb-1">{t(language, 'rainfallLabel')}</label>
              <input
                type="number"
                required
                value={form.rainfall}
                onChange={(e) => setForm({ ...form, rainfall: e.target.value })}
                className="w-full rounded-lg border border-neutral-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-neutral-700 mb-1">{t(language, 'tempLabel')}</label>
              <input
                type="number"
                step="0.1"
                required
                value={form.temperature}
                onChange={(e) => setForm({ ...form, temperature: e.target.value })}
                className="w-full rounded-lg border border-neutral-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-neutral-700 mb-1">{t(language, 'seasonLabel')}</label>
              <select
                value={form.season}
                onChange={(e) => setForm({ ...form, season: e.target.value })}
                className="w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm"
              >
                <option value="Kharif">{t(language, 'seasonKharif')}</option>
                <option value="Rabi">{t(language, 'seasonRabi')}</option>
                <option value="Zaid">{t(language, 'seasonZaid')}</option>
                <option value="Whole Year">{t(language, 'seasonWholeYear')}</option>
              </select>
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-neutral-950 hover:bg-neutral-800 disabled:opacity-60 text-white text-sm font-medium py-3 px-4 transition cursor-pointer"
          >
            {loading && <Loader2 className="w-4 h-4 animate-spin" />}
            <span>{t(language, 'predictYieldBtn')}</span>
          </button>
          {error && <p className="text-xs text-red-600">{error}</p>}
        </form>

        <div className="lg:col-span-7 space-y-5">
          {!result ? (
            <div className="rounded-2xl border border-dashed border-neutral-300 bg-neutral-50/70 p-10 text-center space-y-2">
              <TrendingUp className="w-8 h-8 text-neutral-400 mx-auto" />
              <p className="text-sm font-medium text-neutral-800">{t(language, 'yieldEmptyTitle')}</p>
              <p className="text-xs text-neutral-500">{t(language, 'yieldEmptyDesc')}</p>
            </div>
          ) : (
            <div className="rounded-2xl border border-neutral-200 bg-white p-6 space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div data-voice-announce="true">
                  <span className="text-xs font-medium text-neutral-500">
                    {t(language, 'estimatedOutputFor')} {result.landAreaAcres} {t(language, 'acresUnit')} ({result.landAreaHectares} ha) · {translateCrop(language, result.crop).label}
                  </span>
                  <h2 className="mt-1 text-3xl font-semibold text-neutral-950">
                    {result.totalEstimatedTonnes} {t(language, 'tonnesUnit')}
                    <span className="text-base font-normal text-neutral-500 ml-2">
                      ({result.totalEstimatedQuintals} {t(language, 'quintalsUnit')})
                    </span>
                  </h2>
                  <p className="text-xs text-green-700 font-medium mt-1">
                    {t(language, 'rateLabel')}: {result.estimatedYieldTonnesPerHa} t/ha · {result.estimatedYieldQuintalsPerAcre} q/acre · {t(language, 'rangeLabel')}:{' '}
                    {result.expectedRangeTonnes.min}–{result.expectedRangeTonnes.max} t
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleSave}
                    className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-medium cursor-pointer ${
                      saved ? 'border-green-600 bg-green-50 text-green-800' : 'border-neutral-300 hover:bg-neutral-100'
                    }`}
                  >
                    <Bookmark className="w-3.5 h-3.5" />
                    <span>{saved ? t(language, 'savedBadge') : t(language, 'saveResult')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleDownloadPdf}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-neutral-950 text-white px-3 py-2 text-xs font-medium hover:bg-neutral-800 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>{t(language, 'downloadPdf')}</span>
                  </button>
                </div>
              </div>

              <div className="space-y-2 border-t border-neutral-100 pt-4">
                <p className="text-xs font-semibold uppercase tracking-wider text-neutral-500">
                  {t(language, 'influencingFactorsTitle')}
                </p>
                <div className="grid sm:grid-cols-2 gap-2.5">
                  {result.influencingFactors.map((f: any, idx: number) => (
                    <div key={idx} className="rounded-xl border border-neutral-200 bg-neutral-50 p-3">
                      <div className="flex items-center justify-between text-xs font-semibold">
                        <span>{f.factor}</span>
                        <span className={f.status === 'Optimal' || f.status === 'Positive' || f.status === 'Favorable' || f.status === 'Aligned' ? 'text-green-700' : 'text-neutral-700'}>
                          {f.status}
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-neutral-600">{f.detail}</p>
                    </div>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <p className="text-xs font-semibold uppercase tracking-wider text-neutral-500">
                  {t(language, 'productivitySuggestionsTitle')}
                </p>
                <ul className="space-y-1.5 text-sm text-neutral-700">
                  {result.improvementSuggestions.map((s: string, i: number) => (
                    <li key={i}>• {s}</li>
                  ))}
                </ul>
              </div>

              <p className="text-[11px] text-neutral-400">
                Model: {result.modelInfo.modelType} · Validation MAPE: {result.modelInfo.testMAPE_percent}%
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
