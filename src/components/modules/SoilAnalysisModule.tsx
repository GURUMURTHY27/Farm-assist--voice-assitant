import React, { useState } from 'react';
import { FlaskConical, Loader2, Download, Bookmark } from 'lucide-react';
import { LanguageCode, LocationInfo } from '../../types';
import { t, translateSoil } from '../../i18n/translations';
import { api } from '../../utils/api';
import { downloadPdfReport } from '../../utils/pdfExport';

interface SoilAnalysisModuleProps {
  language: LanguageCode;
  location: LocationInfo;
}

export const SoilAnalysisModule: React.FC<SoilAnalysisModuleProps> = ({ language, location }) => {
  const [form, setForm] = useState({ N: '65', P: '38', K: '45', ph: '6.4', soilType: 'Red Loam' });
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
      const res = await api.analyzeSoil({ ...form, location: location.fullLabel });
      setResult(res);
    } catch (err: any) {
      setError(err.message || 'Soil analysis failed.');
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
        title: `Soil Quality Analysis Report — ${result.overallStatus}`,
        subtitle: `Soil Type: ${result.soilType} · Health Score: ${result.score}/100`,
        location: location.fullLabel,
        sections: [
          {
            heading: 'Nutrient & pH Evaluation',
            rows: result.nutrientAnalysis.map((n: any) => [n.nutrient, `${n.value} (${n.status}) — ${n.explanation}`]),
          },
        ],
        notes: result.recommendations,
      },
      'soil-quality-report.pdf'
    );
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="border-b border-neutral-200 pb-6">
        <div className="inline-flex items-center gap-2 text-xs font-medium text-neutral-700 bg-neutral-100 border border-neutral-200 px-2.5 py-1 rounded-full">
          <FlaskConical className="w-3.5 h-3.5" />
          <span>{t(language, 'soilBadge')}</span>
        </div>
        <h1 className="mt-2 text-2xl sm:text-3xl font-semibold tracking-tight text-neutral-950">
          {t(language, 'soilTitle')}
        </h1>
        <p className="mt-1 text-sm text-neutral-600">{t(language, 'soilSubtitle')}</p>
      </div>

      <div className="grid lg:grid-cols-12 gap-6">
        <form onSubmit={handleSubmit} className="lg:col-span-5 rounded-2xl border border-neutral-200 bg-white p-6 space-y-4 h-fit">
          <h2 className="text-base font-semibold">{t(language, 'enterSoilValues')}</h2>
          <div className="grid grid-cols-2 gap-3">
            {[
              ['N', `${t(language, 'nitrogenLabel')} kg/ha`],
              ['P', `${t(language, 'phosphorusLabel')} kg/ha`],
              ['K', `${t(language, 'potassiumLabel')} kg/ha`],
              ['ph', t(language, 'soilPhLabel')],
            ].map(([k, lbl]) => (
              <div key={k}>
                <label className="block text-xs font-medium text-neutral-700 mb-1">{lbl}</label>
                <input
                  type="number"
                  step={k === 'ph' ? '0.1' : '1'}
                  required
                  value={(form as any)[k]}
                  onChange={(e) => setForm({ ...form, [k]: e.target.value })}
                  className="w-full rounded-lg border border-neutral-300 px-3 py-2 text-sm"
                />
              </div>
            ))}
          </div>

          <div>
            <label className="block text-xs font-medium text-neutral-700 mb-1">{t(language, 'soilTypeLabel')}</label>
            <select
              value={form.soilType}
              onChange={(e) => setForm({ ...form, soilType: e.target.value })}
              className="w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm"
            >
              {['Red Loam', 'Alluvial', 'Black Cotton', 'Laterite', 'Sandy Loam', 'Clay Loam'].map((s) => (
                <option key={s} value={s}>{translateSoil(language, s)}</option>
              ))}
            </select>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-neutral-950 hover:bg-neutral-800 text-white text-sm font-medium py-3 px-4 cursor-pointer"
          >
            {loading && <Loader2 className="w-4 h-4 animate-spin" />}
            <span>{t(language, 'analyzeSoilBtn')}</span>
          </button>
          {error && <p className="text-xs text-red-600">{error}</p>}
        </form>

        <div className="lg:col-span-7 space-y-4">
          {!result ? (
            <div className="rounded-2xl border border-dashed border-neutral-300 bg-neutral-50 p-10 text-center text-sm text-neutral-500">
              {t(language, 'soilEmptyHint')}
            </div>
          ) : (
            <div className="rounded-2xl border border-neutral-200 bg-white p-6 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <span className="text-xs text-neutral-500">
                    {t(language, 'soilHealthIndex')} ({translateSoil(language, result.soilType)})
                  </span>
                  <h2 className="text-2xl font-semibold text-neutral-950">
                    {result.overallStatus} — {result.score}/100
                  </h2>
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
                    className="inline-flex items-center gap-1.5 rounded-xl bg-neutral-950 text-white px-3 py-2 text-xs font-medium cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>{t(language, 'downloadPdf')}</span>
                  </button>
                </div>
              </div>

              <div className="grid sm:grid-cols-2 gap-3">
                {result.nutrientAnalysis.map((n: any, idx: number) => (
                  <div key={idx} className="rounded-xl border border-neutral-200 bg-neutral-50 p-3.5 space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-neutral-900">{n.nutrient}</span>
                      <span
                        className={`text-xs font-semibold ${
                          n.status.includes('Optimal') ? 'text-green-700' : 'text-neutral-700'
                        }`}
                      >
                        {n.value} · {n.status}
                      </span>
                    </div>
                    <p className="text-xs text-neutral-600">{n.explanation}</p>
                  </div>
                ))}
              </div>

              <div className="space-y-1.5">
                <p className="text-xs font-semibold uppercase tracking-wider text-neutral-500">
                  {t(language, 'fertilizerSuggestionsTitle')}
                </p>
                <ul className="space-y-1.5 text-sm text-neutral-700">
                  {result.recommendations.map((r: string, i: number) => (
                    <li key={i}>• {r}</li>
                  ))}
                </ul>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
