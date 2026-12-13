import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  CROP_PROFILES,
  scoreCropNB,
  buildYieldFeatureVector,
  trainCropModel,
  trainYieldModel,
} from './train.js';
import {
  RESEARCH_SOURCES,
  getCropKnowledge,
  inferLocationZone,
} from '../services/cropKnowledgeDb.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const CROP_MODEL_PATH = path.join(__dirname, 'models', 'crop_model.json');
const YIELD_MODEL_PATH = path.join(__dirname, 'models', 'yield_model.json');

let cropModelCache = null;
let yieldModelCache = null;

export function getCropModel() {
  if (!cropModelCache) {
    if (!fs.existsSync(CROP_MODEL_PATH)) {
      cropModelCache = trainCropModel();
    } else {
      cropModelCache = JSON.parse(fs.readFileSync(CROP_MODEL_PATH, 'utf-8'));
    }
  }
  return cropModelCache;
}

export function getYieldModel() {
  if (!yieldModelCache) {
    if (!fs.existsSync(YIELD_MODEL_PATH)) {
      yieldModelCache = trainYieldModel();
    } else {
      yieldModelCache = JSON.parse(fs.readFileSync(YIELD_MODEL_PATH, 'utf-8'));
    }
  }
  return yieldModelCache;
}

const CROP_GUIDE = {
  Wheat: {
    duration: '120–145 days',
    waterNeed: 'Moderate (4–5 irrigations at CRI, tillering, milking)',
    cultivation: 'Sow in November at 22.5 cm row spacing; apply basal DAP and split nitrogen at crown root initiation.',
  },
  Sorghum: {
    duration: '100–115 days',
    waterNeed: 'Low (drought-tolerant dryland cereal)',
    cultivation: 'Sow at 45×15 cm spacing; responds well to minimal protective irrigation during boot-leaf and grain fill.',
  },
  Soybean: {
    duration: '95–110 days',
    waterNeed: 'Moderate (sensitive to waterlogging)',
    cultivation: 'Inoculate seed with Bradyrhizobium; sow on ridges or broad-bed furrows at 45×5 cm spacing.',
  },
  Groundnut: {
    duration: '105–125 days',
    waterNeed: 'Low to Moderate',
    cultivation: 'Apply gypsum at flowering (pegging) stage for well-filled pods; grow in friable sandy or red loam.',
  },
  Mustard: {
    duration: '110–130 days',
    waterNeed: 'Low (1–2 irrigations at pre-flowering & pod fill)',
    cultivation: 'Sow in cool Rabi season at 30×10 cm spacing; supplement sulphur for higher oil content.',
  },
  Tomato: {
    duration: '110–130 days',
    waterNeed: 'Moderate (steady drip preferred)',
    cultivation: 'Transplant 25-day seedlings on raised mulched beds; stake plants and prune side suckers.',
  },
  Potato: {
    duration: '90–110 days',
    waterNeed: 'Moderate to High',
    cultivation: 'Plant certified disease-free tubers on ridges at 60×20 cm spacing; earth up at 30 days.',
  },
  Onion: {
    duration: '110–130 days',
    waterNeed: 'Moderate (stop 12 days before harvest)',
    cultivation: 'Transplant 6–7 week seedlings at 15×10 cm; maintain shallow moisture without stagnation.',
  },
  Chilli: {
    duration: '150–180 days',
    waterNeed: 'Moderate',
    cultivation: 'Transplant 35-day seedlings at 60×45 cm; protect young crop from thrips and mites.',
  },
  Turmeric: {
    duration: '7–9 months',
    waterNeed: 'Moderate to High',
    cultivation: 'Plant rhizomes on raised beds with heavy leaf mulch; ensure zero water stagnation.',
  },
  Sugarcane: {
    duration: '10–12 months',
    waterNeed: 'High (drip fertigation ideal)',
    cultivation: 'Plant two-budded setts in trenches; trash mulching conserves moisture and suppresses weeds.',
  },
  Rice: {
    duration: '110–140 days',
    waterNeed: 'High (standing moisture during vegetative stage)',
    cultivation: 'Transplant 21-day seedlings at 20×15 cm spacing; maintain 2–5 cm water during tillering and drain 15 days before harvest.',
  },
  Maize: {
    duration: '95–115 days',
    waterNeed: 'Moderate (critical at knee-high, tasseling, and grain filling)',
    cultivation: 'Sow at 60×20 cm spacing on well-drained ridges; keep field weed-free for the first 35 days.',
  },
  Chickpea: {
    duration: '95–110 days',
    waterNeed: 'Low (avoid waterlogging)',
    cultivation: 'Sow on residual moisture at 30×10 cm spacing; provide one light irrigation at pre-flowering if dry.',
  },
  Kidneybeans: {
    duration: '90–120 days',
    waterNeed: 'Moderate',
    cultivation: 'Treat seeds with Rhizobium before sowing; maintain well-drained friable loam and support vine varieties.',
  },
  Pigeonpeas: {
    duration: '150–180 days',
    waterNeed: 'Low to Moderate',
    cultivation: 'Sow at onset of monsoon at 75×25 cm spacing; suitable for intercropping with short-duration millets or pulses.',
  },
  Mungbean: {
    duration: '60–75 days',
    waterNeed: 'Low',
    cultivation: 'Sow at 30×10 cm spacing; ideal catch crop that fixes atmospheric nitrogen in soil.',
  },
  Blackgram: {
    duration: '70–85 days',
    waterNeed: 'Low to Moderate',
    cultivation: 'Ensure good surface drainage; apply basal phosphorus and harvest when 80% of pods turn black.',
  },
  Lentil: {
    duration: '105–125 days',
    waterNeed: 'Low',
    cultivation: 'Sow in cool Rabi season on well-drained loam; avoid excess nitrogen to prevent vegetative overgrowth.',
  },
  Pomegranate: {
    duration: 'Perennial (harvest 5–6 months post-flowering)',
    waterNeed: 'Low to Moderate (drip recommended)',
    cultivation: 'Prune after harvest, regulate bahar (flowering) with controlled irrigation stress, and mulch basin.',
  },
  Banana: {
    duration: '11–13 months',
    waterNeed: 'High (consistent drip irrigation)',
    cultivation: 'Use tissue-cultured disease-free suckers at 1.8×1.8 m spacing; propping and desuckering improve bunch weight.',
  },
  Mango: {
    duration: 'Perennial (seasonal summer harvest)',
    waterNeed: 'Low to Moderate',
    cultivation: 'Withhold irrigation 2–3 months before flowering to induce panicles; irrigate during fruit set and development.',
  },
  Grapes: {
    duration: 'Perennial (120–135 days post-pruning)',
    waterNeed: 'Moderate (drip + fertigation)',
    cultivation: 'Follow foundation and fruit pruning schedules; thin clusters and protect from downy/powdery mildew in humid spells.',
  },
  Watermelon: {
    duration: '80–95 days',
    waterNeed: 'Moderate (reduce near maturity for sweetness)',
    cultivation: 'Sow on raised beds with black silver mulch; encourage bee pollination during flowering.',
  },
  Muskmelon: {
    duration: '75–90 days',
    waterNeed: 'Moderate',
    cultivation: 'Grow in warm sunny weather on sandy loam; stop irrigation 5–7 days before harvest to boost sugar TSS.',
  },
  Apple: {
    duration: 'Perennial (temperate chilling required)',
    waterNeed: 'Moderate',
    cultivation: 'Requires 1,000+ chilling hours; maintain orchard floor management, winter pruning, and balanced boron/calcium.',
  },
  Orange: {
    duration: 'Perennial (8–9 months fruit development)',
    waterNeed: 'Moderate',
    cultivation: 'Avoid root zone stagnation; apply micronutrients (Zn, Fe, B) foliar spray during new flush.',
  },
  Papaya: {
    duration: '9–11 months to first harvest',
    waterNeed: 'Moderate (strictly well-drained)',
    cultivation: 'Plant on raised mounds at 1.8×1.8 m spacing; protect against collar rot and papaya ringspot virus.',
  },
  Coconut: {
    duration: 'Perennial',
    waterNeed: 'Moderate to High',
    cultivation: 'Basin irrigation and green manuring around palms; apply potash and magnesium annually for nut filling.',
  },
  Cotton: {
    duration: '150–175 days',
    waterNeed: 'Moderate',
    cultivation: 'Sow at 90×45 cm spacing in deep black or loamy soil; monitor bollworm traps and avoid excess late nitrogen.',
  },
  Jute: {
    duration: '120–140 days',
    waterNeed: 'High (warm humid climate)',
    cultivation: 'Broadcast or line sow before pre-monsoon showers; harvest at small-pod stage for fine fiber retting.',
  },
  Coffee: {
    duration: 'Perennial (shade-grown)',
    waterNeed: 'Moderate (blossom & backing showers critical)',
    cultivation: 'Maintain regulated two-tier shade canopy, mulch soil with leaf litter, and manage berry borer.',
  },
  Ragi: {
    duration: '100–120 days',
    waterNeed: 'Low to Moderate (drought hardy)',
    cultivation: 'Transplant 20-day seedlings or line sow at 22.5×10 cm; highly resilient millet suited to red loams.',
  },
};

const AGRONOMIC_SOURCES = [
  RESEARCH_SOURCES.icar,
  RESEARCH_SOURCES.imd,
  RESEARCH_SOURCES.tnau,
  RESEARCH_SOURCES.kvk,
  RESEARCH_SOURCES.soilHealth,
  RESEARCH_SOURCES.fao,
];

const RANK_LABELS = [
  'Best Recommendation',
  'Second Recommendation',
  'Third Recommendation',
  'Fourth Recommendation',
  'Fifth Recommendation',
];

const LAST_UPDATED_DATE = '2026-12-07';

function buildWeatherCropAdvisory({ temperature, humidity, rainfall, forecast = null }) {
  const advisories = [];
  const forecastDays = Array.isArray(forecast?.daily) ? forecast.daily.slice(0, 7) : [];
  const forecastRainMm = forecastDays.reduce((s, d) => s + (Number(d.rainMm) || 0), 0);
  const maxTemp = forecastDays.length ? Math.max(...forecastDays.map((d) => Number(d.tempMaxC) || temperature)) : temperature;
  const maxRainProb = forecastDays.length ? Math.max(...forecastDays.map((d) => Number(d.rainProb) || 0)) : 0;

  if (forecastRainMm >= 40 || maxRainProb >= 75) {
    advisories.push({
      type: 'drainage',
      title: 'Heavy Rainfall & Drainage Advisory (IMD / SAU)',
      detail: `Forecast shows ~${forecastRainMm.toFixed(1)} mm rainfall (peak probability ${maxRainProb}%). Clear field drainage channels, postpone basal fertilizer broadcasting, and prefer raised-bed sowing.`,
    });
  } else if (forecastDays.length > 0 && forecastRainMm < 5 && rainfall < 75) {
    advisories.push({
      type: 'dry-spell',
      title: 'Dry Spell & Water Conservation Advisory (ICAR / IMD)',
      detail: `Minimal rain (${forecastRainMm.toFixed(1)} mm) expected over the next ${forecastDays.length} days. Prioritize drought-tolerant crops or plan mulching and pre-sowing irrigation.`,
    });
  } else if (forecastDays.length > 0) {
    advisories.push({
      type: 'irrigation',
      title: 'Irrigation Planning (IMD Agromet)',
      detail: `Moderate forecast rain (~${forecastRainMm.toFixed(1)} mm over ${forecastDays.length} days). Schedule light protective irrigation only if topsoil moisture drops.`,
    });
  }

  if (maxTemp >= 36 || temperature >= 35) {
    advisories.push({
      type: 'heat',
      title: 'Heat-Stress Management',
      detail: `High temperatures (up to ${maxTemp}°C) increase evapotranspiration. Irrigate during early morning/evening, apply organic straw mulch, and avoid heat-sensitive cool-season crops.`,
    });
  }

  if (humidity >= 80 || (humidity >= 75 && forecastRainMm >= 15)) {
    advisories.push({
      type: 'humidity-risk',
      title: 'Preventive High-Humidity Scouting (SAU / KVK)',
      detail: `Elevated relative humidity (${humidity}%) increases general fungal/bacterial pressure. Ensure wider spacing and field aeration; note that weather risk alone does not confirm disease presence—inspect leaves or use Crop Diseases AI.`,
    });
  }

  return advisories;
}

function evaluateSingleCrop(crop, prof, modelProb, {
  N, P, K, ph, temperature, humidity, rainfall, season, soilType, waterAvailability, location, latitude, forecast,
}) {
  const knowledge = getCropKnowledge(crop, prof);
  const seasons = prof.seasons || ['Kharif'];
  const matchesSeason = season === 'Whole Year' || seasons.includes(season) || seasons.includes('Whole Year');

  const forecastDays = Array.isArray(forecast?.daily) ? forecast.daily.slice(0, 7) : [];
  const forecastAvgTemp = forecastDays.length
    ? forecastDays.reduce((s, d) => s + ((Number(d.tempMaxC) + Number(d.tempMinC)) / 2), 0) / forecastDays.length
    : temperature;
  const effectiveTemp = forecastDays.length ? (temperature * 0.55 + forecastAvgTemp * 0.45) : temperature;
  const forecastRainMm = forecastDays.reduce((s, d) => s + (Number(d.rainMm) || 0), 0);

  // Transparent sub-scores (0..100 each)
  const nScore = Math.max(0, 1 - Math.abs(N - prof.N[0]) / Math.max(45, prof.N[1] * 4)) * 100;
  const pScore = Math.max(0, 1 - Math.abs(P - prof.P[0]) / Math.max(35, prof.P[1] * 4)) * 100;
  const kScore = Math.max(0, 1 - Math.abs(K - prof.K[0]) / Math.max(40, prof.K[1] * 4)) * 100;
  const npkScore = (nScore + pScore + kScore) / 3;

  const phInRange = ph >= knowledge.phRange[0] && ph <= knowledge.phRange[1];
  const phScore = phInRange
    ? Math.max(65, 100 - (Math.abs(ph - prof.ph[0]) / 2.2) * 40)
    : Math.max(0, 50 - Math.min(Math.abs(ph - knowledge.phRange[0]), Math.abs(ph - knowledge.phRange[1])) * 35);

  const soilMatch = !soilType || soilType === 'Any' || knowledge.soilTypes.includes(soilType);
  const phSoilScore = soilMatch ? phScore : phScore * 0.82;

  const tempInRange = effectiveTemp >= knowledge.tempRange[0] && effectiveTemp <= knowledge.tempRange[1];
  const tempScore = tempInRange
    ? Math.max(60, 100 - (Math.abs(effectiveTemp - prof.temp[0]) / 12) * 45)
    : Math.max(0, 40 - Math.min(Math.abs(effectiveTemp - knowledge.tempRange[0]), Math.abs(effectiveTemp - knowledge.tempRange[1])) * 10);

  const humScore = Math.max(0, 1 - Math.abs(humidity - prof.humidity[0]) / 45) * 100;

  let waterScore = Math.max(0, 1 - Math.abs(rainfall - prof.rainfall[0]) / Math.max(85, prof.rainfall[1] * 4)) * 100;
  const waterMismatch =
    (waterAvailability === 'Low' && knowledge.waterClass === 'High' && rainfall < prof.rainfall[0] * 0.75) ||
    (waterAvailability === 'High' && knowledge.waterClass === 'Low' && forecastRainMm > 45);
  if (waterMismatch) waterScore *= 0.55;

  const locationZone = inferLocationZone({ location, latitude });
  const isTemperateCrop = crop === 'Apple';
  const inCoolZone = locationZone.includes('Himalayan');
  const zoneScore = isTemperateCrop && !inCoolZone ? 20 : 100;
  const seasonScore = matchesSeason ? 100 : 48;
  const seasonZoneScore = seasonScore * 0.7 + zoneScore * 0.3;

  // Weighted transparent research score (0..100)
  const researchScore = Number(
    (
      npkScore * 0.25 +
      phSoilScore * 0.15 +
      tempScore * 0.20 +
      humScore * 0.10 +
      waterScore * 0.15 +
      seasonZoneScore * 0.15
    ).toFixed(1)
  );

  // Explicit matched vs unmatched parameters and hard limitations
  const matchedParams = [];
  const unmatchedParams = [];
  const limitations = [];

  if (nScore >= 65) matchedParams.push(`Nitrogen (${N} kg/ha vs ~${prof.N[0]} kg/ha)`);
  else unmatchedParams.push(`Nitrogen (${N} kg/ha vs target ~${prof.N[0]} kg/ha)`);

  if (pScore >= 65) matchedParams.push(`Phosphorus (${P} kg/ha vs ~${prof.P[0]} kg/ha)`);
  else unmatchedParams.push(`Phosphorus (${P} kg/ha vs target ~${prof.P[0]} kg/ha)`);

  if (kScore >= 65) matchedParams.push(`Potassium (${K} kg/ha vs ~${prof.K[0]} kg/ha)`);
  else unmatchedParams.push(`Potassium (${K} kg/ha vs target ~${prof.K[0]} kg/ha)`);

  if (phInRange) matchedParams.push(`Soil pH ${ph} (${knowledge.phRange[0]}–${knowledge.phRange[1]})`);
  else {
    unmatchedParams.push(`Soil pH ${ph} outside ${knowledge.phRange[0]}–${knowledge.phRange[1]}`);
    limitations.push(`Soil pH (${ph}) requires buffering before sowing.`);
  }

  if (soilType && soilType !== 'Any') {
    if (soilMatch) matchedParams.push(`${soilType} soil`);
    else unmatchedParams.push(`${soilType} soil (prefers ${knowledge.soilTypes.join(', ')})`);
  }

  if (tempInRange) matchedParams.push(`Temperature (${effectiveTemp.toFixed(1)}°C in ${knowledge.tempRange[0]}–${knowledge.tempRange[1]}°C)`);
  else {
    unmatchedParams.push(`Temperature (${effectiveTemp.toFixed(1)}°C outside ${knowledge.tempRange[0]}–${knowledge.tempRange[1]}°C)`);
    limitations.push(`Thermal stress: ${effectiveTemp.toFixed(1)}°C falls outside ${knowledge.tempRange[0]}–${knowledge.tempRange[1]}°C.`);
  }

  if (humScore >= 60) matchedParams.push(`Humidity (${humidity}% vs ~${prof.humidity[0]}%)`);
  else unmatchedParams.push(`Humidity (${humidity}% vs ~${prof.humidity[0]}%)`);

  if (waterScore >= 60 && !waterMismatch) matchedParams.push(`Water/Rainfall (${rainfall} mm, ${knowledge.waterClass} need)`);
  else {
    unmatchedParams.push(`Water/Rainfall (${rainfall} mm vs ~${prof.rainfall[0]} mm, ${knowledge.waterClass} need)`);
    if (waterMismatch) limitations.push(`Water availability (${waterAvailability}) conflicts with ${knowledge.waterClass} water requirement.`);
  }

  if (matchesSeason) matchedParams.push(`Season (${season})`);
  else {
    unmatchedParams.push(`Season (${season} vs ideal ${seasons.join('/')})`);
    limitations.push(`Off-season for ${season}; typically sown in ${seasons.join(' / ')}.`);
  }

  if (isTemperateCrop && !inCoolZone) {
    limitations.push('Requires 800–1,200 temperate chilling hours (Himalayan/high-altitude zones).');
  }

  // Classify A / B / C / D
  const criticalFailure = !tempInRange || !phInRange || waterMismatch || (isTemperateCrop && !inCoolZone);
  let tier = 'D';
  let tierLabel = 'Currently Unsuitable';
  if (!criticalFailure && researchScore >= 75 && matchesSeason) {
    tier = 'A';
    tierLabel = 'Highly Suitable';
  } else if (!criticalFailure && researchScore >= 56) {
    tier = 'B';
    tierLabel = 'Moderately Suitable';
  } else if (researchScore >= 38 && !(isTemperateCrop && !inCoolZone)) {
    tier = 'C';
    tierLabel = 'Less Suitable';
  }

  const guide = CROP_GUIDE[crop] || {};
  const soilAdjustedFertilizer = [
    N < prof.N[0] - 12
      ? `Supplement Nitrogen by ~${Math.round(prof.N[0] - N)} kg/ha (split Urea + organic compost) to reach ~${prof.N[0]} kg/ha.`
      : N > prof.N[0] + 25
      ? `Reduce basal Nitrogen by ~20–25% as soil N (${N} kg/ha) already exceeds crop target (~${prof.N[0]} kg/ha).`
      : `Maintain balanced Nitrogen (~${prof.N[0]} kg/ha) in 2–3 splits.`,
    P < prof.P[0] - 10
      ? `Apply basal Phosphorus (~${Math.round(prof.P[0] - P)} kg/ha gap) via DAP/SSP at sowing.`
      : `Phosphorus (${P} kg/ha) is adequate for ~${prof.P[0]} kg/ha crop target.`,
    K < prof.K[0] - 10
      ? `Supplement Potash (~${Math.round(prof.K[0] - K)} kg/ha MOP) for grain/fruit quality.`
      : `Potassium (${K} kg/ha) meets target (~${prof.K[0]} kg/ha).`,
    ph < 5.5
      ? 'Apply agricultural lime based on soil-test buffer pH before sowing.'
      : ph > 7.8
      ? 'Apply gypsum + farmyard manure to buffer soil alkalinity.'
      : null,
  ].filter(Boolean);

  return {
    crop,
    category: prof.category || 'Crop',
    tier,
    tierLabel,
    researchScore,
    agronomicMatchPercent: researchScore,
    modelProbabilityPercent: Number((modelProb * 100).toFixed(1)),
    suitabilityPercent: researchScore,
    scoreBreakdown: {
      npk: Math.round(npkScore),
      phAndSoil: Math.round(phSoilScore),
      temperature: Math.round(tempScore),
      humidity: Math.round(humScore),
      waterAndRain: Math.round(waterScore),
      seasonAndZone: Math.round(seasonZoneScore),
    },
    matchesSeason,
    idealSeasons: seasons,
    sowingWindow: knowledge.sowingWindow,
    soilTypes: knowledge.soilTypes,
    agroZones: knowledge.agroZones,
    duration: guide.duration || '90–120 days',
    waterNeed: guide.waterNeed || `${knowledge.waterClass} water requirement`,
    cultivationGuidance: guide.cultivation || knowledge.sowingMethodTiming,
    detailedCultivation: {
      landPreparation: knowledge.landPreparation,
      seedVarietyGuidance: knowledge.seedVarietyGuidance,
      sowingMethodTiming: knowledge.sowingMethodTiming,
      fertilizerGuidance: soilAdjustedFertilizer.join(' '),
      irrigationSchedule:
        forecastRainMm >= 25
          ? `${guide.waterNeed || knowledge.waterClass} — delay immediate irrigation due to ~${forecastRainMm.toFixed(1)} mm forecast rain.`
          : `${guide.waterNeed || knowledge.waterClass} — prioritize irrigation at ${knowledge.growthStages.split('→')[1]?.trim() || 'flowering/critical'} stage.`,
      growthStages: knowledge.growthStages,
      weedManagement: knowledge.weedManagement,
      pestDiseasePrevention: knowledge.pestDiseasePrevention,
      harvestingPeriod: knowledge.harvestingPeriod,
      postHarvestGuidance: knowledge.postHarvestGuidance,
    },
    matchedParams,
    unmatchedParams,
    limitations,
    supportingData: {
      targetN: `${prof.N[0]} kg/ha`,
      targetP: `${prof.P[0]} kg/ha`,
      targetK: `${prof.K[0]} kg/ha`,
      targetPh: `${knowledge.phRange[0]}–${knowledge.phRange[1]}`,
      targetTemp: `${knowledge.tempRange[0]}–${knowledge.tempRange[1]} °C`,
      targetHumidity: `${prof.humidity[0]}%`,
      targetRainfall: `${prof.rainfall[0]} mm`,
    },
    sources: AGRONOMIC_SOURCES,
    lastUpdated: LAST_UPDATED_DATE,
    reasons: [
      ...matchedParams.slice(0, 4).map((m) => `Matches: ${m}`),
      ...unmatchedParams.slice(0, 3).map((u) => `Gap/Note: ${u}`),
    ],
  };
}

export function predictCropRecommendation({
  N,
  P,
  K,
  ph,
  temperature,
  humidity,
  rainfall,
  season = 'Kharif',
  location = '',
  soilType = 'Any',
  waterAvailability = 'Moderate',
  latitude = null,
  forecast = null,
}) {
  const model = getCropModel();
  if (!model.cropCount || model.cropCount < 30) {
    cropModelCache = trainCropModel();
  }
  const activeModel = getCropModel();
  const sample = { N, P, K, temp: temperature, humidity, ph, rainfall };
  const nbRanked = scoreCropNB(activeModel.classes, sample, 3.4);
  const nbMap = new Map(nbRanked.map((r) => [r.crop, r.probability]));

  // Evaluate EVERY crop in CROP_PROFILES + activeModel.classes (never restricted to a small subset)
  const allCropNames = Array.from(new Set([...Object.keys(CROP_PROFILES), ...Object.keys(activeModel.classes || {})]));
  const evaluatedAll = allCropNames
    .map((crop) => {
      const prof = CROP_PROFILES[crop] || {
        N: [75, 12],
        P: [45, 8],
        K: [40, 6],
        temp: [25, 3],
        humidity: [70, 8],
        ph: [6.5, 0.5],
        rainfall: [100, 25],
        seasons: activeModel.classes[crop]?.seasons || ['Kharif'],
        category: activeModel.classes[crop]?.category || 'Crop',
      };
      return evaluateSingleCrop(crop, prof, nbMap.get(crop) || 0, {
        N, P, K, ph, temperature, humidity, rainfall, season, soilType, waterAvailability, location, latitude, forecast,
      });
    })
    .sort((a, b) => {
      const tierOrder = { A: 0, B: 1, C: 2, D: 3 };
      if (tierOrder[a.tier] !== tierOrder[b.tier]) return tierOrder[a.tier] - tierOrder[b.tier];
      return b.researchScore - a.researchScore;
    })
    .map((item, idx) => ({
      ...item,
      rank: idx + 1,
      rankLabel: RANK_LABELS[idx] || `Rank #${idx + 1}`,
      isBestMatch: idx === 0,
    }));

  // Top 5 ranked recommendations
  const top5 = evaluatedAll.slice(0, 5);
  const tierCounts = {
    A: evaluatedAll.filter((c) => c.tier === 'A').length,
    B: evaluatedAll.filter((c) => c.tier === 'B').length,
    C: evaluatedAll.filter((c) => c.tier === 'C').length,
    D: evaluatedAll.filter((c) => c.tier === 'D').length,
    total: evaluatedAll.length,
  };

  const conflictNotes = [];
  if (ph < 4.5 || ph > 8.7) {
    conflictNotes.push(`Extreme soil pH (${ph}) falls outside optimal ICAR/FAO ranges; reclaim soil pH before sowing.`);
  }
  const mlTop = nbRanked[0]?.crop;
  if (top5[0] && mlTop && top5[0].crop !== mlTop) {
    conflictNotes.push(
      `Statistical ML classifier (${activeModel.modelType}) favored ${mlTop}, while multi-parameter ICAR/IMD/FAO agronomic evaluation ranked ${top5[0].crop} higher for ${season} (${soilType !== 'Any' ? `${soilType} soil, ` : ''}${waterAvailability} water).`
    );
  }
  if (top5[0] && top5[0].researchScore < 50) {
    conflictNotes.push(
      'Insufficient verified information to provide a reliable high-confidence recommendation under these extreme inputs; please consult your district KVK.'
    );
  }

  const bestCrop = top5[0];
  const bestProf = CROP_PROFILES[bestCrop.crop];
  const fertilizerSuggestions = [];
  if (bestProf) {
    if (N < bestProf.N[0] - 12) fertilizerSuggestions.push(`Increase Nitrogen by ~${Math.round(bestProf.N[0] - N)} kg/ha using split Urea + vermicompost.`);
    if (P < bestProf.P[0] - 10) fertilizerSuggestions.push(`Supplement Phosphorus by ~${Math.round(bestProf.P[0] - P)} kg/ha via DAP or rock phosphate at basal sowing.`);
    if (K < bestProf.K[0] - 10) fertilizerSuggestions.push(`Add Potash (~${Math.round(bestProf.K[0] - K)} kg/ha Muriate of Potash) to boost grain/fruit quality.`);
  }
  if (ph < 5.5) fertilizerSuggestions.push('Apply agricultural lime (200–400 kg/acre) to correct soil acidity before sowing.');
  if (ph > 7.8) fertilizerSuggestions.push('Incorporate gypsum and organic farmyard manure to buffer soil alkalinity.');
  if (fertilizerSuggestions.length === 0) {
    fertilizerSuggestions.push('NPK and soil pH are well-balanced for the top crop; apply basal organic compost (2–3 tonnes/acre) for microbial health.');
  }

  return {
    modelInfo: {
      modelType: activeModel.modelType,
      cropCount: evaluatedAll.length,
      testAccuracyPercent: activeModel.testAccuracyPercent,
      trainedSamples: activeModel.trainSamples,
    },
    scoringMethod:
      'Research Suitability Score (0–100) = 25% NPK match + 15% Soil pH/Type + 20% Temp/Forecast + 10% Humidity + 15% Rainfall/Water + 15% Season/Agro-Zone, separated from GaussianNaiveBayes ML probability.',
    location,
    locationZone: inferLocationZone({ location, latitude }),
    season,
    soilType,
    waterAvailability,
    lastUpdated: LAST_UPDATED_DATE,
    sources: AGRONOMIC_SOURCES,
    weatherAdvisory: buildWeatherCropAdvisory({ temperature, humidity, rainfall, forecast }),
    conflictNote: conflictNotes.length > 0 ? conflictNotes.join(' ') : null,
    tierCounts,
    primaryRecommendation: bestCrop,
    alternatives: top5.slice(1, 3),
    recommendations: top5,
    allEvaluatedCrops: evaluatedAll.map((c) => ({
      rank: c.rank,
      crop: c.crop,
      category: c.category,
      tier: c.tier,
      tierLabel: c.tierLabel,
      researchScore: c.researchScore,
      modelProbabilityPercent: c.modelProbabilityPercent,
      sowingWindow: c.sowingWindow,
      duration: c.duration,
      waterNeed: c.waterNeed,
      matchedParams: c.matchedParams,
      unmatchedParams: c.unmatchedParams,
      limitations: c.limitations,
    })),
    fertilizerSuggestions,
  };
}

export function predictCropYield({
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
}) {
  const model = getYieldModel();
  const resolvedCrop = model.cropModels[crop] ? crop : 'Rice';
  const prof = CROP_PROFILES[resolvedCrop];
  const cm = model.cropModels[resolvedCrop];

  const sample = {
    crop: resolvedCrop,
    soil: soilType,
    irrigation,
    season,
    N: Number(N),
    P: Number(P),
    K: Number(K),
    rainfall: Number(rainfall),
    temp: Number(temperature),
  };

  const feat = buildYieldFeatureVector(sample, prof, model.soilFactors, model.irrigationFactors);
  let predTonnesPerHa = 0;
  for (let i = 0; i < feat.length; i++) predTonnesPerHa += cm.weights[i] * feat[i];
  predTonnesPerHa = Math.max(0.35, Number(predTonnesPerHa.toFixed(2)));

  const hectares = Number(landAreaAcres) * 0.404686;
  const totalTonnes = Number((predTonnesPerHa * hectares).toFixed(2));
  const totalQuintals = Number((totalTonnes * 10).toFixed(1));
  const quintalsPerAcre = Number((totalQuintals / Math.max(0.01, Number(landAreaAcres))).toFixed(2));

  // Prediction interval using empirical model uncertainty (~10-12% or RMSE scaled)
  const uncertaintyRatio = Math.max(0.08, Math.min(0.18, model.testRMSE_tonnesPerHa / Math.max(1.5, prof.baseYield * 3)));
  const minTotalTonnes = Number((totalTonnes * (1 - uncertaintyRatio)).toFixed(2));
  const maxTotalTonnes = Number((totalTonnes * (1 + uncertaintyRatio)).toFixed(2));

  // Influencing factor breakdown
  const factors = [
    {
      factor: 'Nitrogen (N)',
      status: Math.abs(N - prof.N[0]) <= 18 ? 'Optimal' : N < prof.N[0] ? 'Deficient' : 'High',
      detail: `Input ${N} kg/ha vs target ~${prof.N[0]} kg/ha`,
    },
    {
      factor: 'Rainfall & Moisture',
      status: Math.abs(rainfall - prof.rainfall[0]) <= prof.rainfall[1] * 1.6 ? 'Optimal' : rainfall < prof.rainfall[0] ? 'Low' : 'Excess',
      detail: `${rainfall} mm seasonal vs ideal ~${prof.rainfall[0]} mm`,
    },
    {
      factor: 'Irrigation Support',
      status: irrigation === 'Drip / Micro' || irrigation === 'Irrigated' ? 'Positive' : 'Moderate Risk',
      detail: `${irrigation} (multiplier ${(model.irrigationFactors[irrigation] ?? 1).toFixed(2)}×)`,
    },
    {
      factor: 'Soil Type',
      status: (model.soilFactors[soilType] ?? 1) >= 1.0 ? 'Favorable' : 'Requires Amendment',
      detail: `${soilType} (multiplier ${(model.soilFactors[soilType] ?? 1).toFixed(2)}×)`,
    },
    {
      factor: 'Season Alignment',
      status: prof.seasons.includes(season) || season === 'Whole Year' ? 'Aligned' : 'Off-Season',
      detail: `${season} selected; recommended: ${prof.seasons.join(', ')}`,
    },
  ];

  const suggestions = [];
  if (N < prof.N[0] - 10) suggestions.push(`Top-dress Nitrogen (~${Math.round(prof.N[0] - N)} kg/ha gap) at vegetative stage to improve biomass and grain fill.`);
  if (P < prof.P[0] - 10) suggestions.push(`Ensure basal Phosphorus (~${Math.round(prof.P[0] - P)} kg/ha gap) for stronger root establishment.`);
  if (K < prof.K[0] - 10) suggestions.push(`Add Potassium (~${Math.round(prof.K[0] - K)} kg/ha gap) to improve stress tolerance and harvest weight.`);
  if (irrigation === 'Rainfed' && rainfall < prof.rainfall[0]) suggestions.push('Provide critical-stage supplemental irrigation (flowering & pod/grain fill) and straw mulching to conserve soil moisture.');
  if (!prof.seasons.includes(season) && season !== 'Whole Year') suggestions.push(`Consider cultivating ${resolvedCrop} during ${prof.seasons.join(' / ')} for higher seasonal yield stability.`);
  if (suggestions.length === 0) suggestions.push('Maintain split fertigation, timely weeding in the first 35 days, and harvest at physiological maturity to minimize shattering losses.');

  return {
    modelInfo: {
      modelType: model.modelType,
      testRMSE_tonnesPerHa: model.testRMSE_tonnesPerHa,
      testMAPE_percent: model.testMAPE_percent,
    },
    crop: resolvedCrop,
    landAreaAcres: Number(landAreaAcres),
    landAreaHectares: Number(hectares.toFixed(2)),
    estimatedYieldTonnesPerHa: predTonnesPerHa,
    estimatedYieldQuintalsPerAcre: quintalsPerAcre,
    totalEstimatedTonnes: totalTonnes,
    totalEstimatedQuintals: totalQuintals,
    expectedRangeTonnes: { min: minTotalTonnes, max: maxTotalTonnes },
    expectedRangeQuintals: { min: Number((minTotalTonnes * 10).toFixed(1)), max: Number((maxTotalTonnes * 10).toFixed(1)) },
    influencingFactors: factors,
    improvementSuggestions: suggestions,
  };
}
