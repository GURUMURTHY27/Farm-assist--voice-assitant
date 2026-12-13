import React, { useState } from 'react';
import { Calculator, Loader2, Download } from 'lucide-react';
import { LanguageCode } from '../../types';
import { t } from '../../i18n/translations';
import { api } from '../../utils/api';
import { downloadPdfReport } from '../../utils/pdfExport';

export const CostEstimationModule: React.FC<{ language: LanguageCode }> = ({ language }) => {
  const [form, setForm] = useState({
    landAreaAcres: '2.5',
    seeds: '3500',
    fertilizers: '6000',
    pesticides: '2500',
    labour: '12000',
    irrigation: '3000',
    machinery: '4500',
    transportation: '2000',
    other: '1500',
    expectedYieldQuintals: '35',
    expectedSellingPricePerQuintal: '2200',
  });
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<any>(null);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const payload = Object.fromEntries(
        Object.entries(form).map(([k, v]) => [k, Number(v || 0)])
      );
      const res = await api.estimateCost(payload);
      setResult(res);
    } catch (err: any) {
      setError(err.message || 'Calculation failed.');
    } finally {
      setLoading(false);
    }
  };

  const handlePdf = () => {
    if (!result) return;
    downloadPdfReport(
      {
        title: 'Farming Cost & Revenue Estimation Report (Estimate)',
        subtitle: `Land Area: ${result.landAreaAcres} Acres`,
        sections: [
          {
            heading: 'Expense Breakdown (Estimates)',
            rows: result.breakdown.map((b: any) => [b.label, `₹${b.amount.toLocaleString('en-IN')} (${b.sharePercent}%)`]),
          },
          {
            heading: 'Summary Totals (Estimates)',
            rows: [
              ['Total Estimated Expenditure', `₹${result.totalEstimatedExpenditure.toLocaleString('en-IN')}`],
              ['Estimated Cost per Acre', `₹${result.estimatedCostPerAcre.toLocaleString('en-IN')}`],
              ['Expected Revenue', result.expectedRevenue !== null ? `₹${result.expectedRevenue.toLocaleString('en-IN')}` : 'Not entered'],
              ['Estimated Profit / Loss', result.estimatedProfitOrLoss !== null ? `₹${result.estimatedProfitOrLoss.toLocaleString('en-IN')}` : 'Not entered'],
            ],
          },
        ],
        notes: [result.note],
      },
      'farming-cost-estimate.pdf'
    );
  };

  const fields: Array<[keyof typeof form, string]> = [
    ['seeds', t(language, 'seedsCost')],
    ['fertilizers', t(language, 'fertilizersCost')],
    ['pesticides', t(language, 'pesticidesCost')],
    ['labour', t(language, 'labourCost')],
    ['irrigation', t(language, 'irrigationCost')],
    ['machinery', t(language, 'machineryCost')],
    ['transportation', t(language, 'transportationCost')],
    ['other', t(language, 'otherCost')],
  ];

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="border-b border-neutral-200 pb-6">
        <div className="inline-flex items-center gap-2 text-xs font-medium text-neutral-700 bg-neutral-100 border border-neutral-200 px-2.5 py-1 rounded-full">
          <Calculator className="w-3.5 h-3.5" />
          <span>{t(language, 'costBadge')}</span>
        </div>
        <h1 className="mt-2 text-2xl sm:text-3xl font-semibold tracking-tight text-neutral-950">
          {t(language, 'costTitle')}
        </h1>
        <p className="mt-1 text-sm text-neutral-600">{t(language, 'costSubtitle')}</p>
      </div>

      <div className="grid lg:grid-cols-12 gap-6">
        <form onSubmit={handleSubmit} className="lg:col-span-6 rounded-2xl border border-neutral-200 bg-white p-6 space-y-4">
          <div className="grid grid-cols-3 gap-3">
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
            <div>
              <label className="block text-xs font-medium text-neutral-700 mb-1">{t(language, 'expectedYieldQLabel')}</label>
              <input
                type="number"
                step="0.1"
                min="0"
                value={form.expectedYieldQuintals}
                onChange={(e) => setForm({ ...form, expectedYieldQuintals: e.target.value })}
                className="w-full rounded-lg border border-neutral-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-neutral-700 mb-1">{t(language, 'sellingPriceLabel')}</label>
              <input
                type="number"
                min="0"
                value={form.expectedSellingPricePerQuintal}
                onChange={(e) => setForm({ ...form, expectedSellingPricePerQuintal: e.target.value })}
                className="w-full rounded-lg border border-neutral-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            {fields.map(([key, label]) => (
              <div key={key}>
                <label className="block text-xs font-medium text-neutral-700 mb-1">{label}</label>
                <input
                  type="number"
                  min="0"
                  required
                  value={form[key]}
                  onChange={(e) => setForm({ ...form, [key]: e.target.value })}
                  className="w-full rounded-lg border border-neutral-300 px-3 py-2 text-sm"
                />
              </div>
            ))}
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-neutral-950 hover:bg-neutral-800 text-white text-sm font-medium py-3 px-4 cursor-pointer"
          >
            {loading && <Loader2 className="w-4 h-4 animate-spin" />}
            <span>{t(language, 'calculateEstimatesBtn')}</span>
          </button>
          {error && <p className="text-xs text-red-600">{error}</p>}
        </form>

        <div className="lg:col-span-6 space-y-4">
          {!result ? (
            <div className="rounded-2xl border border-dashed border-neutral-300 bg-neutral-50 p-10 text-center text-sm text-neutral-500">
              {t(language, 'costEmptyHint')}
            </div>
          ) : (
            <div className="rounded-2xl border border-neutral-200 bg-white p-6 space-y-5">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <span className="text-[11px] uppercase tracking-wider font-semibold text-neutral-500">
                    {t(language, 'estFinancialSummary')}
                  </span>
                  <h2 className="text-2xl font-semibold text-neutral-950">
                    ₹{result.totalEstimatedExpenditure.toLocaleString('en-IN')}
                  </h2>
                  <p className="text-xs text-neutral-500">{t(language, 'totalEstExpenditure')}</p>
                </div>
                <button
                  type="button"
                  onClick={handlePdf}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-neutral-950 text-white px-3 py-2 text-xs font-medium cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>{t(language, 'downloadPdf')}</span>
                </button>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                <div className="rounded-xl border border-neutral-200 bg-neutral-50 p-3">
                  <p className="text-xs text-neutral-500">{t(language, 'costPerAcreEst')}</p>
                  <p className="text-base font-semibold">₹{result.estimatedCostPerAcre.toLocaleString('en-IN')}</p>
                </div>
                <div className="rounded-xl border border-neutral-200 bg-neutral-50 p-3">
                  <p className="text-xs text-neutral-500">{t(language, 'expectedRevenueEst')}</p>
                  <p className="text-base font-semibold">
                    {result.expectedRevenue !== null ? `₹${result.expectedRevenue.toLocaleString('en-IN')}` : '—'}
                  </p>
                </div>
                <div className="rounded-xl border border-neutral-200 bg-neutral-50 p-3">
                  <p className="text-xs text-neutral-500">{t(language, 'profitLossEst')}</p>
                  <p
                    className={`text-base font-semibold ${
                      (result.estimatedProfitOrLoss ?? 0) >= 0 ? 'text-green-700' : 'text-red-600'
                    }`}
                  >
                    {result.estimatedProfitOrLoss !== null
                      ? `₹${result.estimatedProfitOrLoss.toLocaleString('en-IN')}`
                      : '—'}
                  </p>
                </div>
              </div>

              <div className="space-y-2">
                {result.breakdown.map((item: any) => (
                  <div key={item.key} className="space-y-1">
                    <div className="flex justify-between text-xs">
                      <span className="text-neutral-700">{item.label}</span>
                      <span className="font-medium">
                        ₹{item.amount.toLocaleString('en-IN')} ({item.sharePercent}%)
                      </span>
                    </div>
                    <div className="h-1.5 rounded-full bg-neutral-100 overflow-hidden">
                      <div className="h-full bg-neutral-900 rounded-full" style={{ width: `${item.sharePercent}%` }} />
                    </div>
                  </div>
                ))}
              </div>

              <p className="text-xs text-neutral-500 border-t border-neutral-100 pt-3">{result.note}</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
