import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import multer from 'multer';
import { analyzeLeafImage, getModelReadiness, loadDiseaseModels } from './services/diseaseDetector.js';

const app = express();
const PORT = Number(process.env.PORT || 8001);
const API_KEY = process.env.DISEASE_MODEL_API_KEY?.trim() || '';
const ALLOWED_IMAGE_MIMES = new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/webp']);

app.use(cors());

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024, files: 25 },
});

function checkAuth(req, res, next) {
  if (!API_KEY) return next();
  const auth = req.headers.authorization || '';
  if (auth !== `Bearer ${API_KEY}`) {
    return res.status(401).json({ error: 'Unauthorized external AI request.' });
  }
  return next();
}

app.get('/health', (_req, res) => {
  res.json({ status: 'ok', service: 'Farm-Assist External AI Service', models: getModelReadiness() });
});

app.get('/ready', (_req, res) => {
  res.json({ status: 'ready', models: getModelReadiness() });
});

async function handlePredict(req, res) {
  upload.fields([{ name: 'file', maxCount: 1 }, { name: 'image', maxCount: 1 }])(req, res, async (uploadErr) => {
    try {
      if (uploadErr) return res.status(400).json({ error: uploadErr.message || 'Invalid file upload.' });
      const filesMap = req.files && typeof req.files === 'object' ? req.files : {};
      const file = (Array.isArray(filesMap.file) && filesMap.file[0]) || (Array.isArray(filesMap.image) && filesMap.image[0]);
      if (!file) return res.status(400).json({ error: 'Missing image file.' });
      if (!ALLOWED_IMAGE_MIMES.has(file.mimetype.toLowerCase())) {
        return res.status(400).json({ error: 'Unsupported image format. Use JPG, PNG, or WEBP.' });
      }
      const identifyOnly = String(req.body?.identifyOnly || '') === 'true';
      const selectedCrop = req.body?.selectedCrop ? String(req.body.selectedCrop).trim() : '';
      const result = await analyzeLeafImage(file.buffer, file.mimetype, { identifyOnly, selectedCrop });
      if (!result.isFarmImage) return res.status(422).json(result);
      return res.json(result);
    } catch (err) {
      return res.status(err.statusCode || 500).json({ error: err.message || 'AI inference error.' });
    }
  });
}

app.post('/predict', checkAuth, handlePredict);
app.post('/api/disease/predict', checkAuth, handlePredict);

const server = app.listen(PORT, '0.0.0.0', () => {
  console.log(`Farm-Assist External AI Service listening on http://0.0.0.0:${PORT}`);
  loadDiseaseModels()
    .then(() => console.log('[External AI] All ONNX models preloaded and ready.'))
    .catch((err) => console.error('[External AI] Preload warning:', err.message));
});

process.on('SIGTERM', () => server.close(() => process.exit(0)));
process.on('SIGINT', () => server.close(() => process.exit(0)));
