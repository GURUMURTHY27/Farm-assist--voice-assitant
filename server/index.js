import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import cors from 'cors';
import multer from 'multer';
import {
  getProfile,
  updateProfile,
  addPredictionHistory,
  listPredictions,
  toggleSavedPrediction,
  deletePrediction,
  saveFeedback,
  listFeedback,
} from './db.js';
import { getCropModel, getYieldModel, predictCropRecommendation, predictCropYield } from './ml/predictor.js';
import { analyzeSoilQuality, calculateFarmingCosts } from './services/agronomy.js';
import { fetchWeatherForecast, geocodeCity, lookupPincode, reverseGeocode } from './services/weather.js';
import { PEST_PREVENTION_DB } from './services/pestDb.js';
import { analyzeLeafImage, getModelReadiness, runDiseaseSelfTest } from './services/diseaseDetector.js';
import { answerFarmingQuestion } from './services/assistant.js';

const app = express();
const PORT = Number(process.env.PORT || 8000);

app.use(cors());
app.use(express.json({ limit: '5mb' }));

const ALLOWED_IMAGE_MIMES = new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/webp']);
const MAX_DISEASE_UPLOAD_FILES = Number(process.env.MAX_DISEASE_UPLOAD_FILES || 25);

async function forwardToExternalDiseaseService(file, { identifyOnly = false, selectedCrop = '' } = {}) {
  const diseaseUrl = process.env.DISEASE_MODEL_URL?.trim();
  if (!diseaseUrl) return null;

  const apiKey = process.env.DISEASE_MODEL_API_KEY?.trim();
  const headers = apiKey ? { Authorization: `Bearer ${apiKey}` } : undefined;
  const maxAttempts = 3;

  let lastErr;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const form = new FormData();
      form.append('file', new Blob([file.buffer], { type: file.mimetype }), file.originalname || 'leaf.jpg');
      if (identifyOnly) form.append('identifyOnly', 'true');
      if (selectedCrop) form.append('selectedCrop', selectedCrop);

      const modelRes = await fetch(diseaseUrl, {
        method: 'POST',
        headers,
        body: form,
        signal: AbortSignal.timeout(55000),
      });
      const extData = await modelRes.json().catch(() => ({}));
      if (modelRes.ok) {
        return { ok: true, status: modelRes.status, data: extData };
      }
      if ((modelRes.status === 502 || modelRes.status === 503 || modelRes.status === 504) && attempt < maxAttempts) {
        await new Promise((r) => setTimeout(r, attempt * 800));
        continue;
      }
      return { ok: false, status: modelRes.status, data: extData };
    } catch (err) {
      lastErr = err;
      if (attempt < maxAttempts) {
        await new Promise((r) => setTimeout(r, attempt * 800));
        continue;
      }
    }
  }
  const err = new Error(lastErr?.message || 'External AI service unavailable after retries.');
  err.statusCode = 502;
  throw err;
}

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024, files: MAX_DISEASE_UPLOAD_FILES },
});

// Warm ML models on boot
const cropModelMeta = getCropModel();
const yieldModelMeta = getYieldModel();

app.get('/api/health', (_req, res) => {
  res.json({
    status: 'ok',
    service: 'Farm-Assist API',
    models: {
      cropRecommendation: {
        ready: true,
        cropCount: cropModelMeta.cropCount || Object.keys(cropModelMeta.classes).length,
        modelType: cropModelMeta.modelType,
        testAccuracyPercent: cropModelMeta.testAccuracyPercent,
      },
      cropYield: {
        ready: true,
        modelType: yieldModelMeta.modelType,
        testRMSE_tonnesPerHa: yieldModelMeta.testRMSE_tonnesPerHa,
      },
      cropDisease: {
        configured: true,
        mode: process.env.DISEASE_MODEL_URL?.trim()
          ? 'external_python_tf_pytorch'
          : 'local_onnx_clip_and_mobilenetv2',
      },
      weatherPrimary: {
        googleConfigured: Boolean(process.env.GOOGLE_WEATHER_API_KEY?.trim() || process.env.GOOGLE_MAPS_API_KEY?.trim()),
      },
    },
  });
});

app.get('/api/ready', (_req, res) => {
  const mem = process.memoryUsage();
  res.json({
    status: 'ready',
    uptimeSeconds: Math.round(process.uptime()),
    memoryMB: {
      rss: Math.round(mem.rss / 1048576),
      heapUsed: Math.round(mem.heapUsed / 1048576),
      heapTotal: Math.round(mem.heapTotal / 1048576),
    },
    diseaseModels: getModelReadiness(),
    weatherConfigured: Boolean(process.env.GOOGLE_WEATHER_API_KEY?.trim() || process.env.GOOGLE_MAPS_API_KEY?.trim()),
  });
});

// Location & Geocoding
app.get('/api/location/pincode/:pincode', async (req, res) => {
  try {
    const data = await lookupPincode(req.params.pincode);
    res.json(data);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.get('/api/location/search', async (req, res) => {
  try {
    const data = await geocodeCity(req.query.q);
    res.json(data);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.get('/api/location/reverse', async (req, res) => {
  try {
    const lat = Number(req.query.lat);
    const lon = Number(req.query.lon);
    if (Number.isNaN(lat) || Number.isNaN(lon)) {
      return res.status(400).json({ error: 'Valid numeric lat and lon are required.' });
    }
    const data = await reverseGeocode(lat, lon);
    res.json(data);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// Module 1: Weather Prediction (Primary: Google Weather API -> Fallback: Open-Meteo)
app.get('/api/weather', async (req, res) => {
  try {
    let lat = req.query.lat !== undefined ? Number(req.query.lat) : null;
    let lon = req.query.lon !== undefined ? Number(req.query.lon) : null;
    let locationName = req.query.name ? String(req.query.name) : '';
    const forceRefresh = req.query.refresh === 'true';

    if (req.query.q) {
      const geo = await geocodeCity(String(req.query.q));
      lat = geo.latitude ?? 12.9901;
      lon = geo.longitude ?? 77.7119;
      locationName = geo.fullLabel;
    } else if (lat === null || lon === null || Number.isNaN(lat) || Number.isNaN(lon)) {
      lat = 12.9901;
      lon = 77.7119;
      locationName = locationName || 'Mahadevapura, Bengaluru';
    } else if (!locationName) {
      const rev = await reverseGeocode(lat, lon).catch(() => null);
      locationName = rev?.fullLabel || `${lat.toFixed(3)}, ${lon.toFixed(3)}`;
    }

    const forecast = await fetchWeatherForecast({
      lat,
      lon,
      locationName,
      forceRefresh,
    });
    res.json(forecast);
  } catch (err) {
    res.status(502).json({ error: err.message || 'Unable to fetch weather data from all sources.' });
  }
});

// Module 2: AI Crop Adviser (Top 10 ranked crops across 33 crops with suitability %)
app.post('/api/crop/recommend', (req, res) => {
  try {
    const {
      N,
      P,
      K,
      ph,
      temperature,
      humidity,
      rainfall,
      location = '',
      season = 'Kharif',
      soilType = 'Any',
      waterAvailability = 'Moderate',
      latitude = null,
      forecast = null,
    } = req.body;
    const nums = { N, P, K, ph, temperature, humidity, rainfall };
    for (const [k, v] of Object.entries(nums)) {
      if (v === undefined || v === null || v === '' || Number.isNaN(Number(v))) {
        return res.status(400).json({ error: `Valid numeric value required for ${k}.` });
      }
    }
    if (Number(ph) < 2 || Number(ph) > 11) {
      return res.status(400).json({ error: 'Soil pH must be between 2.0 and 11.0.' });
    }

    const result = predictCropRecommendation({
      N: Number(N),
      P: Number(P),
      K: Number(K),
      ph: Number(ph),
      temperature: Number(temperature),
      humidity: Number(humidity),
      rainfall: Number(rainfall),
      location: String(location),
      season: String(season),
      soilType: String(soilType),
      waterAvailability: String(waterAvailability),
      latitude: latitude !== null && latitude !== undefined ? Number(latitude) : null,
      forecast,
    });

    const record = addPredictionHistory({
      module: 'crop-adviser',
      title: `Crop Recommendation: ${result.primaryRecommendation.crop} (${result.primaryRecommendation.suitabilityPercent}%)`,
      location: String(location),
      input: { N: Number(N), P: Number(P), K: Number(K), ph: Number(ph), temperature: Number(temperature), humidity: Number(humidity), rainfall: Number(rainfall), season, location },
      result,
    });

    res.json({ ...result, historyId: record.id });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Module 3: Crop Disease Detection AI (Supports both single-image and multi-image multipart/form-data)
app.post('/api/disease/predict', (req, res) => {
  const uploadFields = upload.fields([
    { name: 'image', maxCount: MAX_DISEASE_UPLOAD_FILES },
    { name: 'images', maxCount: MAX_DISEASE_UPLOAD_FILES },
  ]);

  uploadFields(req, res, async (uploadErr) => {
    try {
      if (uploadErr) {
        if (uploadErr.code === 'LIMIT_FILE_SIZE') {
          return res.status(400).json({ error: 'Image size exceeds 10 MB limit. Please upload a smaller image.' });
        }
        if (uploadErr.code === 'LIMIT_FILE_COUNT' || uploadErr.code === 'LIMIT_UNEXPECTED_FILE') {
          return res.status(400).json({
            error: `Upload limit exceeded or unexpected field. Send up to ${MAX_DISEASE_UPLOAD_FILES} files under "image" or "images".`,
          });
        }
        return res.status(400).json({ error: uploadErr.message || 'Invalid file upload.' });
      }

      const filesMap = req.files && typeof req.files === 'object' ? req.files : {};
      const allFiles = [
        ...(Array.isArray(filesMap.image) ? filesMap.image : []),
        ...(Array.isArray(filesMap.images) ? filesMap.images : []),
      ];

      if (allFiles.length === 0) {
        return res.status(400).json({ error: 'Please upload one or more crop or leaf image files.' });
      }

      const identifyOnly = String(req.body?.identifyOnly || '') === 'true';
      const sharedSelectedCrop = req.body?.selectedCrop ? String(req.body.selectedCrop).trim() : '';
      const isExplicitBatch = String(req.body?.batch || '') === 'true' || allFiles.length > 1;

      // Single-file backward-compatible path
      if (!isExplicitBatch && allFiles.length === 1) {
        const singleFile = allFiles[0];
        if (!ALLOWED_IMAGE_MIMES.has(singleFile.mimetype.toLowerCase())) {
          return res.status(400).json({
            error: 'Unsupported file format. Please upload a JPG, JPEG, PNG, or WEBP image.',
          });
        }

        const extResult = await forwardToExternalDiseaseService(singleFile, {
          identifyOnly,
          selectedCrop: sharedSelectedCrop,
        });
        if (extResult) {
          if (!extResult.ok) {
            return res.status(extResult.status).json(extResult.data);
          }
          return res.json(extResult.data);
        }

        let timeoutId;
        const timeoutPromise = new Promise((_, reject) => {
          const err = new Error('Disease detection timed out while initializing models. Please retry in a moment.');
          err.statusCode = 503;
          timeoutId = setTimeout(() => reject(err), 75000);
        });
        let result;
        try {
          result = await Promise.race([
            analyzeLeafImage(singleFile.buffer, singleFile.mimetype, { identifyOnly, selectedCrop: sharedSelectedCrop }),
            timeoutPromise,
          ]);
        } finally {
          clearTimeout(timeoutId);
        }

        if (!result.isFarmImage) {
          return res.status(422).json(result);
        }

        if (
          !identifyOnly &&
          !result.disagreement &&
          !result.unsupportedCrop &&
          !result.lowCropConfidence &&
          !result.lowDiseaseConfidence &&
          !result.uncertain
        ) {
          const record = addPredictionHistory({
            module: 'crop-disease',
            title: `Disease Scan: ${result.crop} — ${result.disease} (${result.confidencePercent}%)`,
            input: { filename: singleFile.originalname, sizeBytes: singleFile.size, selectedCrop: sharedSelectedCrop || result.crop },
            result,
          });
          return res.json({ ...result, historyId: record.id });
        }

        return res.json(result);
      }

      // Multi-file batch path: validate each file individually, generate safe unique filenames, never abort valid files on one bad file
      let perFileCrops = [];
      if (req.body?.selectedCrops) {
        try {
          const parsed = JSON.parse(String(req.body.selectedCrops));
          if (Array.isArray(parsed)) perFileCrops = parsed;
        } catch {
          perFileCrops = [];
        }
      }

      const seenFileKeys = new Set();
      const batchResults = [];

      for (let i = 0; i < allFiles.length; i++) {
        const file = allFiles[i];
        const baseName = path.basename(file.originalname || `leaf_${i + 1}.jpg`).replace(/[^a-zA-Z0-9._-]/g, '_');
        const fileId = `img_${i + 1}_${crypto.randomUUID().slice(0, 8)}`;
        const safeFilename = `${fileId}_${baseName}`;
        const dupKey = `${file.originalname}::${file.size}`;

        if (seenFileKeys.has(dupKey)) {
          batchResults.push({
            index: i,
            fileId,
            originalName: file.originalname,
            safeFilename,
            ok: false,
            status: 400,
            error: `Duplicate image skipped: ${file.originalname}`,
            result: null,
          });
          continue;
        }
        seenFileKeys.add(dupKey);

        if (!ALLOWED_IMAGE_MIMES.has(file.mimetype.toLowerCase())) {
          batchResults.push({
            index: i,
            fileId,
            originalName: file.originalname,
            safeFilename,
            ok: false,
            status: 400,
            error: `Unsupported file format for ${file.originalname}. Please upload JPG, JPEG, PNG, or WEBP.`,
            result: null,
          });
          continue;
        }

        const cropForFile = typeof perFileCrops[i] === 'string' && perFileCrops[i].trim()
          ? perFileCrops[i].trim()
          : sharedSelectedCrop;

        try {
          const extResult = await forwardToExternalDiseaseService(file, {
            identifyOnly,
            selectedCrop: cropForFile,
          });
          let result;
          if (extResult) {
            if (!extResult.ok) {
              batchResults.push({
                index: i,
                fileId,
                originalName: file.originalname,
                safeFilename,
                ok: false,
                status: extResult.status,
                error: extResult.data?.error || `External AI error (${extResult.status}) for ${file.originalname}.`,
                result: extResult.data || null,
              });
              continue;
            }
            result = extResult.data;
          } else {
            let timeoutId;
            const timeoutPromise = new Promise((_, reject) => {
              const err = new Error(`Disease detection timed out for ${file.originalname}.`);
              err.statusCode = 503;
              timeoutId = setTimeout(() => reject(err), 75000);
            });
            try {
              result = await Promise.race([
                analyzeLeafImage(file.buffer, file.mimetype, { identifyOnly, selectedCrop: cropForFile }),
                timeoutPromise,
              ]);
            } finally {
              clearTimeout(timeoutId);
            }
          }

          if (!result.isFarmImage) {
            batchResults.push({
              index: i,
              fileId,
              originalName: file.originalname,
              safeFilename,
              ok: false,
              status: 422,
              error: result.error || 'Please upload only farm related images.',
              result,
            });
            continue;
          }

          batchResults.push({
            index: i,
            fileId,
            originalName: file.originalname,
            safeFilename,
            ok: true,
            status: 200,
            error: null,
            result,
          });
        } catch (itemErr) {
          batchResults.push({
            index: i,
            fileId,
            originalName: file.originalname,
            safeFilename,
            ok: false,
            status: itemErr.statusCode || 500,
            error: itemErr.message || `Failed to process ${file.originalname}.`,
            result: null,
          });
        }
      }

      // Combined assessment across valid completed images (group by crop + disease without averaging unrelated images)
      const validDiagnoses = batchResults.filter(
        (r) => r.ok && r.result && r.result.disease && !r.result.lowDiseaseConfidence && !r.result.unsupportedCrop
      );
      const groupCounts = {};
      for (const item of validDiagnoses) {
        const key = `${item.result.selectedCrop || item.result.crop}::${item.result.disease}`;
        groupCounts[key] = (groupCounts[key] || 0) + 1;
      }
      const sameCropDiseaseMatches = Object.entries(groupCounts)
        .filter(([, count]) => count >= 2)
        .map(([key, count]) => {
          const [crop, disease] = key.split('::');
          return { crop, disease, count };
        });

      const succeeded = batchResults.filter((r) => r.ok).length;
      const failed = batchResults.length - succeeded;

      return res.json({
        batch: true,
        total: batchResults.length,
        succeeded,
        failed,
        combinedAssessment: {
          sameCropDiseaseMatches,
          distinctGroupCount: Object.keys(groupCounts).length,
          note:
            sameCropDiseaseMatches.length > 0
              ? `Consistent findings across multiple photographs: ${sameCropDiseaseMatches
                  .map((m) => `${m.count} ${m.crop} photo(s) show ${m.disease}`)
                  .join('; ')}.`
              : validDiagnoses.length > 1
              ? 'Uploaded photographs show different crops or conditions; each result is reported independently.'
              : null,
        },
        results: batchResults,
      });
    } catch (err) {
      console.error('[DiseasePredict Error]', err);
      const code = err.statusCode || 500;
      res.status(code).json({ error: err.message || 'Could not process image.' });
    }
  });
});

// Module 4: Crop Yield Prediction AI
app.post('/api/yield/predict', (req, res) => {
  try {
    const {
      crop,
      landAreaAcres,
      soilType,
      N,
      P,
      K,
      rainfall,
      temperature,
      irrigation,
      season,
      location = '',
    } = req.body;

    if (!crop || !landAreaAcres || Number(landAreaAcres) <= 0) {
      return res.status(400).json({ error: 'Crop type and positive land area are required.' });
    }

    const result = predictCropYield({
      crop,
      landAreaAcres: Number(landAreaAcres),
      soilType: soilType || 'Red Loam',
      N: Number(N),
      P: Number(P),
      K: Number(K),
      rainfall: Number(rainfall),
      temperature: Number(temperature),
      irrigation: irrigation || 'Irrigated',
      season: season || 'Kharif',
    });

    const record = addPredictionHistory({
      module: 'crop-yield',
      title: `Yield Estimate: ${result.crop} (${result.totalEstimatedTonnes} t)`,
      location: String(location),
      input: { crop, landAreaAcres: Number(landAreaAcres), soilType, N: Number(N), P: Number(P), K: Number(K), rainfall: Number(rainfall), temperature: Number(temperature), irrigation, season, location },
      result,
    });

    res.json({ ...result, historyId: record.id });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Module 5: Soil Quality Analysis
app.post('/api/soil/analyze', (req, res) => {
  try {
    const { N, P, K, ph, soilType = 'Red Loam', location = '' } = req.body;
    if ([N, P, K, ph].some((v) => v === undefined || v === '' || Number.isNaN(Number(v)))) {
      return res.status(400).json({ error: 'Please enter valid numeric values for N, P, K, and Soil pH.' });
    }
    const result = analyzeSoilQuality({ N: Number(N), P: Number(P), K: Number(K), ph: Number(ph), soilType });
    const record = addPredictionHistory({
      module: 'soil-analysis',
      title: `Soil Health: ${result.overallStatus} (${result.score}/100)`,
      location: String(location),
      input: { N: Number(N), P: Number(P), K: Number(K), ph: Number(ph), soilType },
      result,
    });
    res.json({ ...result, historyId: record.id });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Module 6: Farming Cost Estimation
app.post('/api/cost/estimate', (req, res) => {
  try {
    const result = calculateFarmingCosts(req.body);
    const record = addPredictionHistory({
      module: 'cost-estimation',
      title: `Cost Estimate: ₹${result.totalEstimatedExpenditure.toLocaleString('en-IN')}`,
      input: req.body,
      result,
    });
    res.json({ ...result, historyId: record.id });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Module 7: Crop Prevention & Pest Management
app.get('/api/pests', (req, res) => {
  const crop = req.query.crop ? String(req.query.crop).toLowerCase() : null;
  if (crop) {
    const found = PEST_PREVENTION_DB.find((item) => item.crop.toLowerCase().includes(crop));
    return res.json(found || PEST_PREVENTION_DB[0]);
  }
  res.json(PEST_PREVENTION_DB);
});

app.post('/api/assistant/ask', async (req, res) => {
  try {
    const { question, language = 'en', locationName = 'Mahadevapura, Bengaluru' } = req.body;
    const response = await answerFarmingQuestion({ question, language, locationName });
    res.json(response);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.get('/api/profile', (_req, res) => {
  res.json(getProfile());
});

app.put('/api/profile', (req, res) => {
  try {
    res.json(updateProfile(req.body));
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.get('/api/history', (req, res) => {
  const savedOnly = req.query.saved === 'true';
  const module = req.query.module ? String(req.query.module) : null;
  res.json(listPredictions({ savedOnly, module }));
});

app.patch('/api/history/:id/save', (req, res) => {
  const updated = toggleSavedPrediction(Number(req.params.id), Boolean(req.body.saved));
  if (!updated) return res.status(404).json({ error: 'Record not found.' });
  res.json(updated);
});

app.delete('/api/history/:id', (req, res) => {
  deletePrediction(Number(req.params.id));
  res.json({ deleted: true });
});

app.get('/api/search', (req, res) => {
  const q = String(req.query.q || '').trim().toLowerCase();
  if (!q) return res.json({ modules: [], crops: [], pests: [], history: [] });

  const modules = [
    { id: 'weather', name: 'Weather Prediction', desc: 'Live temperature, 24-hour & 7-day forecast, AQI, farming warnings' },
    { id: 'crop-adviser', name: 'AI Crop Adviser', desc: 'NPK & pH ML crop recommendations with pincode tracking' },
    { id: 'crop-disease', name: 'Crop Disease AI', desc: 'Upload leaf photo for trained AI disease detection & 7-day weather' },
    { id: 'crop-yield', name: 'Crop Yield AI', desc: 'Predict harvest tonnes/acre based on soil, rainfall & irrigation' },
    { id: 'soil-analysis', name: 'Soil Quality Analysis', desc: 'Analyze NPK, pH, deficiencies and fertilizer amendments' },
    { id: 'cost-estimation', name: 'Farming Cost Estimation', desc: 'Calculate cultivation expenses, cost/acre and profit estimates' },
    { id: 'pest-management', name: 'Crop Prevention & Pest Management', desc: 'Crop diseases, IPM pest control & weather early warnings' },
  ].filter((m) => m.name.toLowerCase().includes(q) || m.desc.toLowerCase().includes(q));

  const crops = Object.keys(cropModelMeta.classes)
    .filter((c) => c.toLowerCase().includes(q))
    .map((c) => ({
      crop: c,
      seasons: cropModelMeta.classes[c].seasons,
    }));

  const pests = PEST_PREVENTION_DB.filter(
    (p) =>
      p.crop.toLowerCase().includes(q) ||
      p.diseases.some((d) => d.name.toLowerCase().includes(q) || d.symptoms.toLowerCase().includes(q)) ||
      p.pests.some((ps) => ps.name.toLowerCase().includes(q))
  );

  const history = listPredictions({ limit: 50 }).filter(
    (h) => h.title.toLowerCase().includes(q) || (h.location || '').toLowerCase().includes(q)
  );

  res.json({ modules, crops, pests, history });
});

app.get('/api/feedback', (_req, res) => {
  res.json(listFeedback());
});

app.post('/api/feedback', (req, res) => {
  const { name, contact, category, message } = req.body;
  if (!name || !message) {
    return res.status(400).json({ error: 'Name and feedback message are required.' });
  }
  const saved = saveFeedback({ name, contact, category, message });
  res.status(201).json(saved);
});

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DIST_DIR = path.join(__dirname, '..', 'dist');
if (fs.existsSync(path.join(DIST_DIR, 'index.html'))) {
  app.use(express.static(DIST_DIR));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api/')) return next();
    res.sendFile(path.join(DIST_DIR, 'index.html'));
  });
}

const server = app.listen(PORT, '0.0.0.0', () => {
  console.log(`Farm-Assist API server listening on http://0.0.0.0:${PORT}`);
  if (process.env.SKIP_STARTUP_MODEL_PRELOAD !== 'true' && process.env.NODE_ENV !== 'production') {
    runDiseaseSelfTest().catch((err) => {
      console.error('[DiseasePipeline Self-Test Warning]', err.message);
    });
  }
});

function shutdownGracefully(signal) {
  console.log(`[Server] Received ${signal}, shutting down gracefully...`);
  server.close(() => {
    console.log('[Server] HTTP server closed.');
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 10000).unref();
}

process.on('SIGTERM', () => shutdownGracefully('SIGTERM'));
process.on('SIGINT', () => shutdownGracefully('SIGINT'));
