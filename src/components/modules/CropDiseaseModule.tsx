import React, { useRef, useState } from 'react';
import {
  Microscope,
  Upload,
  Camera,
  Loader2,
  AlertCircle,
  CheckCircle2,
  ArrowRight,
  CloudSun,
  X,
  RotateCcw,
  Trash2,
  Check,
} from 'lucide-react';
import { LanguageCode, LocationInfo, PageId, WeatherForecast } from '../../types';
import { t, translateCrop, translateDisease } from '../../i18n/translations';
import { api } from '../../utils/api';

interface CropDiseaseModuleProps {
  language: LanguageCode;
  location: LocationInfo;
  weather: WeatherForecast | null;
  tempUnit: 'C' | 'F';
  onNavigate: (page: PageId) => void;
}

const ALLOWED_TYPES = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
const MAX_BYTES = 10 * 1024 * 1024;
export const MAX_BATCH_IMAGES = 25;
const BATCH_CONCURRENCY = 2;

type BatchItemStatus =
  | 'pending'
  | 'identifying'
  | 'ready'
  | 'processing'
  | 'completed'
  | 'failed'
  | 'non-farm';

interface BatchImageItem {
  id: string;
  file: File;
  fileKey: string;
  previewUrl: string;
  status: BatchItemStatus;
  uploadProgress?: number;
  identification: any | null;
  selectedCrop: string;
  result: any | null;
  error: string | null;
}

function renderClosingLine(line: string) {
  const target = 'AGRICULTURAL SPECIALISTS';
  const idx = line.toUpperCase().indexOf(target);
  if (idx === -1) return line;
  const before = line.slice(0, idx);
  const after = line.slice(idx + target.length);
  return (
    <>
      {before}
      <strong className="disease-result-highlight">agricultural specialists</strong>
      {after}
    </>
  );
}

function computeWeatherRisk(weather: WeatherForecast | null, result: any): string {
  const days = weather?.daily?.slice(0, 7) || [];
  if (!days.length) {
    return 'Live weather forecast unavailable; inspect field humidity, dew, and drainage before applying treatments.';
  }
  const maxRainProb = Math.max(...days.map((d) => Number(d.rainProb ?? 0)));
  const maxTemp = Math.max(...days.map((d) => Number(d.tempMaxC ?? 0)));
  const avgHumidity = weather?.current?.humidity ?? null;

  if (result?.isHealthy) {
    if (maxRainProb >= 60 || (avgHumidity !== null && avgHumidity >= 78)) {
      return `Leaf appears healthy, but upcoming rain probability up to ${maxRainProb}%${avgHumidity !== null ? ` (${avgHumidity}% humidity)` : ''} elevates fungal/bacterial infection risk—maintain field drainage and spacing.`;
    }
    return `Leaf appears healthy. 7-day forecast shows peak ${maxTemp}°C and up to ${maxRainProb}% rain probability—continue routine scouting.`;
  }

  const pathogen = String(result?.pathogenType || '').toLowerCase();
  if (maxRainProb >= 60 || (avgHumidity !== null && avgHumidity >= 75)) {
    return `High spread risk: 7-day forecast shows up to ${maxRainProb}% rain chance${avgHumidity !== null ? ` and ${avgHumidity}% current humidity` : ''}, which favors ${pathogen.includes('bact') ? 'bacterial splash' : 'fungal/oomycete'} spread. Avoid overhead irrigation and time sprays for dry windows.`;
  }
  if (maxTemp >= 35) {
    return `Warm conditions up to ${maxTemp}°C forecast. Apply any approved foliar sprays during cool early morning or late afternoon hours to avoid leaf scorch.`;
  }
  return `Moderate weather risk (peak ${maxTemp}°C, max rain chance ${maxRainProb}%). Follow standard preventive sanitation and monitor adjacent plants.`;
}

async function compressImageIfLarge(file: File): Promise<File> {
  const MAX_DIM = 1600;
  const TARGET_BYTES = 2.5 * 1024 * 1024;
  if (typeof document === 'undefined' || typeof createImageBitmap === 'undefined') return file;
  try {
    const bitmap = await createImageBitmap(file);
    const maxSide = Math.max(bitmap.width, bitmap.height);
    if (maxSide <= MAX_DIM && file.size <= TARGET_BYTES) {
      bitmap.close();
      return file;
    }
    const scale = maxSide > MAX_DIM ? MAX_DIM / maxSide : 1;
    const w = Math.max(32, Math.round(bitmap.width * scale));
    const h = Math.max(32, Math.round(bitmap.height * scale));
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      bitmap.close();
      return file;
    }
    ctx.drawImage(bitmap, 0, 0, w, h);
    bitmap.close();
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.9));
    if (!blob || blob.size >= file.size) return file;
    const safeBase = file.name.replace(/\.[^.]+$/, '') || 'leaf';
    return new File([blob], `${safeBase}.jpg`, { type: 'image/jpeg', lastModified: file.lastModified });
  } catch {
    return file;
  }
}

async function runWithConcurrency<T>(
  items: T[],
  concurrency: number,
  worker: (item: T) => Promise<void>,
  signal?: AbortSignal
) {
  let cursor = 0;
  const runners = Array.from({ length: Math.min(concurrency, items.length) }, async () => {
    while (cursor < items.length) {
      if (signal?.aborted) break;
      const idx = cursor++;
      await worker(items[idx]);
    }
  });
  await Promise.all(runners);
}

export const CropDiseaseModule: React.FC<CropDiseaseModuleProps> = ({
  language,
  location,
  weather,
  tempUnit,
  onNavigate,
}) => {
  const [items, setItems] = useState<BatchImageItem[]>([]);
  const [validationErrors, setValidationErrors] = useState<string[]>([]);
  const [batchRunning, setBatchRunning] = useState(false);
  const [batchNotice, setBatchNotice] = useState<string>('');
  const seqRef = useRef(0);
  const abortRef = useRef<AbortController | null>(null);

  const fmtTemp = (c: number) => (tempUnit === 'F' ? Math.round((c * 9) / 5 + 32) : c);

  const updateItem = (id: string, patch: Partial<BatchImageItem> | ((prev: BatchImageItem) => BatchImageItem)) => {
    setItems((prev) =>
      prev.map((it) => {
        if (it.id !== id) return it;
        return typeof patch === 'function' ? patch(it) : { ...it, ...patch };
      })
    );
  };

  const identifyItem = async (item: BatchImageItem, signal?: AbortSignal) => {
    updateItem(item.id, { status: 'identifying', uploadProgress: 0, error: null });
    try {
      const idRes = await api.predictDisease(item.file, {
        identifyOnly: true,
        signal,
        onUploadProgress: (pct) => updateItem(item.id, { uploadProgress: pct }),
      });
      updateItem(item.id, {
        status: 'ready',
        uploadProgress: 100,
        identification: idRes,
        error: null,
      });
    } catch (err: any) {
      if (err?.name === 'AbortError') {
        updateItem(item.id, { status: 'pending' });
        return;
      }
      const payload = err?.payload || {};
      const msg = payload.error || err?.message || 'Unable to identify crop from image.';
      if (msg === 'Please upload only farm related images.') {
        updateItem(item.id, { status: 'non-farm', error: t(language, 'onlyFarmImagesError') });
      } else {
        updateItem(item.id, { status: 'failed', error: msg });
      }
    }
  };

  const handleFilesAdded = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    setValidationErrors([]);
    setBatchNotice('');

    const errors: string[] = [];
    const existingKeys = new Set(items.map((it) => it.fileKey));
    const remainingSlots = MAX_BATCH_IMAGES - items.length;
    const newItems: BatchImageItem[] = [];

    for (const file of Array.from(fileList)) {
      if (newItems.length >= remainingSlots) {
        errors.push(`Maximum ${MAX_BATCH_IMAGES} photographs allowed per batch. Extra files were skipped.`);
        break;
      }
      const mime = file.type.toLowerCase();
      if (!ALLOWED_TYPES.includes(mime)) {
        errors.push(`${file.name}: ${t(language, 'unsupportedFormatError')}`);
        continue;
      }
      if (file.size > MAX_BYTES) {
        errors.push(`${file.name}: ${t(language, 'fileSizeError')}`);
        continue;
      }
      const fileKey = `${file.name}::${file.size}::${file.lastModified}`;
      if (existingKeys.has(fileKey)) {
        errors.push(`${file.name}: Duplicate photograph skipped.`);
        continue;
      }
      existingKeys.add(fileKey);
      const preparedFile = await compressImageIfLarge(file);
      seqRef.current += 1;
      newItems.push({
        id: `img-${seqRef.current}-${Date.now().toString(36)}`,
        file: preparedFile,
        fileKey,
        previewUrl: URL.createObjectURL(preparedFile),
        status: 'pending',
        identification: null,
        selectedCrop: '',
        result: null,
        error: null,
      });
    }

    if (errors.length) setValidationErrors(errors);
    if (!newItems.length) return;

    setItems((prev) => [...prev, ...newItems]);
    const controller = new AbortController();
    abortRef.current = controller;
    setBatchRunning(true);
    try {
      await runWithConcurrency(newItems, BATCH_CONCURRENCY, (it) => identifyItem(it, controller.signal), controller.signal);
    } finally {
      setBatchRunning(false);
    }
  };

  const handleRemoveItem = (id: string) => {
    setItems((prev) => {
      const target = prev.find((it) => it.id === id);
      if (target) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((it) => it.id !== id);
    });
  };

  const handleRetakeItem = async (id: string, file: File | null) => {
    if (!file) return;
    const mime = file.type.toLowerCase();
    if (!ALLOWED_TYPES.includes(mime)) {
      setValidationErrors([`${file.name}: ${t(language, 'unsupportedFormatError')}`]);
      return;
    }
    if (file.size > MAX_BYTES) {
      setValidationErrors([`${file.name}: ${t(language, 'fileSizeError')}`]);
      return;
    }
    const preparedFile = await compressImageIfLarge(file);
    const newKey = `${file.name}::${file.size}::${file.lastModified}`;
    const newPreview = URL.createObjectURL(preparedFile);
    let updatedItem: BatchImageItem | null = null;
    setItems((prev) =>
      prev.map((it) => {
        if (it.id !== id) return it;
        URL.revokeObjectURL(it.previewUrl);
        updatedItem = {
          ...it,
          file: preparedFile,
          fileKey: newKey,
          previewUrl: newPreview,
          status: 'pending',
          identification: null,
          selectedCrop: '',
          result: null,
          error: null,
        };
        return updatedItem;
      })
    );
    if (updatedItem) {
      await identifyItem(updatedItem, abortRef.current?.signal);
    }
  };

  const handleClearAll = () => {
    abortRef.current?.abort();
    items.forEach((it) => URL.revokeObjectURL(it.previewUrl));
    setItems([]);
    setValidationErrors([]);
    setBatchNotice('');
    setBatchRunning(false);
  };

  const handleSelectTopForAll = () => {
    setBatchNotice('');
    setItems((prev) =>
      prev.map((it) => {
        if (it.status === 'non-farm') return it;
        const top = it.identification?.topPredictedCrop || it.identification?.cropCandidates?.[0]?.crop;
        if (!it.selectedCrop && top) {
          return { ...it, selectedCrop: top };
        }
        return it;
      })
    );
  };

  const analyzeSingleItem = async (item: BatchImageItem, signal?: AbortSignal) => {
    if (!item.selectedCrop) {
      updateItem(item.id, { status: 'failed', error: 'Please select a crop before analysing disease.' });
      return;
    }
    updateItem(item.id, { status: 'processing', uploadProgress: 0, error: null });
    try {
      const res = await api.predictDisease(item.file, {
        selectedCrop: item.selectedCrop,
        signal,
        onUploadProgress: (pct) => updateItem(item.id, { uploadProgress: pct }),
      });
      updateItem(item.id, { status: 'completed', uploadProgress: 100, result: res, error: null });
    } catch (err: any) {
      if (err?.name === 'AbortError') {
        updateItem(item.id, { status: 'ready' });
        return;
      }
      const payload = err?.payload || {};
      const msg = payload.error || err?.message || 'Unable to analyze image.';
      if (msg === 'Please upload only farm related images.') {
        updateItem(item.id, { status: 'non-farm', error: t(language, 'onlyFarmImagesError') });
      } else {
        updateItem(item.id, { status: 'failed', error: msg });
      }
    }
  };

  const handleAnalyzeAll = async () => {
    setBatchNotice('');
    const candidates = items.filter((it) => it.status === 'ready' || it.status === 'pending');
    if (!candidates.length) {
      setBatchNotice('No pending or ready photographs to analyse.');
      return;
    }
    const missingCrop = candidates.filter((it) => !it.selectedCrop);
    if (missingCrop.length > 0) {
      setBatchNotice(
        `${missingCrop.length} photograph(s) still need a crop selection. Select each crop or click "Use Top Predicted for All".`
      );
      return;
    }
    const controller = new AbortController();
    abortRef.current = controller;
    setBatchRunning(true);
    try {
      await runWithConcurrency(
        candidates,
        BATCH_CONCURRENCY,
        (it) => analyzeSingleItem(it, controller.signal),
        controller.signal
      );
    } finally {
      setBatchRunning(false);
    }
  };

  const handleRetryFailed = async () => {
    setBatchNotice('');
    const failedItems = items.filter((it) => it.status === 'failed');
    if (!failedItems.length) return;
    const controller = new AbortController();
    abortRef.current = controller;
    setBatchRunning(true);
    try {
      await runWithConcurrency(
        failedItems,
        BATCH_CONCURRENCY,
        async (it) => {
          if (!it.identification) {
            await identifyItem(it, controller.signal);
          } else {
            await analyzeSingleItem(it, controller.signal);
          }
        },
        controller.signal
      );
    } finally {
      setBatchRunning(false);
    }
  };

  const completedCount = items.filter((i) => i.status === 'completed').length;
  const processingCount = items.filter((i) => i.status === 'processing' || i.status === 'identifying').length;
  const failedCount = items.filter((i) => i.status === 'failed' || i.status === 'non-farm').length;
  const pendingCount = items.filter((i) => i.status === 'pending' || i.status === 'ready').length;
  const retryableCount = items.filter((i) => i.status === 'failed').length;
  const progressPct = items.length ? Math.round(((completedCount + failedCount) / items.length) * 100) : 0;

  const healthyCount = items.filter((i) => i.status === 'completed' && i.result?.isHealthy).length;
  const diseasedCount = items.filter(
    (i) => i.status === 'completed' && i.result && !i.result.isHealthy && !i.result.lowDiseaseConfidence && !i.result.unsupportedCrop
  ).length;

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="border-b border-neutral-200 pb-6">
        <div className="inline-flex items-center gap-2 text-xs font-medium text-neutral-700 bg-neutral-100 border border-neutral-200 px-2.5 py-1 rounded-full">
          <Microscope className="w-3.5 h-3.5" />
          <span>{t(language, 'diseaseBadge')}</span>
        </div>
        <h1 className="mt-2 text-2xl sm:text-3xl font-semibold tracking-tight text-neutral-950">
          {t(language, 'cropDiseaseTitle')}
        </h1>
        <p className="mt-1 text-sm text-neutral-600">{t(language, 'cropDiseaseDesc')}</p>
      </div>

      {/* Strictly One-Week (7-Day) Weather Prediction Data Displayed */}
      <div className="rounded-2xl border border-neutral-200 bg-neutral-50 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-sm font-semibold text-neutral-900">
            <CloudSun className="w-4 h-4" />
            <span>
              {t(language, 'oneWeekWeatherNote')} — {location.fullLabel}
            </span>
          </div>
          <span className="text-xs text-neutral-500">{t(language, 'diseaseRiskContext')}</span>
        </div>
        {weather?.daily?.length ? (
          <div className="grid grid-cols-2 sm:grid-cols-7 gap-2">
            {weather.daily.slice(0, 7).map((day, idx) => (
              <div key={idx} className="rounded-xl border border-neutral-200 bg-white p-2.5 text-center">
                <p className="text-xs font-semibold text-neutral-900">{day.dayName}</p>
                <p className="text-xs text-neutral-600 mt-0.5">{day.condition}</p>
                <p className="text-sm font-semibold text-neutral-950 mt-1">
                  {fmtTemp(day.tempMaxC)}° / {fmtTemp(day.tempMinC)}°
                </p>
                <p className="text-[11px] text-neutral-500">
                  {t(language, 'weatherRainLabel')} {day.rainProb}%
                </p>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-xs text-neutral-600">
            Live weather forecast unavailable right now. Disease analysis still runs independently.
          </p>
        )}
      </div>

      <div className="grid lg:grid-cols-12 gap-6">
        {/* Multi-Image Upload & Queue Panel */}
        <div className="lg:col-span-5 rounded-2xl border border-neutral-200 bg-white p-6 space-y-4 h-fit">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold">{t(language, 'uploadLeafHeading')}</h2>
            <span className="text-xs font-medium text-neutral-600">
              {items.length} / {MAX_BATCH_IMAGES} selected
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <label className="cursor-pointer rounded-xl border-2 border-dashed border-neutral-300 hover:border-neutral-950 bg-neutral-50/70 p-4 text-center transition">
              <input
                type="file"
                multiple
                accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
                onChange={(e) => {
                  handleFilesAdded(e.target.files);
                  e.target.value = '';
                }}
                className="hidden"
              />
              <Upload className="w-6 h-6 mx-auto text-neutral-500" />
              <p className="mt-1.5 text-xs font-semibold text-neutral-900">Select Gallery Photos</p>
              <p className="text-[11px] text-neutral-500">Up to {MAX_BATCH_IMAGES} images (JPG/PNG/WEBP)</p>
            </label>

            <label className="cursor-pointer rounded-xl border-2 border-dashed border-neutral-300 hover:border-neutral-950 bg-neutral-50/70 p-4 text-center transition">
              <input
                type="file"
                capture="environment"
                accept="image/*"
                onChange={(e) => {
                  handleFilesAdded(e.target.files);
                  e.target.value = '';
                }}
                className="hidden"
              />
              <Camera className="w-6 h-6 mx-auto text-neutral-500" />
              <p className="mt-1.5 text-xs font-semibold text-neutral-900">Capture Camera</p>
              <p className="text-[11px] text-neutral-500">Take photo with mobile camera</p>
            </label>
          </div>

          {validationErrors.length > 0 && (
            <div role="alert" className="rounded-xl border border-red-300 bg-red-50 p-3 space-y-1 text-xs text-red-900">
              {validationErrors.map((err, i) => (
                <p key={i}>{err}</p>
              ))}
            </div>
          )}

          {batchNotice && (
            <div role="alert" className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs text-amber-950">
              {batchNotice}
            </div>
          )}

          {/* Batch Status & Controls */}
          {items.length > 0 && (
            <div className="rounded-xl border border-neutral-200 bg-neutral-50 p-3 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex flex-wrap gap-2 text-neutral-700">
                  <span>Done: <strong>{completedCount}</strong></span>
                  <span>Running: <strong>{processingCount}</strong></span>
                  <span>Pending: <strong>{pendingCount}</strong></span>
                  <span>Failed: <strong>{failedCount}</strong></span>
                </div>
                <button
                  type="button"
                  onClick={handleClearAll}
                  className="inline-flex items-center gap-1 text-xs font-medium text-neutral-700 hover:text-red-700 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Clear All</span>
                </button>
              </div>

              <div className="h-1.5 rounded-full bg-neutral-200 overflow-hidden">
                <div className="h-full bg-neutral-950 transition-all" style={{ width: `${progressPct}%` }} />
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={batchRunning}
                  onClick={handleSelectTopForAll}
                  className="inline-flex items-center gap-1 rounded-lg border border-neutral-300 bg-white hover:border-neutral-950 disabled:opacity-50 px-2.5 py-1.5 text-xs font-medium text-neutral-800 cursor-pointer"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>Use Top Predicted for All</span>
                </button>
                {retryableCount > 0 && (
                  <button
                    type="button"
                    disabled={batchRunning}
                    onClick={handleRetryFailed}
                    className="inline-flex items-center gap-1 rounded-lg border border-amber-300 bg-amber-50 hover:bg-amber-100 disabled:opacity-50 px-2.5 py-1.5 text-xs font-medium text-amber-950 cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Retry Failed ({retryableCount})</span>
                  </button>
                )}
                {batchRunning && (
                  <button
                    type="button"
                    onClick={() => abortRef.current?.abort()}
                    className="inline-flex items-center gap-1 rounded-lg border border-red-300 bg-red-50 px-2.5 py-1.5 text-xs font-medium text-red-800 cursor-pointer"
                  >
                    <span>Cancel</span>
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Thumbnail Preview & Crop Selector Gallery */}
          {items.length > 0 && (
            <div className="space-y-3 max-h-[540px] overflow-y-auto pr-1">
              {items.map((item, idx) => (
                <div key={item.id} className="rounded-xl border border-neutral-200 bg-neutral-50/70 p-3 space-y-2.5">
                  <div className="flex items-start gap-3">
                    <img
                      src={item.previewUrl}
                      alt={item.file.name}
                      className="w-16 h-16 rounded-lg object-cover border border-neutral-200 shrink-0"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-neutral-900 truncate">
                            #{idx + 1} · {item.file.name}
                          </p>
                          <p className="text-[11px] text-neutral-500">
                            ID: {item.id} · {(item.file.size / 1024).toFixed(0)} KB
                          </p>
                        </div>
                        <div className="flex items-center gap-1">
                          <label
                            title="Retake / replace photo"
                            className="p-1 text-neutral-500 hover:text-neutral-950 cursor-pointer"
                          >
                            <Camera className="w-3.5 h-3.5" />
                            <input
                              type="file"
                              capture="environment"
                              accept="image/*"
                              className="hidden"
                              onChange={(e) => {
                                handleRetakeItem(item.id, e.target.files?.[0] || null);
                                e.target.value = '';
                              }}
                            />
                          </label>
                          <button
                            type="button"
                            onClick={() => handleRemoveItem(item.id)}
                            aria-label={`Remove ${item.file.name}`}
                            className="p-1 text-neutral-500 hover:text-red-700 cursor-pointer"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        </div>
                      </div>

                      <div className="mt-1 flex flex-wrap items-center gap-1.5">
                        <span
                          className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium ${
                            item.status === 'completed'
                              ? 'bg-green-100 text-green-800'
                              : item.status === 'failed' || item.status === 'non-farm'
                              ? 'bg-red-100 text-red-800'
                              : item.status === 'processing' || item.status === 'identifying'
                              ? 'bg-neutral-200 text-neutral-900'
                              : 'bg-white border border-neutral-300 text-neutral-700'
                          }`}
                        >
                          {(item.status === 'identifying' || item.status === 'processing') && (
                            <Loader2 className="w-3 h-3 animate-spin" />
                          )}
                          {item.status === 'identifying'
                            ? (item.uploadProgress !== undefined && item.uploadProgress < 100
                              ? `Uploading ${item.uploadProgress}%`
                              : 'Identifying crop...')
                            : item.status === 'processing'
                            ? (item.uploadProgress !== undefined && item.uploadProgress < 100
                              ? `Uploading ${item.uploadProgress}%`
                              : 'Analysing disease...')
                            : item.status === 'ready'
                            ? item.selectedCrop
                              ? `Ready (${item.selectedCrop})`
                              : 'Select crop'
                            : item.status}
                        </span>
                      </div>
                    </div>
                  </div>

                  {item.identification && (
                    <div className="space-y-2 pt-1 border-t border-neutral-200">
                      {item.identification.smallOrUnclearWarning && (
                        <p className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-2 py-1">
                          {item.identification.smallOrUnclearWarning}
                        </p>
                      )}
                      {Array.isArray(item.identification.cropCandidates) && (
                        <div className="flex flex-wrap gap-1.5">
                          {item.identification.cropCandidates.map((c: any) => {
                            const active = item.selectedCrop.toLowerCase() === c.crop.toLowerCase();
                            return (
                              <button
                                key={c.crop}
                                type="button"
                                onClick={() =>
                                  updateItem(item.id, {
                                    selectedCrop: c.crop,
                                    status: item.status === 'failed' ? 'ready' : item.status,
                                    error: null,
                                  })
                                }
                                className={`rounded-md border px-2 py-1 text-[11px] font-medium cursor-pointer ${
                                  active
                                    ? 'bg-neutral-950 border-neutral-950 text-white'
                                    : 'bg-white border-neutral-300 text-neutral-800 hover:border-neutral-950'
                                }`}
                              >
                                {translateCrop(language, c.crop).label} ({c.confidencePercent}%)
                              </button>
                            );
                          })}
                        </div>
                      )}
                      <select
                        value={item.selectedCrop}
                        onChange={(e) =>
                          updateItem(item.id, {
                            selectedCrop: e.target.value,
                            status: item.status === 'failed' ? 'ready' : item.status,
                            error: null,
                          })
                        }
                        className="w-full rounded-lg border border-neutral-300 bg-white px-2.5 py-1.5 text-xs text-neutral-900"
                      >
                        <option value="">-- Select crop --</option>
                        {Array.isArray(item.identification.cropCandidates) && (
                          <optgroup label="Top 3 Predicted Crops">
                            {item.identification.cropCandidates.map((c: any) => (
                              <option key={`t3-${c.crop}`} value={c.crop}>
                                {translateCrop(language, c.crop).label} ({c.confidencePercent}%)
                              </option>
                            ))}
                          </optgroup>
                        )}
                        {Array.isArray(item.identification.allSelectableCrops) && (
                          <optgroup label="All Supported & Other Crops">
                            {item.identification.allSelectableCrops
                              .filter(
                                (c: string) =>
                                  !(item.identification.cropCandidates || []).some((t3: any) => t3.crop === c)
                              )
                              .map((c: string) => (
                                <option key={`all-${c}`} value={c}>
                                  {translateCrop(language, c).label}
                                </option>
                              ))}
                          </optgroup>
                        )}
                      </select>
                    </div>
                  )}

                  {item.error && (
                    <p className="text-xs text-red-800 bg-red-50 border border-red-200 rounded-lg px-2.5 py-1.5">
                      {item.error}
                    </p>
                  )}
                </div>
              ))}
            </div>
          )}

          <button
            type="button"
            disabled={items.length === 0 || batchRunning}
            onClick={handleAnalyzeAll}
            className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-neutral-950 hover:bg-neutral-800 disabled:opacity-50 text-white text-sm font-medium py-3 px-4 transition cursor-pointer"
          >
            {batchRunning && <Loader2 className="w-4 h-4 animate-spin" />}
            <span>
              {batchRunning
                ? t(language, 'validatingAnalyzing')
                : items.length > 1
                ? `Analyze Leaf Images (${items.length})`
                : 'Analyze Leaf Image'}
            </span>
          </button>
        </div>

        {/* Diagnosis & Batch Results Panel */}
        <div className="lg:col-span-7 rounded-2xl border border-neutral-200 bg-white p-6 space-y-5">
          <h2 className="text-base font-semibold">{t(language, 'diagnosisHeading')}</h2>

          {items.length === 0 && (
            <div className="rounded-xl border border-neutral-200 bg-neutral-50 p-6 text-sm text-neutral-600">
              {t(language, 'diseaseEmptyHint')}
            </div>
          )}

          {items.length > 0 && completedCount === 0 && failedCount === 0 && (
            <div className="rounded-xl border border-neutral-200 bg-neutral-50 p-5 text-sm text-neutral-600">
              Select the crop for each uploaded photograph (or click <strong>Use Top Predicted for All</strong>) and click{' '}
              <strong>{items.length > 1 ? `Analyze Leaf Images (${items.length})` : 'Analyze Leaf Image'}</strong> to view individual results.
            </div>
          )}

          {/* Overall Batch Summary & Combined Assessment */}
          {(completedCount > 0 || failedCount > 0) && (() => {
            const validItems = items.filter(
              (i) => i.status === 'completed' && i.result && i.result.disease && !i.result.lowDiseaseConfidence && !i.result.unsupportedCrop
            );
            const groupCounts: Record<string, number> = {};
            for (const it of validItems) {
              const key = `${it.result.selectedCrop || it.result.crop}::${it.result.disease}`;
              groupCounts[key] = (groupCounts[key] || 0) + 1;
            }
            const sharedFindings = Object.entries(groupCounts)
              .filter(([, count]) => count >= 2)
              .map(([k, count]) => {
                const [crop, disease] = k.split('::');
                return `${count} ${crop} photo(s): ${disease}`;
              });
            return (
              <div className="rounded-xl border border-neutral-200 bg-neutral-50 p-4 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-neutral-700">
                    Batch Summary ({completedCount + failedCount} / {items.length} Processed)
                  </h3>
                  <div className="flex flex-wrap gap-3 text-xs">
                    <span className="text-green-800 font-semibold">Healthy: {healthyCount}</span>
                    <span className="text-amber-800 font-semibold">Diseased: {diseasedCount}</span>
                    <span className="text-red-800 font-semibold">Failed / Non-Farm: {failedCount}</span>
                  </div>
                </div>
                {validItems.length > 1 && (
                  <p className="text-xs text-neutral-700 border-t border-neutral-200 pt-2">
                    {sharedFindings.length > 0 ? (
                      <>
                        <strong>Combined Assessment:</strong> Consistent findings across multiple photographs ({sharedFindings.join('; ')}). Each photograph is also detailed individually below.
                      </>
                    ) : (
                      <>
                        <strong>Cross-Photo Check:</strong> Different crops or conditions detected across photographs; each result is reported separately below without averaging.
                      </>
                    )}
                  </p>
                )}
              </div>
            );
          })()}

          {/* Individual Diagnosis Cards */}
          <div className="space-y-5">
            {items
              .filter((it) => it.result || it.error)
              .map((item, idx) => {
                const res = item.result;
                if (!res) {
                  return (
                    <div key={item.id} className="rounded-xl border border-red-300 bg-red-50 p-4 space-y-2">
                      <div className="flex items-center gap-3">
                        <img
                          src={item.previewUrl}
                          alt={item.file.name}
                          className="w-12 h-12 rounded-lg object-cover border border-red-200"
                        />
                        <div>
                          <p className="text-xs font-semibold text-red-950">
                            #{idx + 1} · {item.file.name} ({item.id})
                          </p>
                          <p className="text-xs text-red-900 mt-0.5">{item.error}</p>
                        </div>
                      </div>
                    </div>
                  );
                }

                if (
                  res.disagreement ||
                  res.lowCropConfidence ||
                  res.lowDiseaseConfidence ||
                  res.cropSelectionRequired ||
                  res.unsupportedCrop
                ) {
                  return (
                    <div key={item.id} role="alert" className="rounded-xl border border-amber-300 bg-amber-50 p-5 space-y-3">
                      <div className="flex items-start gap-3">
                        <img
                          src={item.previewUrl}
                          alt={item.file.name}
                          className="w-12 h-12 rounded-lg object-cover border border-amber-200 shrink-0"
                        />
                        <div className="space-y-1">
                          <p className="text-[11px] font-medium text-amber-900">
                            #{idx + 1} · {item.file.name} (ID: {item.id})
                          </p>
                          <h3 className="text-sm font-semibold text-amber-950">{res.message}</h3>
                          {res.selectedCrop && (
                            <p className="text-xs text-amber-900">
                              Selected crop: <strong>{translateCrop(language, res.selectedCrop).label}</strong>
                              {res.differsFromPredicted && res.topPredictedCrop && (
                                <> (differs from top predicted crop: {translateCrop(language, res.topPredictedCrop).label})</>
                              )}
                            </p>
                          )}
                        </div>
                      </div>
                      {res.closingLine && (
                        <p className="text-[11px] text-neutral-600 border-t border-amber-200 pt-2">
                          {renderClosingLine(res.closingLine)}
                        </p>
                      )}
                    </div>
                  );
                }

                const activeCrop = res.selectedCrop || res.crop;
                const cropLabel = translateCrop(language, activeCrop).label;
                const diseaseLabel = res.isHealthy
                  ? translateDisease(language, 'Healthy').label
                  : translateDisease(language, res.disease).label;
                const weatherRiskText = computeWeatherRisk(weather, res);

                return (
                  <div key={item.id} className="rounded-2xl border border-neutral-200 bg-white p-5 space-y-4">
                    <div data-voice-announce="true" className="sr-only">
                      {t(language, 'detectedCropLabel')}: {cropLabel} ({res.cropConfidencePercent}%). {diseaseLabel} ({res.confidencePercent}%).
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-neutral-200 bg-neutral-50 p-4">
                      <div className="flex items-start gap-3">
                        <img
                          src={item.previewUrl}
                          alt={item.file.name}
                          className="w-14 h-14 rounded-lg object-cover border border-neutral-200 shrink-0"
                        />
                        <div>
                          <p className="text-[11px] text-neutral-500">
                            #{idx + 1} · {item.file.name} (ID: {item.id})
                          </p>
                          <p className="text-xs text-neutral-600 mt-0.5">
                            Selected Crop: <strong>{cropLabel}</strong>
                            {language !== 'en' && cropLabel !== activeCrop && ` (${activeCrop})`} ({res.cropConfidencePercent}%{' '}
                            {t(language, 'confidenceLabel')})
                          </p>
                          {res.differsFromPredicted && res.topPredictedCrop && (
                            <p className="text-[11px] text-amber-800 mt-0.5">
                              Differs from top predicted crop ({translateCrop(language, res.topPredictedCrop).label}). Analysis ran on{' '}
                              {cropLabel} classes only.
                            </p>
                          )}
                          <p className="text-lg font-semibold text-neutral-950 mt-0.5">
                            {diseaseLabel}
                            {language !== 'en' && diseaseLabel !== res.disease && !res.isHealthy && (
                              <span className="ml-1.5 text-xs font-normal text-neutral-500">({res.disease})</span>
                            )}
                            {res.uncertain && (
                              <span className="ml-2 text-xs font-semibold text-amber-700 bg-amber-100 px-2 py-0.5 rounded-full">
                                {t(language, 'uncertainBadge')}
                              </span>
                            )}
                          </p>
                          {(res.scientificName || res.pathogenType) && (
                            <p className="text-xs text-neutral-600 mt-0.5">
                              {res.scientificName && <span className="italic">{res.scientificName}</span>}
                              {res.scientificName && res.pathogenType && ' • '}
                              {res.pathogenType && <span>{res.pathogenType}</span>}
                            </p>
                          )}
                          {res.agreement && <p className="text-[11px] text-neutral-500 mt-0.5">{res.agreement}</p>}
                        </div>
                      </div>

                      <span
                        className={`inline-flex items-center gap-1 rounded-full border px-3 py-1 text-xs font-semibold ${
                          res.uncertain
                            ? 'bg-amber-50 border-amber-300 text-amber-800'
                            : res.isHealthy
                            ? 'bg-green-50 border-green-300 text-green-800'
                            : 'bg-white border-neutral-300 text-neutral-900'
                        }`}
                      >
                        <CheckCircle2 className={`w-3.5 h-3.5 ${res.uncertain ? 'text-amber-600' : 'text-green-600'}`} />
                        {res.confidencePercent}% {t(language, 'diseaseConfLabel')}
                      </span>
                    </div>

                    {Array.isArray(res.top3) && res.top3.length > 0 && (
                      <div className="space-y-1.5">
                        <h4 className="text-xs font-semibold uppercase tracking-wider text-neutral-500">
                          {res.uncertain ? t(language, 'top3UncertainTitle') : t(language, 'top3PredictionsTitle')}
                        </h4>
                        {res.top3.map((p: any, i: number) => (
                          <div key={i} className="space-y-1">
                            <div className="flex justify-between text-xs">
                              <span className="text-neutral-800 font-medium">
                                {translateCrop(language, p.crop).label} — {translateDisease(language, p.disease).label}
                              </span>
                              <span className="font-semibold">{p.confidencePercent}%</span>
                            </div>
                            <div className="h-1.5 rounded-full bg-neutral-200 overflow-hidden">
                              <div className="h-full bg-neutral-900 rounded-full" style={{ width: `${p.confidencePercent}%` }} />
                            </div>
                          </div>
                        ))}
                      </div>
                    )}

                    {res.detailedAvailable === false && res.fallbackMessage && (
                      <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-950">
                        {res.fallbackMessage}
                      </div>
                    )}

                    <div className="rounded-xl border border-neutral-200 bg-neutral-50 p-3 text-xs text-neutral-800">
                      <p className="font-semibold text-neutral-900">Weather-Related Risk</p>
                      <p className="mt-0.5 text-neutral-700">{weatherRiskText}</p>
                    </div>

                    <div>
                      <h4 className="text-xs font-semibold uppercase tracking-wider text-neutral-500">{t(language, 'symptomsLabel')}</h4>
                      <p className="mt-1 text-sm text-neutral-700">{res.symptoms}</p>
                    </div>

                    <div>
                      <h4 className="text-xs font-semibold uppercase tracking-wider text-neutral-500">{t(language, 'causeLabel')}</h4>
                      <p className="mt-1 text-sm text-neutral-700">{res.cause}</p>
                      {res.spreadConditions && (
                        <p className="mt-1 text-xs text-neutral-600">
                          <strong>Spread Conditions:</strong> {res.spreadConditions}
                        </p>
                      )}
                    </div>

                    <div className="grid sm:grid-cols-2 gap-3 text-xs">
                      <div className="rounded-xl border border-neutral-200 bg-neutral-50 p-3 space-y-1">
                        <p className="font-semibold text-green-800">{t(language, 'organicTreatmentLabel')}</p>
                        <p className="text-neutral-700">{res.organicTreatment}</p>
                      </div>
                      <div className="rounded-xl border border-neutral-200 bg-neutral-50 p-3 space-y-1">
                        <p className="font-semibold text-neutral-900">{t(language, 'chemicalTreatmentLabel')}</p>
                        <p className="text-neutral-700">{res.chemicalTreatment}</p>
                        {res.chemicalLabelWarning && (
                          <p className="text-[11px] text-amber-800 pt-1">{res.chemicalLabelWarning}</p>
                        )}
                      </div>
                    </div>

                    <div>
                      <h4 className="text-xs font-semibold uppercase tracking-wider text-neutral-500">{t(language, 'preventionLabel')}</h4>
                      <p className="mt-1 text-sm text-neutral-700">{res.prevention}</p>
                    </div>

                    {(res.immediateActions || res.precautions || res.irrigationCare || res.soilHygiene) && (
                      <div className="grid sm:grid-cols-2 gap-3 text-xs">
                        {res.immediateActions && (
                          <div className="rounded-xl border border-neutral-200 bg-neutral-50 p-3 space-y-1">
                            <p className="font-semibold text-neutral-900">Immediate Actions</p>
                            <p className="text-neutral-700">{res.immediateActions}</p>
                          </div>
                        )}
                        {res.precautions && (
                          <div className="rounded-xl border border-neutral-200 bg-neutral-50 p-3 space-y-1">
                            <p className="font-semibold text-neutral-900">Safety Precautions</p>
                            <p className="text-neutral-700">{res.precautions}</p>
                          </div>
                        )}
                        {res.irrigationCare && (
                          <div className="rounded-xl border border-neutral-200 bg-neutral-50 p-3 space-y-1">
                            <p className="font-semibold text-neutral-900">Irrigation Care</p>
                            <p className="text-neutral-700">{res.irrigationCare}</p>
                          </div>
                        )}
                        {res.soilHygiene && (
                          <div className="rounded-xl border border-neutral-200 bg-neutral-50 p-3 space-y-1">
                            <p className="font-semibold text-neutral-900">Soil & Field Hygiene</p>
                            <p className="text-neutral-700">{res.soilHygiene}</p>
                          </div>
                        )}
                      </div>
                    )}

                    {res.farmerActionPlan && (
                      <div className="rounded-xl border border-green-200 bg-green-50/50 p-3.5 space-y-1.5 text-xs">
                        <p className="font-semibold text-green-900">Farmer Action Plan</p>
                        <p className="text-neutral-800">
                          <strong>Now:</strong> {res.farmerActionPlan.immediate}
                        </p>
                        <p className="text-neutral-800">
                          <strong>Next 3–5 Days:</strong> {res.farmerActionPlan.nextFewDays}
                        </p>
                        <p className="text-neutral-800">
                          <strong>When to Seek Expert Help:</strong> {res.farmerActionPlan.seekExpert}
                        </p>
                      </div>
                    )}

                    {Array.isArray(res.sources) && res.sources.length > 0 && (
                      <div className="flex flex-wrap items-center gap-2 text-[11px] text-neutral-600">
                        <span className="font-semibold">Sources:</span>
                        {res.sources.map((s: { org: string; url: string; accessed?: string }, sIdx: number) => (
                          <a
                            key={sIdx}
                            href={s.url}
                            target="_blank"
                            rel="noreferrer"
                            className="underline hover:text-neutral-950"
                          >
                            {s.org}
                            {s.accessed ? ` (Accessed ${s.accessed})` : ''}
                          </a>
                        ))}
                      </div>
                    )}

                    <button
                      type="button"
                      onClick={() => onNavigate('pest-management')}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-neutral-900 underline cursor-pointer"
                    >
                      <span>{t(language, 'openPestGuideLink')}</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>

                    {res.closingLine && (
                      <p className="text-[11px] text-neutral-600 border-t border-neutral-200 pt-3">
                        {renderClosingLine(res.closingLine)}
                      </p>
                    )}
                  </div>
                );
              })}
          </div>
        </div>
      </div>
    </div>
  );
};
