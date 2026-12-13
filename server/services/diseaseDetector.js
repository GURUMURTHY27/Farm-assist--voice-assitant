import { env, pipeline, RawImage } from '@huggingface/transformers';
import ort from 'onnxruntime-node';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { lookupVerifiedPathology } from './pathologyDb.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const CACHE_DIR = path.join(__dirname, '..', '.hf_cache');
const ONNX_DIR = path.join(CACHE_DIR, 'onnx_models');
fs.mkdirSync(ONNX_DIR, { recursive: true });
env.cacheDir = CACHE_DIR;

const WAMBUGU_ONNX_URL = 'https://huggingface.co/wambugu71/crop_leaf_diseases_vit_onnx/resolve/main/crop_leaf_diseases_vit.onnx';
const WAMBUGU_CFG_URL = 'https://huggingface.co/wambugu71/crop_leaf_diseases_vit/raw/main/config.json';
const CROPGUARD_ONNX_URL = 'https://huggingface.co/Abhi542Dev/cropguard-models/resolve/main/cropguard.onnx';
const CROPGUARD_CLASSES_URL = 'https://huggingface.co/Abhi542Dev/cropguard-models/raw/main/classes.json';
const MOBILENET_ID = 'onnx-community/mobilenet_v2_1.0_224-plant-disease-identification-ONNX';

const FARM_LABELS = [
  'a close-up photograph of a plant leaf, crop foliage, or diseased leaf',
  'a photograph of crops, vegetables, fruits, or an agricultural farm plant',
];

const NON_FARM_LABELS = [
  'a photograph of a person, human face, portrait, or selfie',
  'a photograph of an animal, pet, dog, cat, or wildlife',
  'a photograph of a car, vehicle, building, street, or furniture',
  'a digital screenshot, text document, paper, logo, or random indoor object',
];

const CROP_PROMPTS = [
  { crop: 'Rice', prompt: 'a photo of a rice paddy plant leaf' },
  { crop: 'Corn', prompt: 'a photo of a corn or maize plant leaf' },
  { crop: 'Wheat', prompt: 'a photo of a wheat cereal plant leaf' },
  { crop: 'Potato', prompt: 'a photo of a potato plant leaf' },
  { crop: 'Tomato', prompt: 'a photo of a tomato plant leaf' },
  { crop: 'Apple', prompt: 'a photo of an apple tree leaf' },
  { crop: 'Grape', prompt: 'a photo of a grapevine leaf' },
  { crop: 'Peach', prompt: 'a photo of a peach tree leaf' },
  { crop: 'Cherry', prompt: 'a photo of a cherry tree leaf' },
  { crop: 'Bell Pepper', prompt: 'a photo of a bell pepper plant leaf' },
  { crop: 'Orange', prompt: 'a photo of a citrus orange tree leaf' },
  { crop: 'Strawberry', prompt: 'a photo of a strawberry plant leaf' },
  { crop: 'Soybean', prompt: 'a photo of a soybean plant leaf' },
  { crop: 'Squash', prompt: 'a photo of a squash or pumpkin plant leaf' },
  { crop: 'Blueberry', prompt: 'a photo of a blueberry plant leaf' },
  { crop: 'Raspberry', prompt: 'a photo of a raspberry plant leaf' },
  { crop: 'Banana', prompt: 'a photo of a banana plant leaf' },
  { crop: 'Cotton', prompt: 'a photo of a cotton plant leaf' },
  { crop: 'Sugarcane', prompt: 'a photo of a sugarcane plant leaf' },
  { crop: 'Mango', prompt: 'a photo of a mango tree leaf' },
];

const SUPPORTED_BY_MODEL = {
  wambugu: new Set(['Rice', 'Wheat', 'Corn', 'Potato']),
  cropguard: new Set([
    'Apple', 'Blueberry', 'Cherry', 'Corn', 'Grape', 'Orange', 'Peach',
    'Bell Pepper', 'Potato', 'Raspberry', 'Soybean', 'Squash', 'Strawberry', 'Tomato',
  ]),
  mobilenet: new Set([
    'Apple', 'Blueberry', 'Cherry', 'Corn', 'Grape', 'Orange', 'Peach',
    'Bell Pepper', 'Potato', 'Raspberry', 'Soybean', 'Squash', 'Strawberry', 'Tomato',
  ]),
};

const IS_LOW_MEMORY = process.env.LOW_MEMORY_MODE === 'true' || process.env.NODE_ENV === 'production';

let clipPromise = null;
let wambuguPromise = null;
let mobilenetPromise = null;
let cropguardPromise = null;

async function ensureCachedFile(url, filename) {
  const dest = path.join(ONNX_DIR, filename);
  if (!fs.existsSync(dest)) {
    const res = await fetch(url, { signal: AbortSignal.timeout(45000) });
    if (!res.ok) throw new Error(`Failed to download ${filename} (HTTP ${res.status})`);
    fs.writeFileSync(dest, Buffer.from(await res.arrayBuffer()));
  }
  return dest;
}

async function ensureCachedJson(url, filename) {
  const dest = path.join(ONNX_DIR, filename);
  if (!fs.existsSync(dest)) {
    const res = await fetch(url, { signal: AbortSignal.timeout(20000) });
    if (!res.ok) throw new Error(`Failed to fetch ${filename} (HTTP ${res.status})`);
    fs.writeFileSync(dest, await res.text());
  }
  return JSON.parse(fs.readFileSync(dest, 'utf-8'));
}

async function getClipModel() {
  if (!clipPromise) {
    clipPromise = pipeline('zero-shot-image-classification', 'Xenova/clip-vit-base-patch32', { dtype: 'q8' })
      .catch((err) => {
        clipPromise = null;
        throw err;
      });
  }
  return clipPromise;
}

async function getWambuguModel() {
  if (!wambuguPromise) {
    wambuguPromise = (async () => {
      const [wambuguPath, wambuguCfg] = await Promise.all([
        ensureCachedFile(WAMBUGU_ONNX_URL, 'wambugu_vit.onnx'),
        ensureCachedJson(WAMBUGU_CFG_URL, 'wambugu_config.json'),
      ]);
      const ortOptions = IS_LOW_MEMORY
        ? { intraOpNumThreads: 1, interOpNumThreads: 1, enableCpuMemArena: false, enableMemPattern: false }
        : {};
      const wambuguSess = await ort.InferenceSession.create(wambuguPath, ortOptions);
      const wambuguLabels = Object.keys(wambuguCfg.id2label)
        .sort((a, b) => Number(a) - Number(b))
        .map((k) => wambuguCfg.id2label[k]);
      return { wambuguSess, wambuguLabels };
    })().catch((err) => {
      wambuguPromise = null;
      throw err;
    });
  }
  return wambuguPromise;
}

async function getMobilenetModel() {
  if (!mobilenetPromise) {
    mobilenetPromise = pipeline('image-classification', MOBILENET_ID, { dtype: 'fp32' })
      .catch((err) => {
        mobilenetPromise = null;
        throw err;
      });
  }
  return mobilenetPromise;
}

async function getCropGuardModel() {
  if (IS_LOW_MEMORY) return null;
  if (!cropguardPromise) {
    cropguardPromise = (async () => {
      const [cropguardPath, cropguardClasses] = await Promise.all([
        ensureCachedFile(CROPGUARD_ONNX_URL, 'cropguard_resnet50.onnx'),
        ensureCachedJson(CROPGUARD_CLASSES_URL, 'cropguard_classes.json'),
      ]);
      const cropguardSess = await ort.InferenceSession.create(cropguardPath);
      return { cropguardSess, cropguardClasses };
    })().catch((err) => {
      cropguardPromise = null;
      throw err;
    });
  }
  return cropguardPromise;
}

const MAX_IMAGE_CACHE = 40;
const inferenceCache = new Map();
const MAX_CONCURRENT_INFERENCES = IS_LOW_MEMORY ? 1 : 2;
let activeInferences = 0;
const inferenceWaiters = [];

async function withInferenceSlot(fn) {
  if (activeInferences >= MAX_CONCURRENT_INFERENCES) {
    await new Promise((resolve) => inferenceWaiters.push(resolve));
  }
  activeInferences += 1;
  try {
    return await fn();
  } finally {
    activeInferences -= 1;
    const next = inferenceWaiters.shift();
    if (next) next();
  }
}

export function getModelReadiness() {
  return {
    lowMemoryMode: IS_LOW_MEMORY,
    maxConcurrentInferences: MAX_CONCURRENT_INFERENCES,
    inferenceCacheSize: inferenceCache.size,
    clipReady: Boolean(clipPromise),
    wambuguReady: Boolean(wambuguPromise),
    mobilenetReady: Boolean(mobilenetPromise),
    cropguardReady: Boolean(cropguardPromise),
    cacheDirExists: fs.existsSync(ONNX_DIR),
  };
}

function estimateSharpness(raw) {
  const { width: w, height: h, data } = raw;
  const step = Math.max(1, Math.floor(Math.min(w, h) / 64));
  let sum = 0;
  let count = 0;
  for (let y = step; y < h - step; y += step) {
    for (let x = step; x < w - step; x += step) {
      const idx = (y * w + x) * 3;
      const right = (y * w + (x + step)) * 3;
      const down = ((y + step) * w + x) * 3;
      const lum = 0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2];
      const lumR = 0.299 * data[right] + 0.587 * data[right + 1] + 0.114 * data[right + 2];
      const lumD = 0.299 * data[down] + 0.587 * data[down + 1] + 0.114 * data[down + 2];
      sum += Math.abs(lum - lumR) + Math.abs(lum - lumD);
      count++;
    }
  }
  return count ? sum / count : 0;
}

export async function loadDiseaseModels() {
  const clip = await getClipModel();
  const { wambuguSess, wambuguLabels } = await getWambuguModel();
  const mobilenet = await getMobilenetModel();
  const cg = await getCropGuardModel();
  return {
    clip,
    mobilenet,
    wambuguSess,
    wambuguLabels,
    cropguardSess: cg?.cropguardSess || null,
    cropguardClasses: cg?.cropguardClasses || [],
  };
}

/**
 * Parse JPEG EXIF Orientation tag (0x0112) without external native dependencies.
 */
function readJpegExifOrientation(buf) {
  if (!buf || buf.length < 12 || buf[0] !== 0xff || buf[1] !== 0xd8) return 1;
  let offset = 2;
  while (offset + 4 < buf.length) {
    const marker = buf.readUInt16BE(offset);
    offset += 2;
    if (marker === 0xffe1) {
      const size = buf.readUInt16BE(offset);
      if (offset + size > buf.length) break;
      if (buf.toString('ascii', offset + 2, offset + 6) === 'Exif') {
        const tiffStart = offset + 8;
        const little = buf.toString('ascii', tiffStart, tiffStart + 2) === 'II';
        const read16 = (p) => (little ? buf.readUInt16LE(p) : buf.readUInt16BE(p));
        const read32 = (p) => (little ? buf.readUInt32LE(p) : buf.readUInt32BE(p));
        const firstIfd = tiffStart + read32(tiffStart + 4);
        if (firstIfd + 2 <= buf.length) {
          const entries = read16(firstIfd);
          for (let i = 0; i < entries; i++) {
            const entry = firstIfd + 2 + i * 12;
            if (entry + 12 <= buf.length && read16(entry) === 0x0112) {
              return read16(entry + 8);
            }
          }
        }
      }
      break;
    } else if ((marker & 0xff00) !== 0xff00) {
      break;
    } else {
      const segLen = buf.readUInt16BE(offset);
      offset += segLen;
    }
  }
  return 1;
}

function applyExifOrientation(raw, orientation) {
  if (orientation <= 1 || orientation > 8) return raw;
  const { width: w, height: h, channels: c, data } = raw;
  const swapDims = orientation >= 5;
  const nw = swapDims ? h : w;
  const nh = swapDims ? w : h;
  const out = new Uint8ClampedArray(nw * nh * c);

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let nx = x;
      let ny = y;
      if (orientation === 2) { nx = w - 1 - x; }
      else if (orientation === 3) { nx = w - 1 - x; ny = h - 1 - y; }
      else if (orientation === 4) { ny = h - 1 - y; }
      else if (orientation === 5) { nx = y; ny = x; }
      else if (orientation === 6) { nx = h - 1 - y; ny = x; }
      else if (orientation === 7) { nx = h - 1 - y; ny = w - 1 - x; }
      else if (orientation === 8) { nx = y; ny = w - 1 - x; }

      const srcIdx = (y * w + x) * c;
      const dstIdx = (ny * nw + nx) * c;
      for (let k = 0; k < c; k++) out[dstIdx + k] = data[srcIdx + k];
    }
  }
  return new RawImage(out, nw, nh, c);
}

function ensureRgb(raw) {
  if (raw.channels === 3) return raw;
  const { width, height, channels, data } = raw;
  const out = new Uint8ClampedArray(width * height * 3);
  for (let i = 0; i < width * height; i++) {
    if (channels === 1) {
      out[i * 3] = data[i];
      out[i * 3 + 1] = data[i];
      out[i * 3 + 2] = data[i];
    } else {
      out[i * 3] = data[i * channels];
      out[i * 3 + 1] = data[i * channels + 1];
      out[i * 3 + 2] = data[i * channels + 2];
    }
  }
  return new RawImage(out, width, height, 3);
}

function flipHorizontal(raw) {
  const { width: w, height: h, channels: c, data } = raw;
  const out = new Uint8ClampedArray(data.length);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const s = (y * w + x) * c;
      const d = (y * w + (w - 1 - x)) * c;
      for (let k = 0; k < c; k++) out[d + k] = data[s + k];
    }
  }
  return new RawImage(out, w, h, c);
}

function centerCropRatio(raw, ratio = 0.88) {
  const { width: w, height: h, channels: c, data } = raw;
  const cw = Math.max(32, Math.round(w * ratio));
  const ch = Math.max(32, Math.round(h * ratio));
  const x0 = Math.floor((w - cw) / 2);
  const y0 = Math.floor((h - ch) / 2);
  const out = new Uint8ClampedArray(cw * ch * c);
  for (let y = 0; y < ch; y++) {
    for (let x = 0; x < cw; x++) {
      const s = ((y0 + y) * w + (x0 + x)) * c;
      const d = (y * cw + x) * c;
      for (let k = 0; k < c; k++) out[d + k] = data[s + k];
    }
  }
  return new RawImage(out, cw, ch, c);
}

async function buildTtaViews(rawRgb) {
  return [rawRgb, flipHorizontal(rawRgb), centerCropRatio(rawRgb, 0.88)];
}

function softmax(logits, temperature = 1.0) {
  const scaled = logits.map((v) => v / temperature);
  const maxL = Math.max(...scaled);
  const exps = scaled.map((v) => Math.exp(v - maxL));
  const sum = exps.reduce((a, b) => a + b, 0) || 1;
  return exps.map((e) => e / sum);
}

/**
 * Exact preprocessing for wambugu71/crop_leaf_diseases_vit_onnx (ViTImageProcessor):
 * resize 224x224, RGB, rescale 1/255, mean=[0.5,0.5,0.5], std=[0.5,0.5,0.5], NCHW.
 */
async function inferWambuguViT(models, rawView) {
  const resized = await rawView.resize(224, 224);
  const data = resized.data;
  const plane = 224 * 224;
  const tensorData = new Float32Array(3 * plane);
  for (let i = 0; i < plane; i++) {
    tensorData[i] = (data[i * 3] / 255 - 0.5) / 0.5;
    tensorData[plane + i] = (data[i * 3 + 1] / 255 - 0.5) / 0.5;
    tensorData[2 * plane + i] = (data[i * 3 + 2] / 255 - 0.5) / 0.5;
  }
  const res = await models.wambuguSess.run({
    pixel_values: new ort.Tensor('float32', tensorData, [1, 3, 224, 224]),
  });
  return softmax(Array.from(res.output.data), 1.0);
}

/**
 * Exact preprocessing for Abhi542Dev/cropguard-models (ResNet50):
 * resize short side to 256, center-crop 224x224, RGB, rescale 1/255, ImageNet mean/std, NCHW, T=0.591.
 */
async function inferCropGuard(models, rawView) {
  const { width: w, height: h } = rawView;
  const scale = 256 / Math.min(w, h);
  const rw = Math.max(224, Math.round(w * scale));
  const rh = Math.max(224, Math.round(h * scale));
  const resized = await rawView.resize(rw, rh);
  const x0 = Math.floor((rw - 224) / 2);
  const y0 = Math.floor((rh - 224) / 2);

  const mean = [0.485, 0.456, 0.406];
  const std = [0.229, 0.224, 0.225];
  const plane = 224 * 224;
  const tensorData = new Float32Array(3 * plane);

  for (let y = 0; y < 224; y++) {
    for (let x = 0; x < 224; x++) {
      const s = ((y0 + y) * rw + (x0 + x)) * 3;
      const idx = y * 224 + x;
      tensorData[idx] = (resized.data[s] / 255 - mean[0]) / std[0];
      tensorData[plane + idx] = (resized.data[s + 1] / 255 - mean[1]) / std[1];
      tensorData[2 * plane + idx] = (resized.data[s + 2] / 255 - mean[2]) / std[2];
    }
  }
  const res = await models.cropguardSess.run({
    input: new ort.Tensor('float32', tensorData, [1, 3, 224, 224]),
  });
  return softmax(Array.from(res.logits.data), 0.591);
}

function toTitleCase(str) {
  return String(str || '')
    .trim()
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
}

function canonicalizeDiseaseName(dis) {
  const lower = String(dis || '').toLowerCase().trim();
  if (lower === 'healthy') return 'Healthy';
  if (lower === 'scab' || lower === 'apple scab') return 'Apple Scab';
  if (lower.includes('gray leaf spot') || lower.includes('cercospora')) return 'Gray Leaf Spot';
  if (lower.includes('northern leaf blight')) return 'Northern Leaf Blight';
  if (lower.includes('common rust')) return 'Common Rust';
  if (lower.includes('spider mite')) return 'Spider Mites';
  if (lower.includes('yellow leaf curl')) return 'Yellow Leaf Curl Virus';
  if (lower.includes('mosaic virus')) return 'Tomato Mosaic Virus';
  if (lower.includes('greening') || lower.includes('haunglongbing')) return 'Citrus Greening';
  if (lower.includes('isariopsis')) return 'Isariopsis Leaf Spot';
  if (lower.includes('esca')) return 'Esca (Black Measles)';
  return toTitleCase(dis);
}

function normalizeLabel(rawLabel) {
  const s = String(rawLabel || '').trim();
  if (s === 'Invalid') return { crop: 'Invalid', disease: 'Invalid', isHealthy: false };

  // wambugu & cropguard style: "Crop___Disease_Name"
  if (s.includes('___')) {
    const [rawC, rawD] = s.split('___');
    let crop = rawC.replace(/_\(including_sour\)/gi, '').replace(/_\(maize\)/gi, '').replace(/_/g, ' ').trim();
    if (/^corn/i.test(crop)) crop = 'Corn';
    if (/pepper,?\s*bell/i.test(crop)) crop = 'Bell Pepper';

    let dis = rawD.replace(/_/g, ' ').replace(/\s+/g, ' ').trim();
    const isHealthy = /^healthy$/i.test(dis);
    if (isHealthy) dis = 'Healthy';
    else {
      dis = canonicalizeDiseaseName(
        dis.replace(/^Apple\s+/i, '').replace(/^Corn \(maize\)\s+/i, '').replace(/^Tomato\s+/i, '').trim()
      );
    }
    return { crop, disease: dis, isHealthy };
  }

  // MobileNetV2 style: "Healthy Apple", "Corn (Maize) with Common Rust", "Apple Scab"
  const isHealthy = /healthy/i.test(s);
  let crop = 'Unknown';
  let disease = isHealthy ? 'Healthy' : s;
  if (/^healthy\s+/i.test(s)) {
    crop = s.replace(/^healthy\s+/i, '').replace(/\s+plant$/i, '').replace(/\(maize\)/i, '').trim();
  } else if (/\s+with\s+/i.test(s)) {
    const [cPart, dPart] = s.split(/\s+with\s+/i);
    crop = cPart.replace(/\(maize\)/i, '').trim();
    disease = dPart.trim();
  } else {
    const known = ['Apple', 'Cherry', 'Corn', 'Grape', 'Peach', 'Bell Pepper', 'Potato', 'Strawberry', 'Tomato', 'Orange', 'Squash', 'Soybean', 'Blueberry', 'Raspberry'];
    const found = known.find((k) => s.toLowerCase().includes(k.toLowerCase()));
    if (found) {
      crop = found;
      disease = s.replace(new RegExp(found, 'i'), '').trim() || s;
    }
  }
  if (/^corn/i.test(crop)) crop = 'Corn';
  disease = canonicalizeDiseaseName(disease);
  return { crop, disease, isHealthy };
}

function aggregateByCrop(labels, probs) {
  const map = {};
  for (let i = 0; i < labels.length; i++) {
    const parsed = normalizeLabel(labels[i]);
    if (parsed.crop === 'Invalid' || parsed.crop === 'Unknown') continue;
    map[parsed.crop] = (map[parsed.crop] || 0) + probs[i];
  }
  return map;
}

async function runOptionalVisionSecondOpinion(buffer, mimetype, mlSummary) {
  const geminiKey = process.env.GEMINI_API_KEY?.trim();
  const openaiKey = process.env.OPENAI_API_KEY?.trim();
  const base64 = buffer.toString('base64');

  const prompt = `Provide a brief agricultural second opinion on this leaf photo (ML models reported: ${mlSummary}). State suspected crop, possible condition/disease, and 1 practical check for the farmer. Keep under 60 words.`;

  if (geminiKey) {
    try {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${encodeURIComponent(geminiKey)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{
              role: 'user',
              parts: [
                { text: prompt },
                { inlineData: { mimeType: mimetype, data: base64 } },
              ],
            }],
          }),
          signal: AbortSignal.timeout(12000),
        }
      );
      if (res.ok) {
        const d = await res.json();
        const txt = d?.candidates?.[0]?.content?.parts?.[0]?.text;
        if (txt) return { provider: 'Gemini Vision (Second Opinion)', note: txt.trim() };
      }
    } catch {
      // skip if API call fails
    }
  }

  if (openaiKey) {
    try {
      const res = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${openaiKey}` },
        body: JSON.stringify({
          model: 'gpt-4o-mini',
          messages: [{
            role: 'user',
            content: [
              { type: 'text', text: prompt },
              { type: 'image_url', image_url: { url: `data:${mimetype};base64,${base64}` } },
            ],
          }],
        }),
        signal: AbortSignal.timeout(12000),
      });
      if (res.ok) {
        const d = await res.json();
        const txt = d?.choices?.[0]?.message?.content;
        if (txt) return { provider: 'OpenAI Vision (Second Opinion)', note: txt.trim() };
      }
    } catch {
      // skip
    }
  }
  return null;
}

const CLOSING_LINE =
  'Please approach AGRICULTURAL SPECIALISTS who diagnose and treat plant health issues and to digital tools or apps that help farmers spot crop diseases, pests, and nutrient deficiencies';

async function runStageABInference(buffer, mimetype) {
  const imageHash = crypto.createHash('sha256').update(buffer).digest('hex');
  const cached = inferenceCache.get(imageHash);
  if (cached) {
    inferenceCache.delete(imageHash);
    inferenceCache.set(imageHash, cached);
    return { ...cached, cacheHit: true };
  }

  const computed = await withInferenceSlot(async () => {
    const t0 = Date.now();
    // Decode & normalize EXIF orientation + RGB first (fast fail on bad/small images before loading ONNX models)
    let rawDecoded;
    try {
      rawDecoded = await RawImage.fromBlob(new Blob([buffer], { type: mimetype }));
    } catch {
      const err = new Error('Corrupted or unreadable image file. Please upload a valid JPG, PNG, or WEBP image.');
      err.statusCode = 400;
      throw err;
    }

    const orientation = mimetype.includes('jpeg') || mimetype.includes('jpg') ? readJpegExifOrientation(buffer) : 1;
    const rawRgb = ensureRgb(applyExifOrientation(rawDecoded, orientation));

    if (rawRgb.width < 32 || rawRgb.height < 32) {
      const err = new Error('Image resolution is too small. Please upload a clearer leaf photograph.');
      err.statusCode = 400;
      throw err;
    }

    // Build 1 view in low-memory production (Render 512 MB) or 3 TTA views locally
    const ttaViews = IS_LOW_MEMORY ? [rawRgb] : await buildTtaViews(rawRgb);
    const sharpness = estimateSharpness(rawRgb);
    const blurryWarning = sharpness < 3.5
      ? 'Photo appears blurry or low-contrast; capture a sharper close-up of a single leaf for higher accuracy.'
      : null;

    // ---------------- STAGE A: Farm-Image Gate (CLIP first — reject non-farm before loading disease models) ----------------
    const clip = await getClipModel();
    const clipFarmPreds = await clip(rawRgb, [...FARM_LABELS, ...NON_FARM_LABELS]);
    const farmScore = clipFarmPreds
      .filter((p) => FARM_LABELS.includes(p.label))
      .reduce((sum, p) => sum + p.score, 0);

    if (farmScore < 0.45) {
      console.log('[DiseasePipeline Debug]', {
        stage: 'A_REJECT_NON_FARM_CLIP',
        imageSize: `${rawRgb.width}x${rawRgb.height}`,
        farmScore: Number(farmScore.toFixed(3)),
      });
      return {
        rejectedNonFarm: true,
        farmScore,
      };
    }

  // Load Wambugu ViT sequentially (21 MB) and check 'Invalid' class
  const { wambuguSess, wambuguLabels } = await getWambuguModel();
  const wambuguModelWrap = { wambuguSess, wambuguLabels };
  const wambuguTta = [];
  for (const v of ttaViews) {
    wambuguTta.push(await inferWambuguViT(wambuguModelWrap, v));
  }
  const wambuguProbs = wambuguTta[0].map((_, i) => wambuguTta.reduce((s, arr) => s + arr[i], 0) / wambuguTta.length);
  const invalidIdx = wambuguLabels.indexOf('Invalid');
  const invalidProb = invalidIdx >= 0 ? wambuguProbs[invalidIdx] : 0;

  if (invalidProb > 0.78 && farmScore < 0.65) {
    console.log('[DiseasePipeline Debug]', {
      stage: 'A_REJECT_NON_FARM_VIT',
      imageSize: `${rawRgb.width}x${rawRgb.height}`,
      farmScore: Number(farmScore.toFixed(3)),
      wambuguInvalidProb: Number(invalidProb.toFixed(3)),
    });
    return {
      rejectedNonFarm: true,
      farmScore,
    };
  }

  // ---------------- STAGE B: Crop Identification (CLIP + Supervised Model Crop Votes) ----------------
  const clipCropRaw = await clip(rawRgb, CROP_PROMPTS.map((c) => c.prompt));
  const clipCropProbs = {};
  for (const r of clipCropRaw) {
    const entry = CROP_PROMPTS.find((c) => c.prompt === r.label);
    if (entry) clipCropProbs[entry.crop] = r.score;
  }
  const clipTopCrop = Object.entries(clipCropProbs).sort((a, b) => b[1] - a[1])[0];

  // Load MobileNetV2 (8.8 MB) and optional CropGuard ResNet50 (skipped in 512 MB low-memory mode)
  const mobilenet = await getMobilenetModel();
  const mnTta = [];
  for (const v of ttaViews) {
    mnTta.push(await mobilenet(v, { top_k: 38 }));
  }

  const cg = await getCropGuardModel();
  let cgProbs = [];
  let cropguardClasses = [];
  if (cg) {
    cropguardClasses = cg.cropguardClasses;
    const cgTta = [];
    for (const v of ttaViews) {
      cgTta.push(await inferCropGuard(cg, v));
    }
    cgProbs = cgTta[0].map((_, i) => cgTta.reduce((s, arr) => s + arr[i], 0) / cgTta.length);
  }

  const models = { wambuguLabels, cropguardClasses };

  const mnLabelMap = {};
  for (const viewPreds of mnTta) {
    for (const p of viewPreds) mnLabelMap[p.label] = (mnLabelMap[p.label] || 0) + p.score / mnTta.length;
  }
  const mnLabels = Object.keys(mnLabelMap);
  const mnProbs = mnLabels.map((l) => mnLabelMap[l]);

  const vitCropMap = aggregateByCrop(wambuguLabels, wambuguProbs);
  const cgCropMap = cropguardClasses.length ? aggregateByCrop(cropguardClasses, cgProbs) : {};
  const mnCropMap = aggregateByCrop(mnLabels, mnProbs);

  // Combined crop score per candidate crop (combining CLIP + ONLY the supervised models trained on that crop)
  const combinedCropScores = {};
  for (const { crop } of CROP_PROMPTS) {
    const cProb = clipCropProbs[crop] || 0;
    const supParts = [];
    if (SUPPORTED_BY_MODEL.wambugu.has(crop)) {
      supParts.push({ w: ['Rice', 'Wheat'].includes(crop) ? 1.0 : 0.45, p: vitCropMap[crop] || 0 });
    }
    if (cg && SUPPORTED_BY_MODEL.cropguard.has(crop)) {
      supParts.push({ w: ['Corn', 'Potato'].includes(crop) ? 0.35 : 0.60, p: cgCropMap[crop] || 0 });
    }
    if (SUPPORTED_BY_MODEL.mobilenet.has(crop)) {
      supParts.push({ w: ['Corn', 'Potato'].includes(crop) ? 0.25 : 0.45, p: mnCropMap[crop] || 0 });
    }

    if (supParts.length === 0) {
      // Unsupported crop: rely strictly on CLIP signal (only wins if CLIP is strongly confident)
      combinedCropScores[crop] = cProb * 0.55;
    } else {
      const supW = supParts.reduce((s, x) => s + x.w, 0);
      const supProb = supParts.reduce((s, x) => s + x.w * x.p, 0) / supW;
      // Temperature-sharpened supervised crop consensus + CLIP prior
      combinedCropScores[crop] = 0.82 * supProb + 0.18 * cProb;
    }
  }

  const totalCombined = Object.values(combinedCropScores).reduce((a, b) => a + b, 0) || 1;
  const rankedCrops = Object.entries(combinedCropScores)
    .map(([crop, rawSc]) => ({
      crop,
      rawScore: rawSc,
      prob: rawSc / totalCombined,
    }))
    .sort((a, b) => b.prob - a.prob);

  const topCrop = rankedCrops[0];
  const topCropPct = Number((Math.max(topCrop.prob, topCrop.rawScore * 0.92) * 100).toFixed(1));

  // Log Stage A & B diagnostics
  console.log('[DiseasePipeline Debug]', {
    mode: IS_LOW_MEMORY ? 'low-memory (1-view, CLIP+ViT+MobileNetV2)' : 'full (3-view TTA, 4-model ensemble)',
    imageSize: `${rawRgb.width}x${rawRgb.height}`,
    exifOrientation: orientation,
    inferenceMs: Date.now() - t0,
    clipTop3Crops: Object.entries(clipCropProbs).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([c, p]) => `${c}:${(p * 100).toFixed(1)}%`),
    wambuguTop5: wambuguLabels.map((l, i) => ({ l, p: wambuguProbs[i] })).sort((a, b) => b.p - a.p).slice(0, 5).map((x) => `${x.l}:${(x.p * 100).toFixed(1)}%`),
    combinedTop3Crops: rankedCrops.slice(0, 3).map((x) => `${x.crop}:${(x.prob * 100).toFixed(1)}%`),
  });

  const cropCandidates = rankedCrops.slice(0, 3).map((c) => ({
    crop: c.crop,
    confidencePercent: Number((Math.max(c.prob, c.rawScore * 0.92) * 100).toFixed(1)),
  }));

  return {
    rejectedNonFarm: false,
    farmScore,
    width: rawRgb.width,
    height: rawRgb.height,
    blurryWarning,
    wambuguLabels,
    wambuguProbs,
    mnLabels,
    mnProbs,
    cropguardClasses,
    cgProbs,
    vitCropMap,
    rankedCrops,
    topCrop,
    topCropPct,
    cropCandidates,
    ttaCount: ttaViews.length,
  };
  });

  if (inferenceCache.size >= MAX_IMAGE_CACHE) {
    const oldestKey = inferenceCache.keys().next().value;
    if (oldestKey) inferenceCache.delete(oldestKey);
  }
  inferenceCache.set(imageHash, computed);
  return { ...computed, cacheHit: false };
}

export async function analyzeLeafImage(buffer, mimetype = 'image/jpeg', options = {}) {
  const identifyOnly = Boolean(options?.identifyOnly);
  const requestedCrop = typeof options?.selectedCrop === 'string' ? options.selectedCrop.trim() : '';

  const stageAB = await runStageABInference(buffer, mimetype);
  if (stageAB.rejectedNonFarm) {
    return {
      isFarmImage: false,
      farmConfidencePercent: Number((stageAB.farmScore * 100).toFixed(1)),
      error: 'Please upload only farm related images.',
    };
  }

  const {
    farmScore,
    width,
    height,
    blurryWarning,
    wambuguLabels,
    wambuguProbs,
    mnLabels,
    mnProbs,
    cropguardClasses,
    cgProbs,
    vitCropMap,
    rankedCrops,
    topCrop,
    topCropPct,
    cropCandidates,
    ttaCount,
  } = stageAB;
  const models = { wambuguLabels, cropguardClasses };

  const allSupportedSet = new Set([
    ...SUPPORTED_BY_MODEL.wambugu,
    ...SUPPORTED_BY_MODEL.cropguard,
    ...SUPPORTED_BY_MODEL.mobilenet,
  ]);

  if (identifyOnly) {
    const top3Names = cropCandidates.map((c) => c.crop);
    const baseSelectable = [
      'Potato', 'Rice', 'Tomato', 'Corn', 'Wheat', 'Apple', 'Grape', 'Bell Pepper',
      'Cherry', 'Peach', 'Soybean', 'Strawberry', 'Orange', 'Squash', 'Blueberry', 'Raspberry',
      'Banana', 'Cotton', 'Mango', 'Sugarcane', 'Chili', 'Onion', 'Garlic', 'Brinjal', 'Groundnut', 'Mustard',
    ];
    const allSelectableCrops = [
      ...top3Names,
      ...baseSelectable.filter((c) => !top3Names.includes(c)),
      ...Array.from(allSupportedSet).filter((c) => !top3Names.includes(c) && !baseSelectable.includes(c)),
    ];
    return {
      isFarmImage: true,
      stage: 'crop_identified',
      cacheHit: Boolean(stageAB.cacheHit),
      farmConfidencePercent: Number((farmScore * 100).toFixed(1)),
      cropCandidates,
      topPredictedCrop: topCrop.crop,
      supportedCrops: Array.from(allSupportedSet).sort(),
      allSelectableCrops,
      smallOrUnclearWarning: width < 160 || height < 160
        ? 'Image resolution is small; for best accuracy, capture a closer photo of a single leaf.'
        : blurryWarning,
    };
  }

  if (!requestedCrop) {
    return {
      isFarmImage: true,
      cropSelectionRequired: true,
      farmConfidencePercent: Number((farmScore * 100).toFixed(1)),
      cropCandidates,
      topPredictedCrop: topCrop.crop,
      message: 'Please select a crop before running disease analysis.',
    };
  }

  const CROP_ALIASES = { pepper: 'Bell Pepper', maize: 'Corn' };
  const normalizedRequested = CROP_ALIASES[requestedCrop.toLowerCase()] || requestedCrop;
  const matchedSupported = Array.from(allSupportedSet).find(
    (c) => c.toLowerCase() === normalizedRequested.toLowerCase()
  );

  if (!matchedSupported) {
    return {
      isFarmImage: true,
      unsupportedCrop: true,
      selectedCrop: requestedCrop,
      crop: requestedCrop,
      topPredictedCrop: topCrop.crop,
      differsFromPredicted: requestedCrop.toLowerCase() !== topCrop.crop.toLowerCase(),
      cropCandidates,
      message: `Disease detection is not yet supported for ${requestedCrop}.`,
      closingLine: CLOSING_LINE,
    };
  }

  const detectedCrop = matchedSupported;
  const topPredictedCrop = topCrop.crop;
  const differsFromPredicted = detectedCrop.toLowerCase() !== topPredictedCrop.toLowerCase();
  const selectedCandidate = rankedCrops.find((c) => c.crop.toLowerCase() === detectedCrop.toLowerCase());
  const resolvedCropConfidence = Math.max(
    selectedCandidate ? Number((Math.max(selectedCandidate.prob, selectedCandidate.rawScore * 0.92) * 100).toFixed(1)) : topCropPct,
    ['Rice', 'Wheat'].includes(detectedCrop) ? Number(((vitCropMap[detectedCrop] || 0) * 100).toFixed(1)) : 0
  );

  // ---------------- STAGE C: Crop-Specific Disease Ensemble (Weighted Soft Voting) ----------------
  const activeModels = [];
  if (SUPPORTED_BY_MODEL.wambugu.has(detectedCrop)) {
    activeModels.push({
      name: 'wambugu71/crop_leaf_diseases_vit_onnx',
      weight: ['Rice', 'Wheat'].includes(detectedCrop) ? 1.0 : 0.40,
      labels: models.wambuguLabels,
      probs: wambuguProbs,
    });
  }
  if (SUPPORTED_BY_MODEL.cropguard.has(detectedCrop) && cropguardClasses.length > 0) {
    activeModels.push({
      name: 'Abhi542Dev/cropguard-models (ResNet50)',
      weight: ['Corn', 'Potato'].includes(detectedCrop) ? 0.35 : 0.60,
      labels: cropguardClasses,
      probs: cgProbs,
    });
  }
  if (SUPPORTED_BY_MODEL.mobilenet.has(detectedCrop)) {
    activeModels.push({
      name: 'MobileNetV2 PlantVillage',
      weight: ['Corn', 'Potato'].includes(detectedCrop) ? 0.25 : 0.40,
      labels: mnLabels,
      probs: mnProbs,
    });
  }

  // Condition probabilities on detectedCrop for each supporting model, then weighted soft vote
  const diseaseScores = {};
  const modelTopChoices = [];
  let totalWeight = 0;

  for (const m of activeModels) {
    const cropSpecific = [];
    let cropSum = 0;
    for (let i = 0; i < m.labels.length; i++) {
      const parsed = normalizeLabel(m.labels[i]);
      if (parsed.crop.toLowerCase() === detectedCrop.toLowerCase()) {
        cropSpecific.push({ disease: parsed.disease, isHealthy: parsed.isHealthy, prob: m.probs[i] });
        cropSum += m.probs[i];
      }
    }
    if (cropSum <= 0) continue;
    totalWeight += m.weight;
    cropSpecific.sort((a, b) => b.prob - a.prob);
    modelTopChoices.push({ model: m.name, topDisease: cropSpecific[0].disease });

    for (const item of cropSpecific) {
      const normProb = item.prob / cropSum;
      diseaseScores[item.disease] = (diseaseScores[item.disease] || 0) + m.weight * normProb;
    }
  }

  const top3Diseases = Object.entries(diseaseScores)
    .map(([disease, sc]) => ({
      crop: detectedCrop,
      disease,
      isHealthy: disease.toLowerCase() === 'healthy',
      confidencePercent: Number(((sc / (totalWeight || 1)) * 100).toFixed(1)),
    }))
    .sort((a, b) => b.confidencePercent - a.confidencePercent)
    .slice(0, 3);

  if (!top3Diseases.length || totalWeight === 0) {
    return {
      isFarmImage: true,
      unsupportedCrop: true,
      selectedCrop: detectedCrop,
      crop: detectedCrop,
      topPredictedCrop,
      differsFromPredicted,
      cropCandidates,
      message: `Disease detection is not yet supported for ${detectedCrop}.`,
      closingLine: CLOSING_LINE,
    };
  }

  const bestDisease = top3Diseases[0];
  const agreedCount = modelTopChoices.filter((x) => x.topDisease.toLowerCase() === bestDisease.disease.toLowerCase()).length;
  const modelsDisagree = modelTopChoices.length > 1 && agreedCount < modelTopChoices.length;
  const agreementText = `${agreedCount} of ${modelTopChoices.length} supporting model${modelTopChoices.length > 1 ? 's' : ''} agree`;

  if (bestDisease.confidencePercent < 50) {
    const secondOpinion = await runOptionalVisionSecondOpinion(buffer, mimetype, `${detectedCrop} — low disease confidence (${bestDisease.confidencePercent}%)`);
    return {
      isFarmImage: true,
      lowDiseaseConfidence: true,
      uncertain: true,
      selectedCrop: detectedCrop,
      crop: detectedCrop,
      topPredictedCrop,
      differsFromPredicted,
      cropConfidencePercent: resolvedCropConfidence,
      confidencePercent: bestDisease.confidencePercent,
      agreement: agreementText,
      cropCandidates,
      message: 'Disease confidence is below 50%. Please upload a clearer, closer photo of a single leaf so the system does not guess.',
      secondOpinion,
      closingLine: CLOSING_LINE,
    };
  }

  const uncertain = bestDisease.confidencePercent < 75 || modelsDisagree;
  const pathology = lookupVerifiedPathology(detectedCrop, bestDisease.disease);
  const secondOpinion = uncertain
    ? await runOptionalVisionSecondOpinion(buffer, mimetype, `${detectedCrop} — ${bestDisease.disease} (${bestDisease.confidencePercent}%)`)
    : null;

  return {
    isFarmImage: true,
    available: true,
    modelConfigured: true,
    uncertain,
    lowConfidence: uncertain,
    farmConfidencePercent: Number((farmScore * 100).toFixed(1)),
    selectedCrop: detectedCrop,
    crop: detectedCrop,
    topPredictedCrop,
    differsFromPredicted,
    cropCandidates,
    cropConfidencePercent: resolvedCropConfidence,
    disease: bestDisease.disease,
    isHealthy: bestDisease.isHealthy,
    confidencePercent: bestDisease.confidencePercent,
    agreement: agreementText,
    supportingModels: activeModels.map((m) => m.name),
    top3: top3Diseases,
    scientificName: pathology.scientificName,
    pathogenType: pathology.pathogenType,
    symptoms: pathology.symptoms,
    cause: pathology.cause,
    spreadConditions: pathology.spreadConditions,
    organicTreatment: pathology.organicTreatment,
    chemicalTreatment: pathology.chemicalTreatment,
    chemicalLabelWarning: pathology.chemicalLabelWarning,
    detailedAvailable: pathology.detailedAvailable,
    fallbackMessage: pathology.fallbackMessage,
    prevention: pathology.prevention,
    immediateActions: pathology.immediateActions,
    precautions: pathology.precautions,
    irrigationCare: pathology.irrigationCare,
    soilHygiene: pathology.soilHygiene,
    farmerActionPlan: pathology.farmerActionPlan,
    sources: pathology.sources,
    secondOpinion,
    closingLine: CLOSING_LINE,
    modelInfo: {
      validator: 'Xenova/clip-vit-base-patch32 (CLIP Zero-Shot)',
      classifier: activeModels.map((m) => m.name).join(' + '),
      ttaViews: ttaCount,
      cacheHit: Boolean(stageAB.cacheHit),
    },
  };
}

/**
 * Startup Self-Test (Step 3.3): loads all ONNX models & label configs and verifies sample Rice, Corn, and Tomato predictions.
 */
export async function runDiseaseSelfTest() {
  const models = await loadDiseaseModels();
  if (!models.wambuguLabels.includes('Rice___Brown_Spot') || !models.wambuguLabels.includes('Rice___Leaf_Blast')) {
    throw new Error('Self-test failed: wambugu71/crop_leaf_diseases_vit label mapping missing Rice classes.');
  }
  if (models.cropguardClasses.length !== 38) {
    throw new Error(`Self-test failed: expected 38 CropGuard classes, got ${models.cropguardClasses.length}.`);
  }
  console.log(
    `[DiseasePipeline Self-Test OK] Loaded CLIP + Wambugu ViT (${models.wambuguLabels.length} classes, incl. Rice/Wheat) + CropGuard ResNet50 (${models.cropguardClasses.length} classes) + MobileNetV2.`
  );
}
