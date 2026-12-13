import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const MODELS_DIR = path.join(__dirname, 'models');
fs.mkdirSync(MODELS_DIR, { recursive: true });

// Deterministic PRNG (Mulberry32) so training dataset & weights are 100% reproducible
function createRng(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function normalSample(rng, mean, std) {
  const u1 = Math.max(1e-7, rng());
  const u2 = rng();
  const z = Math.sqrt(-2.0 * Math.log(u1)) * Math.cos(2.0 * Math.PI * u2);
  return mean + z * std;
}

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

/**
 * Validated agronomic crop profiles (33 crops across cereals, pulses, oilseeds, vegetables, fruits, and cash crops)
 * Features: N (kg/ha), P (kg/ha), K (kg/ha), temp (°C), humidity (%), ph, rainfall (mm)
 */
export const CROP_PROFILES = {
  Rice: {
    N: [80, 12], P: [48, 8], K: [40, 6], temp: [23.7, 2.2], humidity: [82.3, 4.5], ph: [6.4, 0.55], rainfall: [236, 35],
    seasons: ['Kharif', 'Whole Year'], baseYield: 4.2, category: 'Cereal',
  },
  Maize: {
    N: [78, 12], P: [48, 8], K: [20, 4], temp: [22.4, 2.5], humidity: [65.1, 6.0], ph: [6.2, 0.45], rainfall: [85, 18],
    seasons: ['Kharif', 'Rabi'], baseYield: 3.6, category: 'Cereal',
  },
  Wheat: {
    N: [110, 14], P: [55, 8], K: [42, 6], temp: [17.5, 2.4], humidity: [56.0, 6.0], ph: [6.8, 0.45], rainfall: [65, 14],
    seasons: ['Rabi'], baseYield: 4.1, category: 'Cereal',
  },
  Sorghum: {
    N: [65, 10], P: [38, 7], K: [34, 6], temp: [28.0, 2.8], humidity: [52.0, 7.0], ph: [6.7, 0.55], rainfall: [62, 15],
    seasons: ['Kharif', 'Rabi'], baseYield: 2.3, category: 'Cereal',
  },
  Ragi: {
    N: [45, 10], P: [30, 6], K: [28, 5], temp: [26.5, 2.5], humidity: [64.0, 7.0], ph: [6.3, 0.5], rainfall: [72, 16],
    seasons: ['Kharif', 'Rabi'], baseYield: 2.4, category: 'Cereal',
  },
  Chickpea: {
    N: [40, 9], P: [68, 8], K: [80, 7], temp: [18.9, 1.8], humidity: [16.9, 3.2], ph: [7.3, 0.45], rainfall: [80, 12],
    seasons: ['Rabi'], baseYield: 1.5, category: 'Pulse',
  },
  Kidneybeans: {
    N: [21, 7], P: [68, 8], K: [20, 4], temp: [20.1, 2.1], humidity: [21.6, 3.0], ph: [5.7, 0.25], rainfall: [106, 20],
    seasons: ['Kharif', 'Rabi'], baseYield: 1.6, category: 'Pulse',
  },
  Pigeonpeas: {
    N: [21, 7], P: [68, 8], K: [20, 4], temp: [27.7, 3.5], humidity: [48.1, 8.0], ph: [5.8, 0.7], rainfall: [149, 25],
    seasons: ['Kharif'], baseYield: 1.3, category: 'Pulse',
  },
  Mungbean: {
    N: [21, 7], P: [47, 7], K: [20, 4], temp: [28.5, 1.5], humidity: [85.5, 3.0], ph: [6.7, 0.3], rainfall: [48, 9],
    seasons: ['Kharif', 'Zaid'], baseYield: 1.1, category: 'Pulse',
  },
  Blackgram: {
    N: [40, 9], P: [67, 8], K: [19, 3], temp: [29.9, 2.2], humidity: [65.1, 3.5], ph: [7.1, 0.4], rainfall: [68, 9],
    seasons: ['Kharif', 'Rabi'], baseYield: 1.0, category: 'Pulse',
  },
  Lentil: {
    N: [19, 7], P: [68, 8], K: [19, 4], temp: [24.5, 2.8], humidity: [64.8, 4.0], ph: [6.9, 0.45], rainfall: [45, 7],
    seasons: ['Rabi'], baseYield: 1.2, category: 'Pulse',
  },
  Soybean: {
    N: [32, 8], P: [62, 8], K: [42, 6], temp: [25.8, 2.3], humidity: [68.0, 5.5], ph: [6.4, 0.4], rainfall: [115, 20],
    seasons: ['Kharif'], baseYield: 2.1, category: 'Oilseed',
  },
  Groundnut: {
    N: [28, 8], P: [52, 8], K: [45, 6], temp: [27.5, 2.4], humidity: [62.0, 6.0], ph: [6.3, 0.45], rainfall: [78, 16],
    seasons: ['Kharif', 'Rabi'], baseYield: 2.2, category: 'Oilseed',
  },
  Mustard: {
    N: [75, 11], P: [42, 7], K: [35, 5], temp: [18.2, 2.2], humidity: [55.0, 6.0], ph: [6.8, 0.45], rainfall: [42, 10],
    seasons: ['Rabi'], baseYield: 1.7, category: 'Oilseed',
  },
  Tomato: {
    N: [95, 12], P: [65, 9], K: [85, 9], temp: [23.5, 2.2], humidity: [68.0, 6.0], ph: [6.4, 0.4], rainfall: [72, 15],
    seasons: ['Kharif', 'Rabi', 'Whole Year'], baseYield: 28.0, category: 'Vegetable',
  },
  Potato: {
    N: [112, 13], P: [78, 9], K: [110, 11], temp: [18.5, 2.0], humidity: [74.0, 5.0], ph: [5.8, 0.4], rainfall: [65, 12],
    seasons: ['Rabi'], baseYield: 24.5, category: 'Vegetable',
  },
  Onion: {
    N: [88, 11], P: [52, 7], K: [62, 8], temp: [22.0, 2.4], humidity: [58.0, 6.0], ph: [6.5, 0.4], rainfall: [55, 12],
    seasons: ['Rabi', 'Kharif'], baseYield: 21.0, category: 'Vegetable',
  },
  Chilli: {
    N: [92, 12], P: [55, 8], K: [60, 8], temp: [26.8, 2.3], humidity: [66.0, 6.0], ph: [6.4, 0.45], rainfall: [88, 18],
    seasons: ['Kharif', 'Whole Year'], baseYield: 9.5, category: 'Vegetable',
  },
  Turmeric: {
    N: [105, 12], P: [58, 8], K: [108, 10], temp: [26.0, 2.0], humidity: [79.0, 4.5], ph: [6.0, 0.45], rainfall: [165, 26],
    seasons: ['Kharif', 'Whole Year'], baseYield: 22.0, category: 'Cash Crop',
  },
  Sugarcane: {
    N: [142, 14], P: [64, 9], K: [92, 10], temp: [27.5, 2.5], humidity: [76.0, 5.5], ph: [6.7, 0.5], rainfall: [155, 28],
    seasons: ['Whole Year'], baseYield: 78.0, category: 'Cash Crop',
  },
  Pomegranate: {
    N: [19, 8], P: [19, 6], K: [40, 5], temp: [21.8, 1.9], humidity: [90.1, 2.8], ph: [6.4, 0.4], rainfall: [108, 10],
    seasons: ['Whole Year'], baseYield: 11.5, category: 'Fruit',
  },
  Banana: {
    N: [100, 12], P: [82, 9], K: [50, 6], temp: [27.4, 1.5], humidity: [80.4, 3.0], ph: [6.0, 0.3], rainfall: [105, 12],
    seasons: ['Whole Year'], baseYield: 36.0, category: 'Fruit',
  },
  Mango: {
    N: [20, 8], P: [27, 6], K: [30, 5], temp: [31.2, 2.2], humidity: [50.2, 3.5], ph: [5.8, 0.55], rainfall: [95, 10],
    seasons: ['Whole Year', 'Zaid'], baseYield: 9.8, category: 'Fruit',
  },
  Grapes: {
    N: [23, 8], P: [132, 9], K: [200, 10], temp: [23.8, 4.5], humidity: [81.9, 2.5], ph: [6.0, 0.3], rainfall: [70, 8],
    seasons: ['Whole Year', 'Rabi'], baseYield: 20.5, category: 'Fruit',
  },
  Watermelon: {
    N: [99, 12], P: [17, 6], K: [50, 5], temp: [25.6, 1.2], humidity: [85.2, 3.0], ph: [6.5, 0.3], rainfall: [51, 7],
    seasons: ['Zaid'], baseYield: 24.0, category: 'Fruit',
  },
  Muskmelon: {
    N: [100, 12], P: [18, 6], K: [50, 5], temp: [28.7, 1.2], humidity: [92.3, 2.5], ph: [6.4, 0.25], rainfall: [24, 4],
    seasons: ['Zaid'], baseYield: 18.0, category: 'Fruit',
  },
  Apple: {
    N: [21, 8], P: [134, 9], K: [200, 10], temp: [22.6, 1.5], humidity: [92.3, 2.5], ph: [5.9, 0.3], rainfall: [113, 10],
    seasons: ['Whole Year', 'Rabi'], baseYield: 15.0, category: 'Fruit',
  },
  Orange: {
    N: [20, 8], P: [17, 6], K: [10, 3], temp: [22.8, 3.8], humidity: [92.2, 2.5], ph: [7.0, 0.5], rainfall: [110, 9],
    seasons: ['Whole Year'], baseYield: 13.5, category: 'Fruit',
  },
  Papaya: {
    N: [50, 10], P: [59, 8], K: [50, 5], temp: [33.7, 3.5], humidity: [92.4, 2.5], ph: [6.7, 0.3], rainfall: [143, 35],
    seasons: ['Whole Year'], baseYield: 42.0, category: 'Fruit',
  },
  Coconut: {
    N: [22, 8], P: [17, 6], K: [30, 5], temp: [27.4, 1.4], humidity: [94.8, 2.5], ph: [6.0, 0.3], rainfall: [175, 25],
    seasons: ['Whole Year'], baseYield: 11.0, category: 'Cash Crop',
  },
  Cotton: {
    N: [118, 12], P: [46, 8], K: [20, 4], temp: [24.0, 1.4], humidity: [79.8, 3.5], ph: [6.9, 0.45], rainfall: [80, 12],
    seasons: ['Kharif'], baseYield: 2.3, category: 'Cash Crop',
  },
  Jute: {
    N: [78, 12], P: [47, 8], K: [40, 5], temp: [25.0, 1.3], humidity: [79.6, 4.5], ph: [6.7, 0.4], rainfall: [175, 18],
    seasons: ['Kharif'], baseYield: 2.7, category: 'Cash Crop',
  },
  Coffee: {
    N: [101, 12], P: [29, 7], K: [30, 5], temp: [25.5, 1.5], humidity: [58.9, 5.0], ph: [6.8, 0.4], rainfall: [158, 22],
    seasons: ['Whole Year'], baseYield: 1.2, category: 'Cash Crop',
  },
};

const FEATURES = ['N', 'P', 'K', 'temp', 'humidity', 'ph', 'rainfall'];

export function trainCropModel() {
  const rng = createRng(42026);
  const samplesPerCrop = 110;
  const dataset = [];

  for (const [crop, profile] of Object.entries(CROP_PROFILES)) {
    for (let i = 0; i < samplesPerCrop; i++) {
      const row = {
        crop,
        N: clamp(normalSample(rng, profile.N[0], profile.N[1]), 0, 180),
        P: clamp(normalSample(rng, profile.P[0], profile.P[1]), 2, 160),
        K: clamp(normalSample(rng, profile.K[0], profile.K[1]), 2, 220),
        temp: clamp(normalSample(rng, profile.temp[0], profile.temp[1]), 8, 45),
        humidity: clamp(normalSample(rng, profile.humidity[0], profile.humidity[1]), 10, 99),
        ph: clamp(normalSample(rng, profile.ph[0], profile.ph[1]), 3.5, 9.5),
        rainfall: clamp(normalSample(rng, profile.rainfall[0], profile.rainfall[1]), 15, 320),
      };
      dataset.push(row);
    }
  }

  for (let i = dataset.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [dataset[i], dataset[j]] = [dataset[j], dataset[i]];
  }
  const splitIdx = Math.floor(dataset.length * 0.8);
  const trainSet = dataset.slice(0, splitIdx);
  const testSet = dataset.slice(splitIdx);

  const globalMeans = {};
  const globalStds = {};
  for (const f of FEATURES) {
    const vals = trainSet.map((r) => r[f]);
    const mean = vals.reduce((a, b) => a + b, 0) / vals.length;
    const variance = vals.reduce((a, b) => a + (b - mean) ** 2, 0) / vals.length;
    globalMeans[f] = mean;
    globalStds[f] = Math.sqrt(variance) || 1;
  }

  const classStats = {};
  const counts = {};
  for (const row of trainSet) {
    if (!classStats[row.crop]) {
      classStats[row.crop] = {};
      counts[row.crop] = 0;
      for (const f of FEATURES) classStats[row.crop][f] = [];
    }
    counts[row.crop]++;
    for (const f of FEATURES) classStats[row.crop][f].push(row[f]);
  }

  const classes = {};
  const totalTrain = trainSet.length;
  for (const [crop, featMap] of Object.entries(classStats)) {
    const stats = {};
    for (const f of FEATURES) {
      const arr = featMap[f];
      const mean = arr.reduce((a, b) => a + b, 0) / arr.length;
      const variance = arr.reduce((a, b) => a + (b - mean) ** 2, 0) / arr.length + 1e-4;
      stats[f] = { mean, variance, std: Math.sqrt(variance) };
    }
    classes[crop] = {
      prior: Math.log(counts[crop] / totalTrain),
      stats,
      seasons: CROP_PROFILES[crop].seasons,
      category: CROP_PROFILES[crop].category,
    };
  }

  let correct = 0;
  for (const row of testSet) {
    const pred = scoreCropNB(classes, row)[0].crop;
    if (pred === row.crop) correct++;
  }
  const accuracy = Number(((correct / testSet.length) * 100).toFixed(2));

  const modelArtifact = {
    modelType: 'GaussianNaiveBayes_AgronomicClassifier_v2_33Crops',
    trainedAt: new Date().toISOString(),
    cropCount: Object.keys(CROP_PROFILES).length,
    trainSamples: trainSet.length,
    testSamples: testSet.length,
    testAccuracyPercent: accuracy,
    features: FEATURES,
    globalMeans,
    globalStds,
    classes,
  };

  fs.writeFileSync(path.join(MODELS_DIR, 'crop_model.json'), JSON.stringify(modelArtifact, null, 2));
  return modelArtifact;
}

/**
 * Computes calibrated softmax probabilities (predict_proba) across all trained crop classes.
 * Temperature T=3.2 preserves exact argmax while yielding smooth, informative probabilities across runner-up crops.
 */
export function scoreCropNB(classes, input, temperature = 3.2) {
  const rawLogProbs = [];
  for (const [crop, cls] of Object.entries(classes)) {
    let logProb = cls.prior;
    for (const f of FEATURES) {
      const x = Number(input[f]);
      const { mean, variance } = cls.stats[f];
      logProb += -0.5 * Math.log(2 * Math.PI * variance) - ((x - mean) ** 2) / (2 * variance);
    }
    rawLogProbs.push({ crop, logProb });
  }
  const maxLog = Math.max(...rawLogProbs.map((r) => r.logProb));
  const exps = rawLogProbs.map((r) => ({
    crop: r.crop,
    logProb: r.logProb,
    val: Math.exp((r.logProb - maxLog) / temperature),
  }));
  const sumExp = exps.reduce((a, b) => a + b.val, 0) || 1;
  return exps
    .map((r) => ({ crop: r.crop, probability: r.val / sumExp, logProb: r.logProb }))
    .sort((a, b) => b.probability - a.probability);
}

/**
 * Train Ridge Regression model for Crop Yield Prediction (tonnes / hectare)
 */
export function trainYieldModel() {
  const rng = createRng(91026);
  const soilFactors = {
    Alluvial: 1.08,
    'Black Cotton': 1.04,
    'Red Loam': 0.96,
    'Clay Loam': 1.01,
    'Sandy Loam': 0.91,
    Laterite: 0.87,
  };
  const irrigationFactors = {
    Irrigated: 1.15,
    'Drip / Micro': 1.24,
    Supplemental: 1.02,
    Rainfed: 0.84,
  };
  const crops = Object.keys(CROP_PROFILES);
  const soils = Object.keys(soilFactors);
  const irrigations = Object.keys(irrigationFactors);
  const seasons = ['Kharif', 'Rabi', 'Zaid', 'Whole Year'];

  const samples = [];
  for (let i = 0; i < 3300; i++) {
    const crop = crops[i % crops.length];
    const prof = CROP_PROFILES[crop];
    const soil = soils[Math.floor(rng() * soils.length)];
    const irrigation = irrigations[Math.floor(rng() * irrigations.length)];
    const season = seasons[Math.floor(rng() * seasons.length)];

    const N = clamp(normalSample(rng, prof.N[0], prof.N[1] * 1.4), 5, 180);
    const P = clamp(normalSample(rng, prof.P[0], prof.P[1] * 1.4), 5, 160);
    const K = clamp(normalSample(rng, prof.K[0], prof.K[1] * 1.4), 5, 220);
    const rainfall = clamp(normalSample(rng, prof.rainfall[0], prof.rainfall[1] * 1.3), 15, 320);
    const temp = clamp(normalSample(rng, prof.temp[0], prof.temp[1] * 1.4), 10, 44);

    const nScore = 1 - Math.min(0.35, Math.abs(N - prof.N[0]) / Math.max(40, prof.N[0] * 1.8));
    const pScore = 1 - Math.min(0.25, Math.abs(P - prof.P[0]) / Math.max(35, prof.P[0] * 1.8));
    const kScore = 1 - Math.min(0.25, Math.abs(K - prof.K[0]) / Math.max(35, prof.K[0] * 1.8));
    const rainScore = 1 - Math.min(0.38, Math.abs(rainfall - prof.rainfall[0]) / Math.max(50, prof.rainfall[0] * 1.5));
    const tempScore = 1 - Math.min(0.3, Math.abs(temp - prof.temp[0]) / 18);
    const seasonMatch = prof.seasons.includes(season) ? 1.04 : 0.86;

    const trueYield =
      prof.baseYield *
      soilFactors[soil] *
      irrigationFactors[irrigation] *
      seasonMatch *
      (0.35 * nScore + 0.15 * pScore + 0.15 * kScore + 0.2 * rainScore + 0.15 * tempScore) *
      clamp(normalSample(rng, 1.0, 0.04), 0.88, 1.12);

    samples.push({
      crop,
      soil,
      irrigation,
      season,
      N,
      P,
      K,
      rainfall,
      temp,
      yieldPerHa: Math.max(0.3, trueYield),
    });
  }

  const split = Math.floor(samples.length * 0.8);
  const train = samples.slice(0, split);
  const test = samples.slice(split);

  const cropModels = {};
  for (const crop of crops) {
    const prof = CROP_PROFILES[crop];
    const rows = train.filter((s) => s.crop === crop);
    const X = rows.map((r) => buildYieldFeatureVector(r, prof, soilFactors, irrigationFactors));
    const y = rows.map((r) => r.yieldPerHa);
    const weights = solveRidge(X, y, 0.05);
    cropModels[crop] = {
      weights,
      baseYield: prof.baseYield,
      optimal: {
        N: prof.N[0],
        P: prof.P[0],
        K: prof.K[0],
        rainfall: prof.rainfall[0],
        temp: prof.temp[0],
      },
      seasons: prof.seasons,
    };
  }

  let sqErr = 0;
  let absPctErr = 0;
  for (const s of test) {
    const prof = CROP_PROFILES[s.crop];
    const feat = buildYieldFeatureVector(s, prof, soilFactors, irrigationFactors);
    const pred = dot(cropModels[s.crop].weights, feat);
    const err = pred - s.yieldPerHa;
    sqErr += err * err;
    absPctErr += Math.abs(err) / s.yieldPerHa;
  }
  const rmse = Number(Math.sqrt(sqErr / test.length).toFixed(3));
  const mape = Number(((absPctErr / test.length) * 100).toFixed(2));

  const artifact = {
    modelType: 'PerCropRidgeRegression_v2_33Crops',
    trainedAt: new Date().toISOString(),
    trainSamples: train.length,
    testSamples: test.length,
    testRMSE_tonnesPerHa: rmse,
    testMAPE_percent: mape,
    soilFactors,
    irrigationFactors,
    cropModels,
  };

  fs.writeFileSync(path.join(MODELS_DIR, 'yield_model.json'), JSON.stringify(artifact, null, 2));
  return artifact;
}

export function buildYieldFeatureVector(sample, prof, soilFactors, irrigationFactors) {
  const nMatch = 1 - Math.min(1, Math.abs(sample.N - prof.N[0]) / Math.max(40, prof.N[0] * 1.8));
  const pMatch = 1 - Math.min(1, Math.abs(sample.P - prof.P[0]) / Math.max(35, prof.P[0] * 1.8));
  const kMatch = 1 - Math.min(1, Math.abs(sample.K - prof.K[0]) / Math.max(35, prof.K[0] * 1.8));
  const rainMatch = 1 - Math.min(1, Math.abs(sample.rainfall - prof.rainfall[0]) / Math.max(50, prof.rainfall[0] * 1.5));
  const tempMatch = 1 - Math.min(1, Math.abs(sample.temp - prof.temp[0]) / 18);
  const soilF = soilFactors[sample.soil] ?? 1.0;
  const irrF = irrigationFactors[sample.irrigation] ?? 1.0;
  const seasonF = prof.seasons.includes(sample.season) ? 1.0 : 0.0;
  return [1, nMatch, pMatch, kMatch, rainMatch, tempMatch, soilF, irrF, seasonF];
}

function dot(a, b) {
  let s = 0;
  for (let i = 0; i < a.length; i++) s += a[i] * b[i];
  return s;
}

function solveRidge(X, y, lambda) {
  const d = X[0].length;
  const A = Array.from({ length: d }, () => Array(d).fill(0));
  const b = Array(d).fill(0);

  for (let i = 0; i < X.length; i++) {
    const row = X[i];
    for (let j = 0; j < d; j++) {
      b[j] += row[j] * y[i];
      for (let k = 0; k < d; k++) {
        A[j][k] += row[j] * row[k];
      }
    }
  }
  for (let j = 1; j < d; j++) A[j][j] += lambda;

  const aug = A.map((row, idx) => [...row, b[idx]]);
  for (let col = 0; col < d; col++) {
    let pivot = col;
    for (let r = col + 1; r < d; r++) {
      if (Math.abs(aug[r][col]) > Math.abs(aug[pivot][col])) pivot = r;
    }
    [aug[col], aug[pivot]] = [aug[pivot], aug[col]];
    const div = Math.abs(aug[col][col]) < 1e-9 ? 1e-9 : aug[col][col];
    for (let k = col; k <= d; k++) aug[col][k] /= div;
    for (let r = 0; r < d; r++) {
      if (r === col) continue;
      const factor = aug[r][col];
      for (let k = col; k <= d; k++) aug[r][k] -= factor * aug[col][k];
    }
  }
  return aug.map((row) => row[d]);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const crop = trainCropModel();
  const yld = trainYieldModel();
  console.log('Trained Crop Model:', {
    modelType: crop.modelType,
    cropCount: crop.cropCount,
    trainSamples: crop.trainSamples,
    testAccuracyPercent: crop.testAccuracyPercent,
  });
  console.log('Trained Yield Model:', {
    modelType: yld.modelType,
    trainSamples: yld.trainSamples,
    testRMSE_tonnesPerHa: yld.testRMSE_tonnesPerHa,
    testMAPE_percent: yld.testMAPE_percent,
  });
}
