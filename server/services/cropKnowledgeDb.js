/**
 * Scalable Research-Backed Crop Knowledge Database
 * Covers all 33+ crops in CROP_PROFILES and dynamically generates fallback agronomic
 * metadata if new crops are added to CROP_PROFILES or crop_model.json.
 */

export const RESEARCH_SOURCES = {
  icar: {
    org: 'ICAR (Indian Council of Agricultural Research)',
    url: 'https://icar.org.in/',
    scope: 'National crop production, soil-test fertilizer & agro-climatic research',
    updated: '2026',
  },
  imd: {
    org: 'IMD (India Meteorological Department — Agromet)',
    url: 'https://imdagrimet.gov.in/',
    scope: 'Weather-based agricultural & irrigation advisories',
    updated: '2026',
  },
  tnau: {
    org: 'SAU — TNAU Agritech Portal (Crop Production Guides)',
    url: 'https://agritech.tnau.ac.in/agriculture/agri_index.html',
    scope: 'State Agricultural University crop cultivation, spacing & IPM',
    updated: '2026',
  },
  kvk: {
    org: 'ICAR Krishi Vigyan Kendra (KVK Knowledge Network)',
    url: 'https://kvk.icar.gov.in/',
    scope: 'District-level variety selection & extension advisories',
    updated: '2026',
  },
  soilHealth: {
    org: 'Dept. of Agriculture & Farmers Welfare (Soil Health Card)',
    url: 'https://soilhealth.dac.gov.in/',
    scope: 'NPK & soil pH reclamation standards',
    updated: '2026',
  },
  fao: {
    org: 'FAO EcoCrop Database',
    url: 'https://www.fao.org/land-water/databases-and-software/ecocrop/en/',
    scope: 'Global crop temperature, rainfall, pH & ecological thresholds',
    updated: '2026',
  },
};

const CROP_SPECIFIC_KNOWLEDGE = {
  Rice: {
    soilTypes: ['Alluvial', 'Clay Loam', 'Red Loam'],
    waterClass: 'High',
    sowingWindow: 'Kharif: June–July transplanting; Rabi/Summer: Nov–Jan',
    tempRange: [18, 36],
    phRange: [5.0, 8.0],
    agroZones: ['Indo-Gangetic Plains', 'Coastal Plains', 'Eastern & Southern River Basins'],
    landPreparation: 'Puddle field 2–3 times under standing water; level bunds for uniform 2–5 cm water depth.',
    seedVarietyGuidance: 'Use certified regional high-yielding or stress-tolerant varieties (verify with local KVK).',
    sowingMethodTiming: 'Transplant 21-day seedlings at 20×15 cm spacing (or DSR where water is limited).',
    growthStages: 'Seedling → Active Tillering → Panicle Initiation → Flowering → Grain Filling → Maturity',
    weedManagement: 'Maintain shallow water during early establishment; 1–2 hand/conoweeder weedings at 20 & 40 DAT.',
    pestDiseasePrevention: 'Avoid excess nitrogen; scout lower leaves for Blast, Brown Spot, and Stem Borer during humid spells.',
    harvestingPeriod: 'Harvest when 80–85% of panicle grains turn golden yellow (20–22% grain moisture).',
    postHarvestGuidance: 'Dry paddy evenly to 12–13% moisture before hermetic storage.',
  },
  Maize: {
    soilTypes: ['Red Loam', 'Alluvial', 'Sandy Loam', 'Clay Loam'],
    waterClass: 'Moderate',
    sowingWindow: 'Kharif: June–July; Rabi: Oct–Nov; Spring: Feb',
    tempRange: [16, 35],
    phRange: [5.5, 7.8],
    agroZones: ['Southern Plateau & Hills', 'Indo-Gangetic Plains', 'Central Plateau'],
    landPreparation: 'Deep ploughing followed by 2 harrowings; form ridges and furrows for drainage.',
    seedVarietyGuidance: 'Select single-cross hybrids suited to local Kharif/Rabi maturity duration via SAU/KVK.',
    sowingMethodTiming: 'Dibbling on ridges at 60×20 cm spacing at 4–5 cm soil depth.',
    growthStages: 'Emergence → Knee-High → Tasseling → Silking → Dough Stage → Physiological Maturity',
    weedManagement: 'Keep crop weed-free for the first 35 days through inter-cultivation at 20 and 35 DAS.',
    pestDiseasePrevention: 'Monitor whorl leaves for Fall Armyworm; ensure drainage to avoid stalk rot and Turcicum blight.',
    harvestingPeriod: 'Harvest when cob husks turn dry/straw-coloured and kernels show black layer at base.',
    postHarvestGuidance: 'Shell cobs and dry kernels to <12% moisture to prevent aflatoxin in storage.',
  },
  Wheat: {
    soilTypes: ['Alluvial', 'Clay Loam', 'Black Cotton'],
    waterClass: 'Moderate',
    sowingWindow: 'Rabi: November (timely) to mid-December',
    tempRange: [10, 26],
    phRange: [6.0, 8.2],
    agroZones: ['Indo-Gangetic Plains', 'Central Highlands', 'Northern Hills'],
    landPreparation: 'Fine tilth seedbed with 2–3 ploughings or zero-till sowing after paddy harvest.',
    seedVarietyGuidance: 'Choose rust-resistant, heat-tolerant varieties recommended for your state.',
    sowingMethodTiming: 'Line sowing with seed drill at 20–22.5 cm row spacing.',
    growthStages: 'CRI (21 DAS) → Tillering → Jointing → Booting → Flowering → Milking → Dough',
    weedManagement: 'Monitor Phalaris minor and broad-leaf weeds; perform hoeing or timely control at 30–35 DAS.',
    pestDiseasePrevention: 'Watch cool humid mornings for Yellow/Brown Rust; timely sowing avoids terminal heat.',
    harvestingPeriod: 'Harvest when straw turns crisp yellow and grain moisture reaches ~14–16%.',
    postHarvestGuidance: 'Thresh cleanly and dry grain to <10–12% moisture in clean dry bins.',
  },
  Sorghum: {
    soilTypes: ['Black Cotton', 'Red Loam', 'Sandy Loam'],
    waterClass: 'Low',
    sowingWindow: 'Kharif: June–July; Rabi: Sept–Oct',
    tempRange: [20, 38],
    phRange: [5.5, 8.5],
    agroZones: ['Deccan Plateau', 'Semi-Arid Tropics', 'Central Drylands'],
    landPreparation: '2 ploughings with harrowing; conserve pre-monsoon moisture with compartmental bunding.',
    seedVarietyGuidance: 'Use dual-purpose drought-hardy hybrids/varieties recommended by ICAR-IIMR / local KVK.',
    sowingMethodTiming: 'Line sow at 45×15 cm spacing at 3–4 cm depth.',
    growthStages: 'Emergence → Vegetative → Boot Leaf → Flowering → Grain Fill → Maturity',
    weedManagement: 'Two inter-row cultivations at 15–20 and 35 DAS keep dryland weeds suppressed.',
    pestDiseasePrevention: 'Early sowing avoids Shoot Fly; ensure air circulation to minimize grain mold.',
    harvestingPeriod: 'Harvest when earheads are hard and leaves begin yellowing (~100–115 days).',
    postHarvestGuidance: 'Sun-dry earheads before threshing and store grain at <11% moisture.',
  },
  Ragi: {
    soilTypes: ['Red Loam', 'Sandy Loam', 'Laterite'],
    waterClass: 'Low',
    sowingWindow: 'Kharif: June–Aug; Summer irrigated: Jan–Feb',
    tempRange: [18, 36],
    phRange: [5.0, 8.0],
    agroZones: ['Southern Karnataka & Tamil Nadu Plateau', 'Eastern Ghats', 'Hill & Tribal Belts'],
    landPreparation: 'Plough 2–3 times to fine tilth and form shallow beds/furrows for moisture conservation.',
    seedVarietyGuidance: 'Select blast-tolerant medium-duration varieties from UAS Bengaluru / TNAU.',
    sowingMethodTiming: 'Transplant 20-day seedlings or line sow at 22.5×10 cm spacing.',
    growthStages: 'Establishment → Tillering → Earhead Emergence → Flowering → Grain Maturity',
    weedManagement: 'Hand weeding or cycle hoeing at 20 and 35 DAS.',
    pestDiseasePrevention: 'Seed treatment and avoiding excessive nitrogen prevent neck and finger blast.',
    harvestingPeriod: 'Harvest earheads in 1–2 pickings when 80% of fingers turn brown.',
    postHarvestGuidance: 'Dry earheads thoroughly before threshing; Ragi stores well for >2 years if dry.',
  },
  Chickpea: {
    soilTypes: ['Black Cotton', 'Alluvial', 'Clay Loam'],
    waterClass: 'Low',
    sowingWindow: 'Rabi: Oct–Nov on residual soil moisture',
    tempRange: [12, 29],
    phRange: [6.0, 8.5],
    agroZones: ['Central India', 'Indo-Gangetic Plains', 'Deccan Rabi Belt'],
    landPreparation: 'Clod-free, well-aerated seedbed; avoid excessive compaction or waterlogging.',
    seedVarietyGuidance: 'Use wilt-resistant Desi or Kabuli varieties treated with Rhizobium + Trichoderma.',
    sowingMethodTiming: 'Line sow at 30×10 cm spacing at 7–8 cm depth.',
    growthStages: 'Germination → Branching → Pre-flowering → Pod Formation → Maturity',
    weedManagement: 'Keep weed-free for the first 40 days via 1–2 hand weedings.',
    pestDiseasePrevention: 'Install pheromone traps and bird perches for pod borer (Helicoverpa); avoid standing water.',
    harvestingPeriod: 'Harvest when leaves turn reddish-brown and pods rattle cleanly.',
    postHarvestGuidance: 'Dry to 9–10% moisture and store in airtight containers to prevent bruchid beetles.',
  },
  Cotton: {
    soilTypes: ['Black Cotton', 'Alluvial', 'Clay Loam'],
    waterClass: 'Moderate',
    sowingWindow: 'Kharif: May (North irrigated) to June–July (Central/South)',
    tempRange: [20, 36],
    phRange: [5.8, 8.4],
    agroZones: ['Black Soil Belt (Maharashtra, Gujarat, Telangana, Karnataka)', 'North Irrigated Zone'],
    landPreparation: 'Deep summer ploughing every 3 years; prepare ridges and furrows for drainage.',
    seedVarietyGuidance: 'Choose regionally approved pest-tolerant hybrids with appropriate staple length.',
    sowingMethodTiming: 'Dibbling at 90×45 cm or 90×60 cm depending on soil fertility.',
    growthStages: 'Seedling → Square Formation → Flowering → Boll Development → Boll Bursting',
    weedManagement: 'Inter-cultivation at 25, 45, and 60 DAS.',
    pestDiseasePrevention: 'Monitor pheromone traps for Pink Bollworm; avoid excess late-season nitrogen that attracts sucking pests.',
    harvestingPeriod: 'Pick clean, dry open bolls in 3–4 pickings after morning dew dries.',
    postHarvestGuidance: 'Store clean seed cotton on dry tarpaulins sorted by grade.',
  },
  Sugarcane: {
    soilTypes: ['Alluvial', 'Black Cotton', 'Clay Loam', 'Red Loam'],
    waterClass: 'High',
    sowingWindow: 'Spring: Feb–Mar; Adsali: Jul–Aug; Autumn: Oct',
    tempRange: [20, 38],
    phRange: [5.5, 8.2],
    agroZones: ['Uttar Pradesh / Bihar Plains', 'Maharashtra / Karnataka / Tamil Nadu Irrigated Belts'],
    landPreparation: 'Deep sub-soiling/ploughing; open 90–120 cm wide furrows or paired-row trenches for drip.',
    seedVarietyGuidance: 'Use healthy 8–10 month nursery seed setts of high-sucrose, red-rot tolerant varieties.',
    sowingMethodTiming: 'Plant two-budded setts end-to-end in furrows and cover lightly.',
    growthStages: 'Germination → Tillering → Grand Growth → Ripening / Sugar Accumulation',
    weedManagement: 'Trash mulching in inter-rows suppresses weeds and conserves soil moisture.',
    pestDiseasePrevention: 'Treat setts before planting; rogue out smut/red-rot clumps early.',
    harvestingPeriod: 'Harvest at 10–12 months when brix/sucrose stabilizes and top-to-bottom ratio nears 1.',
    postHarvestGuidance: 'Transport clean detrashed cane to mill within 24 hours to prevent sucrose inversion.',
  },
  Tomato: {
    soilTypes: ['Red Loam', 'Sandy Loam', 'Alluvial', 'Clay Loam'],
    waterClass: 'Moderate',
    sowingWindow: 'Kharif: June–July; Rabi: Oct–Nov; Summer: Jan–Feb',
    tempRange: [16, 32],
    phRange: [5.5, 7.5],
    agroZones: ['Southern Plateau', 'Eastern & Central Plains', 'Mid-Hills'],
    landPreparation: 'Prepare raised beds (15–20 cm high) with well-decomposed FYM and plastic/organic mulch.',
    seedVarietyGuidance: 'Use bacterial-wilt & leaf-curl tolerant hybrids suited to open field or staked cultivation.',
    sowingMethodTiming: 'Transplant 25-day healthy seedlings at 60×45 cm spacing.',
    growthStages: 'Transplanting → Vegetative → Flowering → Fruit Set → Ripening Pickings',
    weedManagement: 'Mulching + shallow hoeing at 25 and 45 DAT.',
    pestDiseasePrevention: 'Stake plants to keep lower foliage off wet soil; scout for Early/Late Blight and Whitefly.',
    harvestingPeriod: 'First harvest ~65–75 DAT at breaker to pink-red stage depending on market distance.',
    postHarvestGuidance: 'Grade in ventilated plastic crates in shade; avoid bruising.',
  },
  Potato: {
    soilTypes: ['Sandy Loam', 'Alluvial', 'Red Loam'],
    waterClass: 'Moderate',
    sowingWindow: 'Rabi Plains: Oct–Nov; Hills: Mar–Apr',
    tempRange: [12, 26],
    phRange: [5.0, 6.8],
    agroZones: ['Indo-Gangetic Plains', 'North-Western & Eastern Hills', 'Hassan/Karnataka Kharif Belt'],
    landPreparation: 'Fine loose tilth 20–25 cm deep; form ridges at 60 cm spacing.',
    seedVarietyGuidance: 'Use certified disease-free seed tubers (35–45 g) from ICAR-CPRI / SAU recommended varieties.',
    sowingMethodTiming: 'Plant tubers at 60×20 cm spacing; earth up ridges at 25–30 days.',
    growthStages: 'Sprouting → Stolon Initiation → Tuber Bulking → Haulm Maturation',
    weedManagement: 'Pre-emergence or shallow weeding before earthing up at 25–30 days.',
    pestDiseasePrevention: 'High humidity and cool nights require preventive scouting for Late Blight; avoid overhead irrigation in evenings.',
    harvestingPeriod: 'Cut haulms 10–12 days before digging so tuber skin cures (~90–110 days).',
    postHarvestGuidance: 'Cure tubers in shade for 10 days before cold storage or market.',
  },
  Onion: {
    soilTypes: ['Sandy Loam', 'Alluvial', 'Red Loam', 'Black Cotton'],
    waterClass: 'Moderate',
    sowingWindow: 'Kharif: May–June; Late Kharif: Aug–Sept; Rabi: Nov–Dec',
    tempRange: [14, 32],
    phRange: [6.0, 7.5],
    agroZones: ['Maharashtra–Karnataka Belt', 'Northern & Central Plains'],
    landPreparation: 'Shallow fine tilth; level flat beds or raised beds for Kharif drainage.',
    seedVarietyGuidance: 'Select season-specific varieties (short-day Kharif vs long-storing Rabi) from ICAR-DOGR.',
    sowingMethodTiming: 'Transplant 6–7 week seedlings at 15×10 cm spacing.',
    growthStages: 'Establishment → Leaf Growth → Bulb Initiation → Bulb Development → Neck Fall',
    weedManagement: 'Shallow hand weeding at 20, 40, and 60 DAT without damaging shallow bulbs.',
    pestDiseasePrevention: 'Monitor thrips during dry spells and purple blotch during humid weather; stop irrigation 12 days before harvest.',
    harvestingPeriod: 'Harvest when 50–75% of tops fall over naturally.',
    postHarvestGuidance: 'Field-cure bulbs in shade with tops covering bulbs for 3–5 days before storage.',
  },
  Apple: {
    soilTypes: ['Sandy Loam', 'Clay Loam', 'Red Loam'],
    waterClass: 'Moderate',
    sowingWindow: 'Planting: Dec–Feb (dormant winter); Harvest: Jul–Oct',
    tempRange: [8, 25],
    phRange: [5.5, 6.8],
    agroZones: ['Western Himalayan Region (Himachal Pradesh, J&K, Uttarakhand)'],
    landPreparation: 'Dig 1×1×1 m pits on well-drained hill slopes filled with topsoil and FYM.',
    seedVarietyGuidance: 'Select grafted saplings with 800–1,200 chilling hours and compatible pollinizer cultivars.',
    sowingMethodTiming: 'Plant dormant grafts in winter; train central leader / spindle canopy.',
    growthStages: 'Dormancy → Bud Break → Pink Bud & Bloom → Fruit Set → Fruit Sizing → Maturation',
    weedManagement: 'Maintain clean tree basins with organic mulch.',
    pestDiseasePrevention: 'Remove fallen leaves in autumn to break Apple Scab cycle; winter pruning improves airflow.',
    harvestingPeriod: 'Harvest by cultivar maturity indices (starch-iodine test, TSS, background colour).',
    postHarvestGuidance: 'Pre-cool promptly and store in ventilated or CA cold storage.',
  },
};

function buildFallbackKnowledge(crop, prof) {
  const isFruitOrPerennial = prof.category === 'Fruit' || prof.seasons.includes('Whole Year');
  return {
    soilTypes:
      prof.category === 'Pulse' || prof.category === 'Oilseed'
        ? ['Red Loam', 'Black Cotton', 'Sandy Loam', 'Alluvial']
        : prof.category === 'Vegetable'
        ? ['Red Loam', 'Sandy Loam', 'Alluvial', 'Clay Loam']
        : ['Alluvial', 'Red Loam', 'Clay Loam', 'Black Cotton'],
    waterClass: prof.rainfall[0] >= 145 ? 'High' : prof.rainfall[0] <= 70 ? 'Low' : 'Moderate',
    sowingWindow: prof.seasons.includes('Zaid')
      ? 'Summer (March–May) with assured light irrigation'
      : prof.seasons.includes('Rabi') && !prof.seasons.includes('Kharif')
      ? 'Rabi winter sowing (October–December)'
      : isFruitOrPerennial
      ? 'Onset of monsoon (June–August) or spring with irrigation'
      : `Best sown in ${prof.seasons.join(' / ')} window`,
    tempRange: [Math.max(8, Math.round(prof.temp[0] - prof.temp[1] * 3.2)), Math.min(42, Math.round(prof.temp[0] + prof.temp[1] * 3.2))],
    phRange: [Number(Math.max(4.5, prof.ph[0] - 1.3).toFixed(1)), Number(Math.min(8.5, prof.ph[0] + 1.3).toFixed(1))],
    agroZones:
      prof.temp[0] < 21
        ? ['Cool / Rabi Plains & Mid-Hills', 'Indo-Gangetic Plains']
        : prof.humidity[0] > 82
        ? ['Humid Tropical & Coastal Zones', 'High-Rainfall River Basins']
        : ['Semi-Arid & Sub-Humid Indian Plateau', 'Irrigated Plains'],
    landPreparation: `Prepare weed-free, well-drained seedbed with 2–3 ploughings and incorporate basal farmyard manure/compost (2–4 t/acre).`,
    seedVarietyGuidance: `Source certified, disease-free ${crop} varieties/hybrids recommended by your State Agricultural University or local KVK.`,
    sowingMethodTiming: `Sow during ${prof.seasons.join(' / ')} at recommended row spacing and optimum soil moisture.`,
    growthStages: 'Germination/Establishment → Vegetative Growth → Flowering/Reproductive → Filling/Maturation',
    weedManagement: 'Keep the crop weed-free during the critical first 30–40 days via shallow inter-cultivation or mulching.',
    pestDiseasePrevention: `Follow integrated pest management (IPM), clean field sanitation, and regular scouting during high-humidity spells.`,
    harvestingPeriod: `Harvest at physiological maturity matching cultivar duration to preserve grain/produce quality.`,
    postHarvestGuidance: `Clean, grade, and cure/dry produce to safe moisture levels before storage or market transport.`,
  };
}

export function getCropKnowledge(crop, prof) {
  const specific = CROP_SPECIFIC_KNOWLEDGE[crop];
  if (specific) return specific;
  return buildFallbackKnowledge(crop, prof);
}

/**
 * Derive region/agro-zone context from user location text & coordinates.
 */
export function inferLocationZone({ location = '', latitude = null }) {
  const loc = String(location || '').toLowerCase();
  if (loc.includes('himachal') || loc.includes('jammu') || loc.includes('kashmir') || loc.includes('uttarakhand') || loc.includes('sikkim')) {
    return 'Himalayan / Cool Hills';
  }
  if (loc.includes('kerala') || loc.includes('goa') || loc.includes('coastal') || loc.includes('chennai') || loc.includes('mumbai')) {
    return 'Coastal & Humid Tropics';
  }
  if (loc.includes('punjab') || loc.includes('haryana') || loc.includes('uttar pradesh') || loc.includes('bihar') || loc.includes('delhi')) {
    return 'Indo-Gangetic Plains';
  }
  if (loc.includes('maharashtra') || loc.includes('karnataka') || loc.includes('telangana') || loc.includes('andhra') || loc.includes('tamil nadu')) {
    return 'Southern & Deccan Plateau';
  }
  if (loc.includes('rajasthan') || loc.includes('gujarat')) {
    return 'Western Semi-Arid / Arid';
  }
  if (typeof latitude === 'number' && latitude > 28) return 'Northern Plains & Hills';
  return 'General Indian Agro-Climatic Zone';
}
