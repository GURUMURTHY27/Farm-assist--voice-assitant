import React, { useEffect, useState } from 'react';
import { ShieldCheck, AlertTriangle, Droplets, Bug } from 'lucide-react';
import { LanguageCode, WeatherForecast } from '../../types';
import { t, translateCrop } from '../../i18n/translations';
import { api } from '../../utils/api';

interface PestManagementModuleProps {
  language: LanguageCode;
  weather: WeatherForecast | null;
}

export const PestManagementModule: React.FC<PestManagementModuleProps> = ({ language, weather }) => {
  const [crops, setCrops] = useState<any[]>([]);
  const [selectedCrop, setSelectedCrop] = useState('Rice');

  useEffect(() => {
    api.getPests().then((data) => {
      if (Array.isArray(data)) setCrops(data);
    }).catch(() => {});
  }, []);

  const current = crops.find((c) => c.crop === selectedCrop) || crops[0];
  const highHumidityWarning = (weather?.current?.humidity ?? 0) >= 80 || (weather?.current?.rainProbToday ?? 0) >= 60;

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-neutral-200 pb-6">
        <div>
          <div className="inline-flex items-center gap-2 text-xs font-medium text-green-700 bg-green-50 border border-green-200 px-2.5 py-1 rounded-full">
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>{t(language, 'pestBadge')}</span>
          </div>
          <h1 className="mt-2 text-2xl sm:text-3xl font-semibold tracking-tight text-neutral-950">
            {t(language, 'pestTitle')}
          </h1>
          <p className="mt-1 text-sm text-neutral-600">{t(language, 'pestSubtitle')}</p>
        </div>

        <div className="w-full sm:w-64">
          <label className="block text-xs font-medium text-neutral-600 mb-1">{t(language, 'selectCropLabel')}</label>
          <select
            value={selectedCrop}
            onChange={(e) => setSelectedCrop(e.target.value)}
            className="w-full rounded-xl border border-neutral-300 bg-white px-3 py-2.5 text-sm font-medium"
          >
            {crops.map((c) => (
              <option key={c.crop} value={c.crop}>{translateCrop(language, c.crop).label}</option>
            ))}
          </select>
        </div>
      </div>

      {/* Early-warning alert grounded in live weather data */}
      {weather && (
        <div
          className={`rounded-2xl border p-4 flex items-start gap-3 ${
            highHumidityWarning ? 'border-amber-300 bg-amber-50' : 'border-neutral-200 bg-neutral-50'
          }`}
        >
          <AlertTriangle className={`w-5 h-5 shrink-0 mt-0.5 ${highHumidityWarning ? 'text-amber-700' : 'text-green-600'}`} />
          <div className="text-sm">
            <p className="font-semibold text-neutral-950">
              {t(language, 'earlyWarningSignal')} ({weather.locationName})
            </p>
            <p className="text-neutral-700 mt-0.5">
              {highHumidityWarning
                ? `Current humidity is ${weather.current.humidity}% with ${weather.current.rainProbToday}% rain probability — elevated risk of fungal leaf spot, blast, and blight. Scout lower leaves and avoid evening overhead watering.`
                : `Current humidity is ${weather.current.humidity}% and wind is ${weather.current.windKmh} km/h — low immediate fungal spread pressure; continue regular field scouting.`}
            </p>
          </div>
        </div>
      )}

      {current && (
        <div className="space-y-6">
          <div className="grid md:grid-cols-2 gap-5">
            <div className="rounded-2xl border border-neutral-200 bg-white p-6 space-y-4">
              <h2 className="text-base font-semibold">{t(language, 'commonDiseasesTitle')}</h2>
              <div className="space-y-4">
                {current.diseases.map((d: any, idx: number) => (
                  <div key={idx} className="rounded-xl border border-neutral-200 bg-neutral-50 p-4 space-y-1.5">
                    <h3 className="text-sm font-semibold text-neutral-950">{d.name}</h3>
                    <p className="text-xs text-neutral-600">
                      <strong>{t(language, 'symptomsLabel')}:</strong> {d.symptoms}
                    </p>
                    <p className="text-xs text-neutral-800">
                      <strong>{t(language, 'preventionLabel')}:</strong> {d.prevention}
                    </p>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-2xl border border-neutral-200 bg-white p-6 space-y-4">
              <div className="flex items-center gap-2">
                <Bug className="w-4 h-4 text-neutral-800" />
                <h2 className="text-base font-semibold">{t(language, 'safePestMgmtTitle')}</h2>
              </div>
              <div className="space-y-4">
                {current.pests.map((p: any, idx: number) => (
                  <div key={idx} className="rounded-xl border border-neutral-200 bg-neutral-50 p-4 space-y-1.5">
                    <h3 className="text-sm font-semibold text-neutral-950">{p.name}</h3>
                    <p className="text-xs text-neutral-700">{p.management}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="rounded-2xl border border-neutral-200 bg-white p-5 flex items-start gap-3">
            <Droplets className="w-5 h-5 text-green-600 shrink-0 mt-0.5" />
            <div>
              <h3 className="text-sm font-semibold text-neutral-950">{t(language, 'irrigationCareTitle')}</h3>
              <p className="mt-1 text-sm text-neutral-700">{current.irrigationCare}</p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
