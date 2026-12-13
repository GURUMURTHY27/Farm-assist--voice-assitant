import React, { useEffect, useRef, useState } from 'react';
import {
  Sprout,
  Loader2,
  Download,
  Bookmark,
  CheckCircle2,
  CloudSun,
  AlertTriangle,
  ExternalLink,
  Award,
} from 'lucide-react';
import { LanguageCode, LocationInfo, WeatherForecast } from '../../types';
import { t, translateCrop, translateSoil } from '../../i18n/translations';
import { PincodeTracker } from '../PincodeTracker';
import { api } from '../../utils/api';
import { downloadPdfReport } from '../../utils/pdfExport';

function getRankLabel(language: LanguageCode, rank: number): string {
  const keys = ['rankLabel1', 'rankLabel2', 'rankLabel3', 'rankLabel4', 'rankLabel5'] as const;
  const key = keys[rank - 1];
  return key ? t(language, key) : `#${rank}`;
}

/**
 * Regional Indian agro-climatic baseline soil & rainfall estimates by state/latitude
 * used to auto-populate sensible starting defaults when a farmer tracks a new pincode.
 */
function getRegionalSoilBaseline(loc: LocationInfo): { N: string; P: string; K: string; ph: string } {
  const st = (loc.state || loc.fullLabel || '').toLowerCase();
  if (st.includes('punjab') || st.includes('haryana') || st.includes('uttar pradesh') || st.includes('bihar')) {
    return { N: '105', P: '52', K: '42', ph: '7.1' };
  }
  if (st.includes('maharashtra') || st.includes('madhya pradesh') || st.includes('gujarat') || st.includes('telangana')) {
    return { N: '62', P: '44', K: '54', ph: '7.5' };
  }
  if (st.includes('kerala') || st.includes('assam') || st.includes('west bengal') || st.includes('odisha')) {
    return { N: '78', P: '38', K: '46', ph: '5.6' };
  }
  if (st.includes('rajasthan')) {
    return { N: '42', P: '32', K: '36', ph: '7.9' };
  }
  if (st.includes('tamil nadu') || st.includes('andhra') || st.includes('karnataka')) {
    return { N: '74', P: '46', K: '42', ph: '6.5' };
  }
  if (loc.latitude > 26) {
    return { N: '95', P: '48', K: '40', ph: '6.9' };
  }
  return { N: '75', P: '45', K: '40', ph: '6.5' };
}

interface CropAdviserModuleProps {
  language: LanguageCode;
  location: LocationInfo;
  weather: WeatherForecast | null;
  onLocationChange: (loc: LocationInfo) => void;
}

export const CropAdviserModule: React.FC<CropAdviserModuleProps> = ({
  language,
  location,
  weather,
  onLocationChange,
}) => {
  const [form, setForm] = useState({
    N: '80',
    P: '48',
    K: '40',
    ph: '6.5',
    temperature: String(weather?.current?.tempC ?? 26),
    humidity: String(weather?.current?.humidity ?? 78),
    rainfall: '185',
    season: 'Kharif',
    soilType: 'Any',
    waterAvailability: 'Moderate',
  });
  const [loading, setLoading] = useState(false);
  const [weatherLoading, setWeatherLoading] = useState(false);
  const [weatherStatus, setWeatherStatus] = useState<{ type: 'success' | 'error'; msg: string } | null>(null);
  const [liveWeather, setLiveWeather] = useState<WeatherForecast | null>(weather);
  const [showAllCrops, setShowAllCrops] = useState(false);
  const [tierFilter, setTierFilter] = useState<'ALL' | 'A' | 'B' | 'C' | 'D'>('ALL');
  const [error, setError] = useState('');
  const [result, setResult] = useState<any>(null);
  const [saved, setSaved] = useState(false);

  const locationKey = `${location.pincode || ''}|${location.latitude.toFixed(4)}|${location.longitude.toFixed(4)}`;
  const lastLocationKeyRef = useRef<string>(locationKey);
  const lastWeatherTimeRef = useRef<string>(weather?.fetchedAt || '');

  // Auto-update soil baseline & live climate whenever user changes pincode/location
  useEffect(() => {
    if (lastLocationKeyRef.current === locationKey) return;
    lastLocationKeyRef.current = locationKey;
    const soil = getRegionalSoilBaseline(location);
    setForm((prev) => ({
      ...prev,
      N: soil.N,
      P: soil.P,
      K: soil.K,
      ph: soil.ph,
    }));

    api
      .getWeather({ lat: location.latitude, lon: location.longitude, name: location.fullLabel })
      .then((w) => {
        if (!w?.current) return;
        const weekRain = Array.isArray(w.daily) ? w.daily.reduce((s: number, d: any) => s + (d.rainMm || 0), 0) : 0;
        setForm((prev) => ({
          ...prev,
          temperature: String(w.current.tempC),
          humidity: String(w.current.humidity),
          rainfall: String(Math.max(40, Math.round(weekRain * 4))),
        }));
      })
      .catch(() => {});
  }, [locationKey, location]);

  // Also sync climate parameters whenever parent weather updates for the active location
  useEffect(() => {
    if (!weather?.current) return;
    const fetchedAt = weather.fetchedAt || `${weather.latitude},${weather.longitude}`;
    if (lastWeatherTimeRef.current === fetchedAt) return;
    lastWeatherTimeRef.current = fetchedAt;
    const weekRain = weather.daily.reduce((s, d) => s + d.rainMm, 0);
    setForm((prev) => ({
      ...prev,
      temperature: String(weather.current.tempC),
      humidity: String(weather.current.humidity),
      rainfall: String(Math.max(40, Math.round(weekRain * 4))),
    }));
  }, [weather]);

  const applyWeatherToForm = (w: WeatherForecast) => {
    const weekRain = Array.isArray(w.daily) ? w.daily.reduce((s, d) => s + (d.rainMm || 0), 0) : 0;
    setLiveWeather(w);
    setForm((prev) => ({
      ...prev,
      temperature: String(w.current.tempC),
      humidity: String(w.current.humidity),
      rainfall: String(Math.max(40, Math.round(weekRain * 4))),
    }));
  };

  const fillFromLiveWeather = async () => {
    setError('');
    setWeatherStatus(null);
    setWeatherLoading(true);

    let targetLoc = location;
    // Try GPS automatically if browser supports it and user hasn't entered a custom pincode
    if (!location.pincode && navigator.geolocation) {
      try {
        const pos = await new Promise<GeolocationPosition>((resolve, reject) =>
          navigator.geolocation.getCurrentPosition(resolve, reject, { timeout: 5000 })
        );
        targetLoc = {
          area: t(language, 'gpsLocationLabel'),
          fullLabel: `${t(language, 'gpsLocationLabel')} (${pos.coords.latitude.toFixed(4)}, ${pos.coords.longitude.toFixed(4)})`,
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
        };
        onLocationChange(targetLoc);
      } catch {
        // Keep current location if GPS is declined or times out
      }
    }

    try {
      const w = await api.getWeather({
        lat: targetLoc.latitude,
        lon: targetLoc.longitude,
        name: targetLoc.fullLabel,
      });
      if (w?.current) {
        applyWeatherToForm(w);
        setWeatherStatus({
          type: 'success',
          msg: `${w.locationName} · ${w.sourceLabel || 'Live Weather'} (${new Date(w.fetchedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })})`,
        });
      } else {
        setWeatherStatus({ type: 'error', msg: 'Live weather data unavailable.' });
      }
    } catch (err: any) {
      setWeatherStatus({
        type: 'error',
        msg: err.message || 'Unable to fetch live weather for this location.',
      });
    } finally {
      setWeatherLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSaved(false);
    setLoading(true);
    const activeWeather = liveWeather || weather;
    try {
      const res = await api.recommendCrop({
        N: Number(form.N),
        P: Number(form.P),
        K: Number(form.K),
        ph: Number(form.ph),
        temperature: Number(form.temperature),
        humidity: Number(form.humidity),
        rainfall: Number(form.rainfall),
        season: form.season,
        soilType: form.soilType,
        waterAvailability: form.waterAvailability,
        location: location.fullLabel,
        latitude: location.latitude,
        forecast: activeWeather
          ? {
              daily: activeWeather.daily?.slice(0, 7),
              current: activeWeather.current,
              sourceLabel: activeWeather.sourceLabel,
            }
          : null,
      });
      setResult(res);
    } catch (err: any) {
      setError(err.message || 'Prediction failed.');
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
    const primary = result.primaryRecommendation;
    const primaryName = translateCrop(language, primary.crop).label;
    downloadPdfReport(
      {
        title: `${t(language, 'cropAdviserTitle')} — ${primaryName}`,
        subtitle: `${result.modelInfo.modelType} (${result.modelInfo.testAccuracyPercent}%)`,
        location: location.fullLabel,
        sections: [
          {
            heading: t(language, 'soilClimateParams'),
            rows: [
              [t(language, 'nitrogenLabel'), `${form.N} kg/ha`],
              [t(language, 'phosphorusLabel'), `${form.P} kg/ha`],
              [t(language, 'potassiumLabel'), `${form.K} kg/ha`],
              [t(language, 'soilPhLabel'), form.ph],
              [`${t(language, 'tempLabel')} / ${t(language, 'humidityLabel')}`, `${form.temperature} °C · ${form.humidity}%`],
              [t(language, 'rainfallLabel'), `${form.rainfall} mm (${form.season})`],
            ],
          },
          {
            heading: t(language, 'rankedRecommendationsHeading'),
            rows: result.recommendations.map((r: any) => {
              const probText =
                typeof r.modelProbabilityPercent === 'number'
                  ? `${t(language, 'modelProbLabel')}: ${r.modelProbabilityPercent}% · `
                  : '';
              return [
                `${getRankLabel(language, r.rank)} — ${translateCrop(language, r.crop).label}`,
                `${probText}${t(language, 'agronomicMatchLabel')}: ${r.agronomicMatchPercent}% · ${r.duration} · ${r.waterNeed}`,
              ];
            }),
          },
        ],
        notes: [
          ...(result.conflictNote ? [result.conflictNote] : []),
          ...primary.reasons,
          primary.cultivationGuidance,
          ...result.fertilizerSuggestions,
        ],
      },
      `crop-adviser-${primary.crop.toLowerCase()}.pdf`
    );
  };

  const hasAnyCropFallback = Boolean(
    result?.recommendations?.some((r: any) => translateCrop(language, r.crop).isFallback)
  );

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      {/* Heading + Pincode Tracker right beside heading */}
      <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4 border-b border-neutral-200 pb-6">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-2 text-xs font-medium text-green-700 bg-green-50 border border-green-200 px-2.5 py-1 rounded-full">
            <Sprout className="w-3.5 h-3.5" />
            <span>{t(language, 'cropAdviserBadge')}</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-neutral-950">
            {t(language, 'cropAdviserTitle')}
          </h1>
          <p className="text-sm text-neutral-600">{t(language, 'cropAdviserDesc')}</p>
        </div>

        <div className="w-full lg:w-[440px]">
          <PincodeTracker language={language} location={location} onLocationResolved={onLocationChange} />
        </div>
      </div>

      <div className="grid lg:grid-cols-12 gap-6">
        {/* Form */}
        <form onSubmit={handleSubmit} className="lg:col-span-5 rounded-2xl border border-neutral-200 bg-white p-6 space-y-4 h-fit">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-semibold">{t(language, 'soilClimateParams')}</h2>
            <button
              type="button"
              onClick={fillFromLiveWeather}
              disabled={weatherLoading}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-neutral-700 border border-neutral-300 rounded-lg px-2.5 py-1 hover:bg-neutral-100 disabled:opacity-60 cursor-pointer shrink-0"
            >
              {weatherLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CloudSun className="w-3.5 h-3.5" />}
              <span>{t(language, 'useLiveWeather')}</span>
            </button>
          </div>

          <div className="grid grid-cols-3 gap-3">
            {[
              ['N', t(language, 'nitrogenLabel'), 'kg/ha'],
              ['P', t(language, 'phosphorusLabel'), 'kg/ha'],
              ['K', t(language, 'potassiumLabel'), 'kg/ha'],
            ].map(([key, label, unit]) => (
              <div key={key}>
                <label className="block text-xs font-medium text-neutral-700 mb-1">{label}</label>
                <input
                  type="number"
                  required
                  min={0}
                  max={300}
                  value={(form as any)[key]}
                  onChange={(e) => setForm({ ...form, [key]: e.target.value })}
                  className="w-full rounded-lg border border-neutral-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-neutral-950"
                />
                <span className="text-[10px] text-neutral-400">{unit}</span>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-neutral-700 mb-1">{t(language, 'soilPhLabel')}</label>
              <input
                type="number"
                step="0.1"
                min={2}
                max={11}
                required
                value={form.ph}
                onChange={(e) => setForm({ ...form, ph: e.target.value })}
                className="w-full rounded-lg border border-neutral-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-neutral-950"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-neutral-700 mb-1">{t(language, 'seasonLabel')}</label>
              <select
                value={form.season}
                onChange={(e) => setForm({ ...form, season: e.target.value })}
                className="w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-neutral-950"
              >
                <option value="Kharif">{t(language, 'seasonKharif')}</option>
                <option value="Rabi">{t(language, 'seasonRabi')}</option>
                <option value="Zaid">{t(language, 'seasonZaid')}</option>
                <option value="Whole Year">{t(language, 'seasonWholeYear')}</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-neutral-700 mb-1">{t(language, 'tempLabel')}</label>
              <input
                type="number"
                step="0.1"
                required
                value={form.temperature}
                onChange={(e) => setForm({ ...form, temperature: e.target.value })}
                className="w-full rounded-lg border border-neutral-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-neutral-950"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-neutral-700 mb-1">{t(language, 'humidityLabel')}</label>
              <input
                type="number"
                min={5}
                max={100}
                required
                value={form.humidity}
                onChange={(e) => setForm({ ...form, humidity: e.target.value })}
                className="w-full rounded-lg border border-neutral-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-neutral-950"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-neutral-700 mb-1">{t(language, 'rainfallLabel')}</label>
              <input
                type="number"
                min={0}
                max={1000}
                required
                value={form.rainfall}
                onChange={(e) => setForm({ ...form, rainfall: e.target.value })}
                className="w-full rounded-lg border border-neutral-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-neutral-950"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-neutral-700 mb-1">{t(language, 'soilTypeLabel')}</label>
              <select
                value={form.soilType}
                onChange={(e) => setForm({ ...form, soilType: e.target.value })}
                className="w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-neutral-950"
              >
                <option value="Any">Any / Auto</option>
                {['Alluvial', 'Black Cotton', 'Red Loam', 'Clay Loam', 'Sandy Loam', 'Laterite'].map((s) => (
                  <option key={s} value={s}>{translateSoil(language, s)}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-neutral-700 mb-1">{t(language, 'irrigationLabel')}</label>
              <select
                value={form.waterAvailability}
                onChange={(e) => setForm({ ...form, waterAvailability: e.target.value })}
                className="w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-neutral-950"
              >
                <option value="High">High / Irrigated</option>
                <option value="Moderate">Moderate / Supplemental</option>
                <option value="Low">Low / Rainfed</option>
              </select>
            </div>
          </div>

          {/* Live Weather Snapshot & 5-Day Forecast Strip */}
          {weatherStatus && (
            <div
              className={`rounded-xl border px-3 py-2 text-xs ${
                weatherStatus.type === 'success'
                  ? 'border-green-300 bg-green-50 text-green-900'
                  : 'border-red-300 bg-red-50 text-red-900'
              }`}
            >
              {weatherStatus.msg}
            </div>
          )}

          {(liveWeather || weather)?.current && (
            <div className="rounded-xl border border-neutral-200 bg-neutral-50 p-3 space-y-2 text-xs">
              {(() => {
                const activeW = (liveWeather || weather)!;
                return (
                  <>
                    <div className="flex flex-wrap items-center justify-between gap-1 text-neutral-700">
                      <span className="font-semibold text-neutral-900">
                        {activeW.current.condition} · {activeW.current.tempC}°C · RH {activeW.current.humidity}%
                      </span>
                      <span className="text-[11px] text-neutral-500">
                        Wind {activeW.current.windKmh} km/h {activeW.current.windDirection || ''} · Cloud {activeW.current.cloudCover ?? 0}%
                      </span>
                    </div>
                    {Array.isArray(activeW.daily) && activeW.daily.length > 0 && (
                      <div className="grid grid-cols-5 gap-1.5 pt-1">
                        {activeW.daily.slice(0, 5).map((d, i) => (
                          <div key={i} className="rounded-lg bg-white border border-neutral-200 px-1.5 py-1 text-center">
                            <p className="font-semibold text-[10px] text-neutral-700">{d.dayName}</p>
                            <p className="text-[11px] text-neutral-900">{d.tempMaxC}°/{d.tempMinC}°</p>
                            <p className="text-[10px] text-sky-700">{d.rainMm}mm</p>
                          </div>
                        ))}
                      </div>
                    )}
                  </>
                );
              })()}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-neutral-950 hover:bg-neutral-800 disabled:opacity-60 text-white text-sm font-medium py-3 px-4 transition cursor-pointer"
          >
            {loading && <Loader2 className="w-4 h-4 animate-spin" />}
            <span>{t(language, 'predictSuitableCrops')}</span>
          </button>

          {error && <p className="text-xs text-red-600">{error}</p>}
        </form>

        {/* Results */}
        <div className="lg:col-span-7 space-y-5">
          {!result ? (
            <div className="rounded-2xl border border-dashed border-neutral-300 bg-neutral-50/70 p-10 text-center space-y-2">
              <Sprout className="w-8 h-8 text-neutral-400 mx-auto" />
              <p className="text-sm font-medium text-neutral-800">{t(language, 'cropAdviserEmptyTitle')}</p>
              <p className="text-xs text-neutral-500">{t(language, 'cropAdviserEmptyDesc')}</p>
            </div>
          ) : (
            <div className="space-y-5">
              {/* Visible conflict / few-viable-crops alert if backend flagged uncertainty */}
              {result.conflictNote && (
                <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 flex items-start gap-2.5 text-xs text-amber-900">
                  <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-semibold">{t(language, 'conflictWarningTitle')}</p>
                    <p className="mt-0.5 leading-relaxed">{result.conflictNote}</p>
                  </div>
                </div>
              )}

              {/* Primary Card — #1 BEST RECOMMENDED CROP */}
              {(() => {
                const primary = result.primaryRecommendation;
                const primaryCropTx = translateCrop(language, primary.crop);
                return (
                  <div className="rounded-2xl border-2 border-green-600 bg-white p-6 space-y-4 shadow-sm">
                    <div data-voice-announce="true" className="sr-only">
                      {t(language, 'bestRecommendedBadge')}: {primaryCropTx.label}.
                      {result.recommendations
                        .slice(1, 5)
                        .map((r: any) => `${getRankLabel(language, r.rank)}: ${translateCrop(language, r.crop).label}`)
                        .join('. ')}
                    </div>

                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="inline-flex items-center gap-1.5 text-xs font-bold text-green-900 bg-green-100 border border-green-400 px-3 py-1 rounded-full">
                            <Award className="w-3.5 h-3.5" />
                            <span>{t(language, 'bestRecommendedBadge')}</span>
                          </span>
                          <span className="text-xs font-medium text-neutral-600">
                            {getRankLabel(language, primary.rank || 1)}
                          </span>
                        </div>
                        <h2 className="mt-2 text-2xl font-semibold text-neutral-950">
                          {primaryCropTx.label}
                          {language !== 'en' && primaryCropTx.label !== primary.crop && (
                            <span className="ml-2 text-sm font-normal text-neutral-500">({primary.crop})</span>
                          )}
                          {primary.category && (
                            <span className="ml-2 text-xs font-normal text-neutral-500">· {primary.category}</span>
                          )}
                        </h2>
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-neutral-600 mt-1">
                          {typeof primary.modelProbabilityPercent === 'number' && (
                            <span className="font-semibold text-green-800">
                              {t(language, 'modelProbLabel')}: {primary.modelProbabilityPercent}%
                            </span>
                          )}
                          {typeof primary.agronomicMatchPercent === 'number' && (
                            <span>
                              {t(language, 'agronomicMatchLabel')}: {primary.agronomicMatchPercent}%
                            </span>
                          )}
                          <span>
                            {t(language, 'durationLabel')}: {primary.duration}
                          </span>
                          <span>
                            {t(language, 'waterNeedLabel')}: {primary.waterNeed}
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={handleSave}
                          className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-medium cursor-pointer transition ${
                            saved
                              ? 'border-green-600 bg-green-50 text-green-800'
                              : 'border-neutral-300 hover:bg-neutral-100'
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

                    <div className="space-y-2 pt-2 border-t border-neutral-100">
                      <p className="text-xs font-semibold uppercase tracking-wider text-neutral-500">
                        {t(language, 'whyRecommended')} — {primaryCropTx.label}
                      </p>
                      {primary.reasons.map((r: string, i: number) => (
                        <div key={i} className="flex items-start gap-2 text-sm text-neutral-700">
                          <CheckCircle2 className="w-4 h-4 text-green-600 shrink-0 mt-0.5" />
                          <span>{r}</span>
                        </div>
                      ))}
                    </div>

                    {primary.cultivationGuidance && (
                      <div className="rounded-xl bg-neutral-50 border border-neutral-200 p-4 space-y-1.5">
                        <p className="text-xs font-semibold text-neutral-800">{t(language, 'cultivationGuidance')}</p>
                        <p className="text-sm text-neutral-700">{primary.cultivationGuidance}</p>
                      </div>
                    )}

                    <div className="space-y-1.5">
                      <p className="text-xs font-semibold uppercase tracking-wider text-neutral-500">
                        {t(language, 'fertilizerSuggestionsTitle')}
                      </p>
                      <ul className="space-y-1.5 text-sm text-neutral-700">
                        {result.fertilizerSuggestions.map((f: string, i: number) => (
                          <li key={i}>• {f}</li>
                        ))}
                      </ul>
                    </div>

                    <p className="text-[11px] text-neutral-400">
                      {result.modelInfo.modelType} ({result.modelInfo.cropCount || 33}) · {result.modelInfo.testAccuracyPercent}%
                    </p>
                  </div>
                );
              })()}

              {/* Ranked 3–5 Suitable Crops with Real ML Probabilities, Reasons & Supporting Targets */}
              <div className="rounded-2xl border border-neutral-200 bg-white p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-base font-semibold text-neutral-950">
                    {t(language, 'rankedRecommendationsHeading')} ({result.recommendations.length})
                  </h3>
                  {result.lastUpdated && (
                    <span className="text-xs text-neutral-500">
                      {t(language, 'lastUpdatedLabel')}: {result.lastUpdated}
                    </span>
                  )}
                </div>

                {hasAnyCropFallback && (
                  <p className="text-[11px] text-neutral-500 italic">{t(language, 'cropNameNoteFallback')}</p>
                )}

                <div className="space-y-3.5">
                  {result.recommendations.map((rec: any) => {
                    const cropTx = translateCrop(language, rec.crop);
                    const hasProb = typeof rec.modelProbabilityPercent === 'number';
                    const barValue = hasProb ? rec.modelProbabilityPercent : rec.agronomicMatchPercent ?? 0;

                    return (
                      <div
                        key={rec.crop}
                        className={`rounded-xl border p-4 space-y-3 ${
                          rec.isBestMatch || rec.rank === 1
                            ? 'border-green-400 bg-green-50/40'
                            : 'border-neutral-200 bg-neutral-50/40'
                        }`}
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2 text-sm">
                          <div className="space-y-0.5 min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-xs font-semibold text-neutral-700 bg-white border border-neutral-200 px-2 py-0.5 rounded-md">
                                {getRankLabel(language, rec.rank)}
                              </span>
                              {(rec.isBestMatch || rec.rank === 1) && (
                                <span className="text-[11px] font-bold text-green-800 bg-green-100 border border-green-300 px-2 py-0.5 rounded-full">
                                  {t(language, 'bestRecommendedBadge')}
                                </span>
                              )}
                            </div>
                            <p className="font-semibold text-base text-neutral-950 pt-0.5">
                              {cropTx.label}
                              {language !== 'en' && cropTx.label !== rec.crop && (
                                <span className="ml-1.5 text-xs font-normal text-neutral-500">({rec.crop})</span>
                              )}
                              {rec.category && (
                                <span className="ml-2 text-xs font-normal text-neutral-500">· {rec.category}</span>
                              )}
                            </p>
                          </div>

                          <div className="text-right text-xs space-y-0.5 shrink-0">
                            {hasProb && (
                              <p className="font-semibold text-neutral-900">
                                {t(language, 'modelProbLabel')}: {rec.modelProbabilityPercent}%
                              </p>
                            )}
                            {typeof rec.agronomicMatchPercent === 'number' && (
                              <p className="text-neutral-600">
                                {t(language, 'agronomicMatchLabel')}: {rec.agronomicMatchPercent}%
                              </p>
                            )}
                          </div>
                        </div>

                        <div className="h-2 rounded-full bg-neutral-200 overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all ${
                              rec.isBestMatch || rec.rank === 1 ? 'bg-green-600' : 'bg-neutral-900'
                            }`}
                            style={{ width: `${Math.max(4, Math.min(100, barValue))}%` }}
                          />
                        </div>

                        {rec.supportingData && (
                          <div className="text-[11px] text-neutral-600 flex flex-wrap gap-x-3 gap-y-1">
                            <span className="font-semibold text-neutral-700">{t(language, 'supportingDataLabel')}:</span>
                            <span>N: {rec.supportingData.targetN}</span>
                            <span>P: {rec.supportingData.targetP}</span>
                            <span>K: {rec.supportingData.targetK}</span>
                            <span>pH: {rec.supportingData.targetPh}</span>
                            <span>Temp: {rec.supportingData.targetTemp}</span>
                            <span>RH: {rec.supportingData.targetHumidity}</span>
                            <span>Rain: {rec.supportingData.targetRainfall}</span>
                          </div>
                        )}

                        {Array.isArray(rec.reasons) && rec.reasons.length > 0 && (
                          <ul className="space-y-1 text-xs text-neutral-700 pt-1 border-t border-neutral-200/70">
                            {rec.reasons.slice(0, 5).map((r: string, idx: number) => (
                              <li key={idx} className="flex items-start gap-1.5">
                                <CheckCircle2 className="w-3.5 h-3.5 text-green-600 shrink-0 mt-0.5" />
                                <span>{r}</span>
                              </li>
                            ))}
                          </ul>
                        )}

                        {rec.sowingWindow && (
                          <p className="text-[11px] text-neutral-600">
                            <strong>Sowing Window:</strong> {rec.sowingWindow} · <strong>{t(language, 'durationLabel')}:</strong> {rec.duration}
                          </p>
                        )}

                        {rec.detailedCultivation && (
                          <details className="rounded-lg border border-neutral-200 bg-white p-2.5 text-xs">
                            <summary className="font-semibold text-neutral-800 cursor-pointer">
                              {t(language, 'cultivationGuidance')} (10-Point Agronomic Plan)
                            </summary>
                            <div className="mt-2 grid sm:grid-cols-2 gap-2 text-[11px] text-neutral-700">
                              <p><strong>Land Prep:</strong> {rec.detailedCultivation.landPreparation}</p>
                              <p><strong>Seed / Variety:</strong> {rec.detailedCultivation.seedVarietyGuidance}</p>
                              <p><strong>Sowing:</strong> {rec.detailedCultivation.sowingMethodTiming}</p>
                              <p><strong>Fertilizer (Soil-Test):</strong> {rec.detailedCultivation.fertilizerGuidance}</p>
                              <p><strong>Irrigation:</strong> {rec.detailedCultivation.irrigationSchedule}</p>
                              <p><strong>Growth Stages:</strong> {rec.detailedCultivation.growthStages}</p>
                              <p><strong>Weed Mgmt:</strong> {rec.detailedCultivation.weedManagement}</p>
                              <p><strong>Pest/Disease Care:</strong> {rec.detailedCultivation.pestDiseasePrevention}</p>
                              <p><strong>Harvesting:</strong> {rec.detailedCultivation.harvestingPeriod}</p>
                              <p><strong>Post-Harvest:</strong> {rec.detailedCultivation.postHarvestGuidance}</p>
                            </div>
                          </details>
                        )}
                      </div>
                    );
                  })}
                </div>

                {/* Weather-Based Agricultural Advisory */}
                {Array.isArray(result.weatherAdvisory) && result.weatherAdvisory.length > 0 && (
                  <div className="pt-3 border-t border-neutral-200 space-y-2">
                    <p className="text-xs font-semibold uppercase tracking-wider text-neutral-500">
                      {t(language, 'weatherAdvisoryTitle')}
                    </p>
                    <div className="space-y-2">
                      {result.weatherAdvisory.map((adv: any, i: number) => (
                        <div key={i} className="rounded-xl border border-neutral-200 bg-neutral-50 p-3 text-xs">
                          <p className="font-semibold text-neutral-900">{adv.title}</p>
                          <p className="mt-0.5 text-neutral-700">{adv.detail}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Transparent Scoring Distinction & All 33 Evaluated Crops */}
                {result.scoringMethod && (
                  <p className="text-[11px] text-neutral-500 bg-neutral-50 border border-neutral-200 rounded-lg px-3 py-2">
                    {result.scoringMethod}
                  </p>
                )}

                {Array.isArray(result.allEvaluatedCrops) && result.allEvaluatedCrops.length > 0 && (
                  <div className="pt-3 border-t border-neutral-200 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="text-xs text-neutral-600">
                        Evaluated <strong>{result.allEvaluatedCrops.length}</strong> crops:
                        {result.tierCounts && (
                          <span className="ml-2">
                            A (High): <strong>{result.tierCounts.A}</strong> · B (Mod): <strong>{result.tierCounts.B}</strong> · C (Low): <strong>{result.tierCounts.C}</strong> · D (Unsuitable): <strong>{result.tierCounts.D}</strong>
                          </span>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => setShowAllCrops((v) => !v)}
                        className="rounded-lg border border-neutral-300 bg-white hover:bg-neutral-100 px-3 py-1.5 text-xs font-medium cursor-pointer"
                      >
                        {showAllCrops ? 'Hide All Evaluated Crops' : `View All ${result.allEvaluatedCrops.length} Evaluated Crops`}
                      </button>
                    </div>

                    {showAllCrops && (
                      <div className="space-y-2.5">
                        <div className="flex flex-wrap gap-1.5 text-[11px]">
                          {(['ALL', 'A', 'B', 'C', 'D'] as const).map((tier) => (
                            <button
                              key={tier}
                              type="button"
                              onClick={() => setTierFilter(tier)}
                              className={`px-2.5 py-1 rounded-full border cursor-pointer ${
                                tierFilter === tier
                                  ? 'bg-neutral-950 text-white border-neutral-950'
                                  : 'bg-white text-neutral-700 border-neutral-300 hover:bg-neutral-100'
                              }`}
                            >
                              {tier === 'ALL' ? 'All' : `Tier ${tier}`}
                            </button>
                          ))}
                        </div>
                        <div className="max-h-96 overflow-y-auto space-y-2 pr-1">
                          {result.allEvaluatedCrops
                            .filter((c: any) => tierFilter === 'ALL' || c.tier === tierFilter)
                            .map((c: any) => (
                              <div key={c.crop} className="rounded-lg border border-neutral-200 bg-neutral-50 p-2.5 text-xs space-y-1">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <span className="font-semibold text-neutral-950">
                                    #{c.rank} {translateCrop(language, c.crop).label} ({c.category})
                                  </span>
                                  <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-white border border-neutral-200">
                                    Tier {c.tier}: {c.tierLabel} · Score {c.researchScore}%
                                  </span>
                                </div>
                                <p className="text-[11px] text-neutral-600">{c.sowingWindow} · {c.duration}</p>
                                {Array.isArray(c.limitations) && c.limitations.length > 0 && (
                                  <p className="text-[11px] text-amber-800">{c.limitations.join(' ')}</p>
                                )}
                              </div>
                            ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* Research Sources & Reference Links */}
                {Array.isArray(result.sources) && result.sources.length > 0 && (
                  <div className="pt-3 border-t border-neutral-200 space-y-2">
                    <p className="text-xs font-semibold uppercase tracking-wider text-neutral-500">
                      {t(language, 'sourcesLabel')}
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {result.sources.map((src: { org?: string; name?: string; url: string; scope?: string }, i: number) => (
                        <a
                          key={i}
                          href={src.url}
                          target="_blank"
                          rel="noreferrer"
                          title={src.scope || ''}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-200 bg-neutral-50 hover:bg-neutral-100 px-3 py-1.5 text-xs text-neutral-800 transition"
                        >
                          <span>{src.org || src.name}</span>
                          <ExternalLink className="w-3 h-3 text-neutral-500" />
                        </a>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
