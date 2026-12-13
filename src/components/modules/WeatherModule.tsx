import React, { useMemo, useState } from 'react';
import {
  MapPin,
  Plus,
  Settings2,
  Sun,
  Cloud,
  CloudRain,
  CloudSun,
  Moon,
  Droplets,
  Wind,
  Gauge,
  Thermometer,
  Sunrise,
  AlertTriangle,
  CheckCircle2,
  X,
  Loader2,
  Trash2,
  RefreshCw,
  Navigation,
} from 'lucide-react';
import { LanguageCode, LocationInfo, WeatherForecast } from '../../types';
import { t } from '../../i18n/translations';
import { api } from '../../utils/api';

interface WeatherModuleProps {
  language: LanguageCode;
  location: LocationInfo;
  weather: WeatherForecast | null;
  tempUnit: 'C' | 'F';
  onTempUnitChange: (unit: 'C' | 'F') => void;
  onWeatherLoaded: (w: WeatherForecast, loc?: LocationInfo) => void;
}

type VisualMode = 'live' | 'sunny' | 'rainy' | 'cloudy' | 'night';

const ConditionMiniIcon: React.FC<{ icon: string; className?: string }> = ({ icon, className = 'w-5 h-5' }) => {
  if (icon === 'rain' || icon === 'heavy-rain' || icon === 'drizzle' || icon === 'storm') {
    return <CloudRain className={`${className} text-sky-200`} />;
  }
  if (icon === 'moon' || icon === 'cloud-night') {
    return <Moon className={`${className} text-amber-200`} />;
  }
  if (icon === 'partly-cloudy' || icon === 'cloud' || icon === 'fog') {
    return <CloudSun className={`${className} text-white`} />;
  }
  return <Sun className={`${className} text-amber-300`} />;
};

export const WeatherModule: React.FC<WeatherModuleProps> = ({
  language,
  location,
  weather,
  tempUnit,
  onTempUnitChange,
  onWeatherLoaded,
}) => {
  const [visualMode, setVisualMode] = useState<VisualMode>('live');
  const [cityModalOpen, setCityModalOpen] = useState(false);
  const [unitMenuOpen, setUnitMenuOpen] = useState(false);
  const [cityInput, setCityInput] = useState('');
  const [loadingCity, setLoadingCity] = useState(false);
  const [error, setError] = useState('');
  const [savedCities, setSavedCities] = useState<Array<{ name: string; lat: number; lon: number }>>(() => {
    try {
      const raw = localStorage.getItem('farm_assist_saved_cities');
      if (raw) return JSON.parse(raw);
    } catch {
      // ignore
    }
    return [
      { name: 'Mahadevapura, Bengaluru', lat: 12.9901, lon: 77.7119 },
      { name: 'Mandya, Karnataka', lat: 12.5218, lon: 76.8951 },
      { name: 'Nashik, Maharashtra', lat: 19.9975, lon: 73.7898 },
    ];
  });

  const convertTemp = (c: number) => (tempUnit === 'F' ? Math.round((c * 9) / 5 + 32) : Math.round(c));

  const activeState: 'sunny' | 'rainy' | 'cloudy' | 'night' = useMemo(() => {
    if (visualMode !== 'live') return visualMode;
    return weather?.current?.state || 'sunny';
  }, [visualMode, weather]);

  const displayData = useMemo(() => {
    const base = weather;
    if (!base) {
      return {
        locationName: 'Mahadevapura, Bengaluru',
        tempC: 28,
        highC: 30,
        lowC: 19,
        condition: 'Sunny',
        aqi: 42,
        aqiCategory: 'Good',
        uvIndex: 7.2,
        humidity: 54,
        feelsLikeC: 29,
        windKmh: 11,
        pressureHpa: 1013,
        sunrise: '06:24',
        sunset: '18:02',
        hourly: Array.from({ length: 12 }, (_, i) => ({
          hourLabel: i === 0 ? 'Now' : `${String((9 + i) % 24).padStart(2, '0')}:00`,
          tempC: 26 + (i % 4),
          rainProb: 10,
          icon: 'sun',
        })),
        daily: [
          { dayName: 'Today', tempMaxC: 30, tempMinC: 19, rainProb: 10, icon: 'sun', rainMm: 0 },
          { dayName: 'Tue', tempMaxC: 29, tempMinC: 19, rainProb: 15, icon: 'partly-cloudy', rainMm: 0.5 },
          { dayName: 'Wed', tempMaxC: 27, tempMinC: 18, rainProb: 65, icon: 'rain', rainMm: 8.4 },
          { dayName: 'Thu', tempMaxC: 26, tempMinC: 18, rainProb: 75, icon: 'rain', rainMm: 14.2 },
          { dayName: 'Fri', tempMaxC: 28, tempMinC: 19, rainProb: 25, icon: 'partly-cloudy', rainMm: 1.0 },
          { dayName: 'Sat', tempMaxC: 30, tempMinC: 20, rainProb: 10, icon: 'sun', rainMm: 0 },
          { dayName: 'Sun', tempMaxC: 31, tempMinC: 20, rainProb: 5, icon: 'sun', rainMm: 0 },
        ],
        warnings: [] as string[],
        suggestions: ['Favorable calm conditions for spraying and top-dressing.'],
      };
    }

    // Override visual hero condition when user tests Sunny/Rainy/Cloudy/Night preview modes
    const modeOverrides: Record<Exclude<VisualMode, 'live'>, { condition: string; tempC?: number; icon: string }> = {
      sunny: { condition: 'Sunny', icon: 'sun' },
      rainy: { condition: 'Rainy', tempC: Math.min(base.current.tempC, 22), icon: 'rain' },
      cloudy: { condition: 'Partly Cloudy', icon: 'partly-cloudy' },
      night: { condition: 'Clear Night', tempC: Math.min(base.current.tempC, 20), icon: 'moon' },
    };

    const ov = visualMode === 'live' ? null : modeOverrides[visualMode];
    return {
      locationName: base.locationName,
      tempC: ov?.tempC ?? base.current.tempC,
      highC: base.current.highC,
      lowC: base.current.lowC,
      condition: ov?.condition ?? base.current.condition,
      aqi: base.current.aqi ?? 42,
      aqiCategory: base.current.aqiCategory === 'Unavailable' ? 'Good' : base.current.aqiCategory,
      uvIndex: base.current.uvIndex,
      humidity: visualMode === 'rainy' ? Math.max(base.current.humidity, 88) : base.current.humidity,
      feelsLikeC: base.current.feelsLikeC,
      windKmh: base.current.windKmh,
      windDirection: base.current.windDirection || 'NE',
      cloudCover: base.current.cloudCover ?? 20,
      precipitationMm: base.current.precipitationMm ?? 0,
      pressureHpa: base.current.pressureHpa,
      sunrise: base.current.sunrise,
      sunset: base.current.sunset,
      sourceLabel: base.sourceLabel || 'Open-Meteo Weather API',
      fallbackNote: base.fallbackNote,
      fetchedAt: base.fetchedAt,
      timezone: base.timezone,
      hourly:
        visualMode === 'rainy'
          ? base.hourly.map((h) => ({ ...h, icon: 'rain' }))
          : visualMode === 'sunny'
          ? base.hourly.map((h) => ({ ...h, icon: 'sun' }))
          : base.hourly,
      daily: base.daily,
      rainNext48HoursMm: base.farmingAdvisory.rainNext48HoursMm ?? 0,
      rainNext48HoursMaxProb: base.farmingAdvisory.rainNext48HoursMaxProb ?? 0,
      sprayingStatus: base.farmingAdvisory.sprayingStatus,
      irrigationStatus: base.farmingAdvisory.irrigationStatus,
      warnings: base.farmingAdvisory.warnings,
      suggestions: base.farmingAdvisory.suggestions,
    };
  }, [weather, visualMode]);

  // Compute global min/max across 7-day forecast for proportional MIUI range bars
  const weekMin = Math.min(...displayData.daily.map((d) => d.tempMinC));
  const weekMax = Math.max(...displayData.daily.map((d) => d.tempMaxC));
  const weekSpan = Math.max(1, weekMax - weekMin);

  const handleSearchCity = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cityInput.trim()) return;
    setLoadingCity(true);
    setError('');
    try {
      const geo = await api.searchLocation(cityInput.trim());
      const w = await api.getWeather({ lat: geo.latitude, lon: geo.longitude, name: geo.fullLabel });
      onWeatherLoaded(w, {
        pincode: geo.pincode,
        area: geo.area,
        district: geo.district,
        state: geo.state,
        fullLabel: geo.fullLabel,
        latitude: geo.latitude,
        longitude: geo.longitude,
      });
      const updated = [
        { name: geo.fullLabel, lat: geo.latitude, lon: geo.longitude },
        ...savedCities.filter((c) => c.name !== geo.fullLabel),
      ].slice(0, 6);
      setSavedCities(updated);
      localStorage.setItem('farm_assist_saved_cities', JSON.stringify(updated));
      setCityInput('');
      setCityModalOpen(false);
    } catch (err: any) {
      setError(err.message || 'Could not find city or pincode.');
    } finally {
      setLoadingCity(false);
    }
  };

  const selectSavedCity = async (city: { name: string; lat: number; lon: number }) => {
    setLoadingCity(true);
    setError('');
    try {
      const w = await api.getWeather({ lat: city.lat, lon: city.lon, name: city.name });
      onWeatherLoaded(w, {
        area: city.name.split(',')[0],
        fullLabel: city.name,
        latitude: city.lat,
        longitude: city.lon,
      });
      setCityModalOpen(false);
    } catch (err: any) {
      setError(err.message || 'Failed to load weather');
    } finally {
      setLoadingCity(false);
    }
  };

  const handleUseMyLocation = () => {
    if (!navigator.geolocation) {
      setError('Browser geolocation is not supported.');
      return;
    }
    setLoadingCity(true);
    setError('');
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        try {
          const lat = pos.coords.latitude;
          const lon = pos.coords.longitude;
          const rev = await fetch(`/api/location/reverse?lat=${lat}&lon=${lon}`).then((r) => r.json());
          const w = await api.getWeather({ lat, lon, name: rev.fullLabel });
          onWeatherLoaded(w, {
            area: rev.area || 'Current Location',
            district: rev.district,
            state: rev.state,
            fullLabel: rev.fullLabel,
            latitude: lat,
            longitude: lon,
          });
          setCityModalOpen(false);
        } catch (err: any) {
          setError(err.message || 'Unable to load weather for your GPS location.');
        } finally {
          setLoadingCity(false);
        }
      },
      (geoErr) => {
        setError(geoErr.message || 'Location permission denied.');
        setLoadingCity(false);
      },
      { timeout: 8000 }
    );
  };

  const handleManualRefresh = async () => {
    setLoadingCity(true);
    setError('');
    try {
      const sp = new URLSearchParams({
        lat: String(location.latitude),
        lon: String(location.longitude),
        name: location.fullLabel,
        refresh: 'true',
      });
      const res = await fetch(`/api/weather?${sp.toString()}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Weather refresh failed.');
      onWeatherLoaded(data);
    } catch (err: any) {
      setError(err.message || 'Unable to refresh weather.');
    } finally {
      setLoadingCity(false);
    }
  };

  const bgGradient =
    activeState === 'rainy'
      ? 'from-slate-800 via-slate-700 to-slate-950'
      : activeState === 'night'
      ? 'from-slate-950 via-indigo-950 to-slate-900'
      : activeState === 'cloudy'
      ? 'from-sky-600 via-slate-500 to-blue-800'
      : 'from-sky-400 via-blue-500 to-blue-700';

  const rainStreaks = useMemo(
    () =>
      Array.from({ length: 34 }, (_, i) => ({
        left: `${(i * 3.1) % 100}%`,
        height: `${24 + (i % 5) * 10}px`,
        duration: `${0.75 + (i % 6) * 0.14}s`,
        delay: `${(i % 7) * -0.25}s`,
      })),
    []
  );

  const cityShortName = (displayData.locationName || location.area || 'Mahadevapura').split(',')[0];

  return (
    <div className="min-h-screen bg-neutral-100 py-6 px-3 sm:px-6">
      {/* Preview Switcher Bar */}
      <div className="max-w-3xl mx-auto mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-neutral-200 bg-white px-4 py-3 shadow-sm">
        <span className="text-xs font-semibold uppercase tracking-wider text-neutral-600">
          {t(language, 'weatherSwitcherLabel')}
        </span>
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              ['live', t(language, 'weatherLiveApi')],
              ['sunny', t(language, 'weatherSunny')],
              ['rainy', t(language, 'weatherRainy')],
              ['cloudy', t(language, 'weatherPartlyCloudy')],
              ['night', t(language, 'weatherNight')],
            ] as Array<[VisualMode, string]>
          ).map(([mode, label]) => (
            <button
              key={mode}
              type="button"
              onClick={() => setVisualMode(mode)}
              className={`px-3 py-1 rounded-full text-xs font-medium transition cursor-pointer ${
                visualMode === mode
                  ? 'bg-neutral-950 text-white'
                  : 'bg-neutral-100 text-neutral-700 hover:bg-neutral-200'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* MIUI-INSPIRED FULL-SCREEN WEATHER SHELL */}
      <div
        className={`relative max-w-3xl mx-auto rounded-3xl overflow-hidden bg-gradient-to-b ${bgGradient} text-white shadow-2xl transition-all duration-700`}
      >
        {/* Dynamic Animated Atmospheric Graphics */}
        {activeState === 'sunny' && (
          <div className="pointer-events-none absolute -top-24 -right-16 w-80 h-80">
            <div className="w-full h-full rounded-full bg-amber-300/30 blur-3xl weather-sun-glow" />
            <div className="absolute inset-12 rounded-full bg-gradient-to-br from-amber-200 to-amber-400 opacity-85 shadow-[0_0_90px_rgba(253,224,71,0.7)]" />
          </div>
        )}

        {activeState === 'rainy' && (
          <>
            {/* Dark Layered Overcast Clouds */}
            <div className="pointer-events-none absolute top-0 inset-x-0 h-44 bg-gradient-to-b from-slate-950/60 to-transparent" />
            <div className="pointer-events-none absolute -top-10 left-8 w-64 h-28 rounded-full bg-slate-600/40 blur-2xl weather-cloud-drift" />
            <div className="pointer-events-none absolute top-4 right-4 w-72 h-28 rounded-full bg-slate-800/50 blur-2xl weather-cloud-drift" />
            {/* Falling Diagonal Rain Streaks */}
            <div className="pointer-events-none absolute inset-0 overflow-hidden">
              {rainStreaks.map((s, idx) => (
                <span
                  key={idx}
                  className="weather-rain-streak"
                  style={{
                    left: s.left,
                    height: s.height,
                    animationDuration: s.duration,
                    animationDelay: s.delay,
                  }}
                />
              ))}
            </div>
          </>
        )}

        {activeState === 'cloudy' && (
          <div className="pointer-events-none absolute inset-x-0 top-0 h-56 overflow-hidden">
            <div className="absolute top-6 left-8 w-56 h-20 rounded-full bg-white/25 blur-xl weather-cloud-drift" />
            <div className="absolute top-14 right-10 w-64 h-24 rounded-full bg-white/20 blur-xl weather-cloud-drift" />
          </div>
        )}

        {activeState === 'night' && (
          <div className="pointer-events-none absolute inset-0 overflow-hidden">
            {[
              ['12%', '18%'],
              ['26%', '12%'],
              ['48%', '9%'],
              ['66%', '16%'],
              ['82%', '11%'],
              ['18%', '32%'],
              ['74%', '28%'],
            ].map(([left, top], i) => (
              <span
                key={i}
                className="weather-star absolute w-1 h-1 rounded-full bg-white"
                style={{ left, top, animationDelay: `${i * 0.45}s` }}
              />
            ))}
            <div className="absolute top-12 right-12 w-16 h-16 rounded-full bg-amber-100/90 shadow-[0_0_40px_rgba(254,243,199,0.45)]">
              <div className="w-14 h-14 rounded-full bg-slate-950 -translate-x-3 -translate-y-1" />
            </div>
          </div>
        )}

        {/* Foreground Content */}
        <div className="relative z-10 p-5 sm:p-8 space-y-7">
          {/* Top Bar */}
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setCityModalOpen(true)}
              className="inline-flex items-center gap-2 rounded-full bg-white/15 hover:bg-white/25 backdrop-blur-md px-3.5 py-2 text-sm font-medium transition cursor-pointer"
            >
              <MapPin className="w-4 h-4" />
              <span>{cityShortName}</span>
            </button>

            <div className="flex items-center gap-2 relative">
              <button
                type="button"
                onClick={handleManualRefresh}
                aria-label="Refresh weather data"
                title="Refresh weather"
                className="p-2 rounded-full bg-white/15 hover:bg-white/25 backdrop-blur-md transition cursor-pointer"
              >
                <RefreshCw className={`w-4 h-4 ${loadingCity ? 'animate-spin' : ''}`} />
              </button>
              <button
                type="button"
                onClick={() => setCityModalOpen(true)}
                aria-label="Manage Saved Cities"
                className="p-2 rounded-full bg-white/15 hover:bg-white/25 backdrop-blur-md transition cursor-pointer"
              >
                <Plus className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setUnitMenuOpen((v) => !v)}
                aria-label="Unit Settings"
                className="p-2 rounded-full bg-white/15 hover:bg-white/25 backdrop-blur-md transition cursor-pointer"
              >
                <Settings2 className="w-4 h-4" />
              </button>

              {unitMenuOpen && (
                <div className="absolute right-0 top-11 w-44 rounded-2xl bg-neutral-950/90 backdrop-blur-md border border-white/15 p-2 shadow-xl z-30">
                  <p className="px-2 py-1 text-[11px] uppercase tracking-wider text-neutral-400">
                    {t(language, 'weatherTempUnit')}
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      onTempUnitChange('C');
                      setUnitMenuOpen(false);
                    }}
                    className={`w-full text-left px-3 py-1.5 rounded-lg text-xs cursor-pointer ${
                      tempUnit === 'C' ? 'bg-white text-neutral-950 font-semibold' : 'text-white hover:bg-white/10'
                    }`}
                  >
                    {t(language, 'weatherCelsius')}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onTempUnitChange('F');
                      setUnitMenuOpen(false);
                    }}
                    className={`w-full text-left px-3 py-1.5 rounded-lg text-xs mt-1 cursor-pointer ${
                      tempUnit === 'F' ? 'bg-white text-neutral-950 font-semibold' : 'text-white hover:bg-white/10'
                    }`}
                  >
                    {t(language, 'weatherFahrenheit')}
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Hero Section */}
          <div className="text-center py-4">
            <p className="text-xs uppercase tracking-widest text-white/75">{displayData.locationName}</p>
            {(displayData as any).fetchedAt && (
              <p className="mt-1 text-[11px] text-white/70">
                {t(language, 'weatherLastUpdated')}: {new Date((displayData as any).fetchedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                {(displayData as any).timezone ? ` (${(displayData as any).timezone})` : ''}
              </p>
            )}
            <div className="mt-2 text-8xl sm:text-9xl font-extralight tracking-tighter leading-none">
              {convertTemp(displayData.tempC)}°
            </div>
            <p className="mt-2 text-xl font-medium">{displayData.condition}</p>
            <p className="mt-1 text-sm text-white/85">
              {convertTemp(displayData.highC)}° / {convertTemp(displayData.lowC)}°
            </p>
            <div className="mt-3 inline-flex items-center gap-2 rounded-full bg-white/15 backdrop-blur-md border border-white/20 px-4 py-1 text-xs font-medium">
              <span className="w-2 h-2 rounded-full bg-green-400" />
              <span>
                AQI {displayData.aqi} · {displayData.aqiCategory}
              </span>
            </div>
          </div>

          {/* 24-Hour Horizontal Forecast Strip */}
          <div className="relative rounded-2xl bg-white/15 backdrop-blur-md border border-white/20 p-4">
            {activeState === 'rainy' && (
              <div className="pointer-events-none absolute -top-0.5 left-10 right-10 h-0.5 bg-sky-200/60 rounded-full weather-ripple" />
            )}
            <p className="text-xs font-medium uppercase tracking-wider text-white/75 mb-3">
              {t(language, 'weatherHourlyTitle')}
            </p>
            <div className="flex gap-4 overflow-x-auto no-scrollbar pb-1">
              {displayData.hourly.map((slot, idx) => (
                <div key={idx} className="flex flex-col items-center min-w-[54px] shrink-0 gap-2">
                  <span className="text-xs text-white/80">
                    {slot.hourLabel === 'Now' ? t(language, 'weatherNow') : slot.hourLabel}
                  </span>
                  <ConditionMiniIcon icon={slot.icon} className="w-5 h-5" />
                  <span className="text-sm font-medium">{convertTemp(slot.tempC)}°</span>
                  <span className="text-[10px] text-sky-100/80">{slot.rainProb}%</span>
                </div>
              ))}
            </div>
          </div>

          {/* 7-Day Forecast List with Min/Max Temperature Range Bar */}
          <div className="relative rounded-2xl bg-white/15 backdrop-blur-md border border-white/20 p-4 space-y-3">
            {activeState === 'rainy' && (
              <div className="pointer-events-none absolute -top-0.5 left-14 right-14 h-0.5 bg-sky-200/60 rounded-full weather-ripple" />
            )}
            <p className="text-xs font-medium uppercase tracking-wider text-white/75">
              {t(language, 'weatherDailyTitle')}
            </p>
            <div className="space-y-2.5">
              {displayData.daily.map((day, idx) => {
                const leftPct = ((day.tempMinC - weekMin) / weekSpan) * 100;
                const widthPct = Math.max(12, ((day.tempMaxC - day.tempMinC) / weekSpan) * 100);
                return (
                  <div key={idx} className="grid grid-cols-12 items-center gap-2 text-sm">
                    <span className="col-span-3 font-medium">
                      {day.dayName === 'Today' ? t(language, 'weatherToday') : day.dayName}
                    </span>
                    <div className="col-span-2 flex items-center gap-1.5">
                      <ConditionMiniIcon icon={day.icon} className="w-4 h-4" />
                      <span className="text-xs text-sky-100/85">{day.rainProb}%</span>
                    </div>
                    <span className="col-span-2 text-right text-xs text-white/75">
                      {convertTemp(day.tempMinC)}°
                    </span>
                    <div className="col-span-3 h-1.5 rounded-full bg-white/20 relative overflow-hidden">
                      <div
                        className="absolute top-0 bottom-0 rounded-full bg-gradient-to-r from-sky-200 to-amber-300"
                        style={{ left: `${leftPct}%`, width: `${Math.min(100 - leftPct, widthPct)}%` }}
                      />
                    </div>
                    <span className="col-span-2 text-right font-medium">
                      {convertTemp(day.tempMaxC)}°
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* 2-Column Detail Grid */}
          <div className="grid grid-cols-2 gap-3.5">
            <div className="rounded-2xl bg-white/15 backdrop-blur-md border border-white/20 p-4">
              <div className="flex items-center gap-1.5 text-xs text-white/75">
                <Sun className="w-3.5 h-3.5" />
                <span>{t(language, 'weatherUvIndex')}</span>
              </div>
              <p className="mt-2 text-2xl font-light">{displayData.uvIndex}</p>
              <p className="text-xs text-white/75">
                {displayData.uvIndex >= 7 ? t(language, 'weatherUvHigh') : t(language, 'weatherUvMod')}
              </p>
            </div>

            <div className="rounded-2xl bg-white/15 backdrop-blur-md border border-white/20 p-4">
              <div className="flex items-center gap-1.5 text-xs text-white/75">
                <Droplets className="w-3.5 h-3.5" />
                <span>{t(language, 'weatherHumidity')}</span>
              </div>
              <p className="mt-2 text-2xl font-light">{displayData.humidity}%</p>
              <p className="text-xs text-white/75">
                {displayData.humidity >= 80 ? t(language, 'weatherHumHigh') : t(language, 'weatherHumBalanced')}
              </p>
            </div>

            <div className="rounded-2xl bg-white/15 backdrop-blur-md border border-white/20 p-4">
              <div className="flex items-center gap-1.5 text-xs text-white/75">
                <Thermometer className="w-3.5 h-3.5" />
                <span>{t(language, 'weatherRealFeel')}</span>
              </div>
              <p className="mt-2 text-2xl font-light">{convertTemp(displayData.feelsLikeC)}°</p>
              <p className="text-xs text-white/75">{t(language, 'weatherRealFeelDesc')}</p>
            </div>

            <div className="rounded-2xl bg-white/15 backdrop-blur-md border border-white/20 p-4">
              <div className="flex items-center gap-1.5 text-xs text-white/75">
                <Wind className="w-3.5 h-3.5" />
                <span>{t(language, 'weatherWind')}</span>
              </div>
              <p className="mt-2 text-2xl font-light">
                {displayData.windKmh} km/h{' '}
                <span className="text-base font-medium">{(displayData as any).windDirection || ''}</span>
              </p>
              <p className="text-xs text-white/75">
                {displayData.windKmh >= 20 ? t(language, 'weatherWindHigh') : t(language, 'weatherWindSafe')}
              </p>
            </div>

            <div className="rounded-2xl bg-white/15 backdrop-blur-md border border-white/20 p-4">
              <div className="flex items-center gap-1.5 text-xs text-white/75">
                <Sunrise className="w-3.5 h-3.5" />
                <span>{t(language, 'weatherSunArc')}</span>
              </div>
              {/* Daylight Arc */}
              <svg viewBox="0 0 140 48" className="w-full h-11 mt-1">
                <path d="M10 40 A60 44 0 0 1 130 40" stroke="rgba(255,255,255,0.35)" strokeWidth="2" fill="none" strokeDasharray="3 3" />
                <circle cx="72" cy="14" r="5" fill="#FDE047" />
              </svg>
              <div className="flex justify-between text-xs font-medium">
                <span>↑ {displayData.sunrise}</span>
                <span>↓ {displayData.sunset}</span>
              </div>
            </div>

            <div className="rounded-2xl bg-white/15 backdrop-blur-md border border-white/20 p-4">
              <div className="flex items-center gap-1.5 text-xs text-white/75">
                <Gauge className="w-3.5 h-3.5" />
                <span>{t(language, 'weatherPressureCloud')}</span>
              </div>
              <p className="mt-2 text-2xl font-light">{displayData.pressureHpa} hPa</p>
              <p className="text-xs text-white/75">
                {t(language, 'weatherCloudCover')}: {(displayData as any).cloudCover ?? 20}% · {t(language, 'weatherRainLabel')}: {(displayData as any).precipitationMm ?? 0} mm
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Farming Weather Suggestions & Warnings Card */}
      <div className="max-w-3xl mx-auto mt-6 rounded-2xl border border-neutral-200 bg-white p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-semibold text-neutral-950">
            {t(language, 'weatherAdvisoryTitle')} — {displayData.locationName}
          </h2>
          {(displayData as any).sourceLabel && (
            <span className="text-[11px] font-medium text-neutral-500">
              {t(language, 'weatherSourceLabel')}: {(displayData as any).sourceLabel}
            </span>
          )}
        </div>

        {(displayData as any).fallbackNote && (
          <p className="text-xs text-neutral-600 bg-neutral-100 border border-neutral-200 rounded-lg px-3 py-2">
            {(displayData as any).fallbackNote}
          </p>
        )}

        {error && (
          <div role="alert" className="rounded-xl border border-red-300 bg-red-50 p-3 text-xs text-red-800">
            {error}
          </div>
        )}

        {/* Rule-based 48h rain, Irrigation, and Spraying suitability cards */}
        <div className="grid sm:grid-cols-3 gap-3 text-xs">
          <div className="rounded-xl border border-neutral-200 bg-neutral-50 p-3">
            <p className="font-semibold text-neutral-900">{t(language, 'weatherNext48Rain')}</p>
            <p className="mt-1 text-base font-semibold text-neutral-950">
              {(displayData as any).rainNext48HoursMm ?? 0} mm
            </p>
            <p className="text-neutral-600">{t(language, 'weatherPeakProb')}: {(displayData as any).rainNext48HoursMaxProb ?? 0}%</p>
          </div>
          {(displayData as any).irrigationStatus && (
            <div className="rounded-xl border border-neutral-200 bg-neutral-50 p-3">
              <p className={`font-semibold ${(displayData as any).irrigationStatus.suitable ? 'text-green-700' : 'text-amber-700'}`}>
                {t(language, (displayData as any).irrigationStatus.suitable ? 'weatherGoodIrrig' : 'weatherDelayIrrig')}
              </p>
              <p className="mt-1 text-neutral-600">{(displayData as any).irrigationStatus.reason}</p>
            </div>
          )}
          {(displayData as any).sprayingStatus && (
            <div className="rounded-xl border border-neutral-200 bg-neutral-50 p-3">
              <p className={`font-semibold ${(displayData as any).sprayingStatus.suitable ? 'text-green-700' : 'text-amber-700'}`}>
                {t(language, (displayData as any).sprayingStatus.suitable ? 'weatherGoodSpray' : 'weatherPoorSpray')}
              </p>
              <p className="mt-1 text-neutral-600">{(displayData as any).sprayingStatus.reason}</p>
            </div>
          )}
        </div>
        {displayData.warnings.length > 0 && (
          <div className="space-y-2">
            {displayData.warnings.map((w, i) => (
              <div key={i} className="flex items-start gap-2.5 rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950">
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <span>{w}</span>
              </div>
            ))}
          </div>
        )}
        <div className="space-y-2">
          {displayData.suggestions.map((s, i) => (
            <div key={i} className="flex items-start gap-2.5 rounded-xl border border-neutral-200 bg-neutral-50 p-3 text-sm text-neutral-800">
              <CheckCircle2 className="w-4 h-4 text-green-600 shrink-0 mt-0.5" />
              <span>{s}</span>
            </div>
          ))}
        </div>
      </div>

      {/* Saved Cities & Search Modal */}
      {cityModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white text-neutral-950 rounded-2xl max-w-md w-full p-6 space-y-4 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-semibold">{t(language, 'weatherManageCities')}</h3>
              <button
                type="button"
                aria-label={t(language, 'closeBtn')}
                onClick={() => setCityModalOpen(false)}
                className="p-1.5 rounded-lg hover:bg-neutral-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSearchCity} className="flex gap-2">
              <input
                type="text"
                value={cityInput}
                onChange={(e) => setCityInput(e.target.value)}
                placeholder={t(language, 'weatherAddCityPlaceholder')}
                className="flex-1 rounded-xl border border-neutral-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-neutral-950"
              />
              <button
                type="submit"
                disabled={loadingCity}
                className="rounded-xl bg-neutral-950 text-white text-sm font-medium px-4 py-2 cursor-pointer disabled:opacity-50"
              >
                {loadingCity ? <Loader2 className="w-4 h-4 animate-spin" /> : t(language, 'addBtn')}
              </button>
            </form>
            <button
              type="button"
              onClick={handleUseMyLocation}
              disabled={loadingCity}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl border border-neutral-300 bg-neutral-50 hover:bg-neutral-100 text-xs font-medium py-2 px-3 cursor-pointer"
            >
              <Navigation className="w-3.5 h-3.5 text-green-600" />
              <span>{t(language, 'weatherUseMyGps')}</span>
            </button>
            {error && <p className="text-xs text-red-600">{error}</p>}

            <div className="space-y-2">
              <p className="text-xs font-medium text-neutral-500 uppercase tracking-wider">{t(language, 'weatherSavedLocations')}</p>
              {savedCities.map((c) => (
                <div
                  key={c.name}
                  className="flex items-center justify-between rounded-xl border border-neutral-200 px-3.5 py-2.5 hover:bg-neutral-50"
                >
                  <button
                    type="button"
                    onClick={() => selectSavedCity(c)}
                    className="flex items-center gap-2 text-sm font-medium text-left flex-1 cursor-pointer"
                  >
                    <MapPin className="w-4 h-4 text-green-600 shrink-0" />
                    <span>{c.name}</span>
                  </button>
                  {savedCities.length > 1 && (
                    <button
                      type="button"
                      onClick={() => {
                        const next = savedCities.filter((x) => x.name !== c.name);
                        setSavedCities(next);
                        localStorage.setItem('farm_assist_saved_cities', JSON.stringify(next));
                      }}
                      className="p-1 text-neutral-400 hover:text-red-600 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
