/**
 * Crop Prevention, Diseases & Pest Management Knowledge Base
 */

export const PEST_PREVENTION_DB = [
  {
    crop: 'Rice',
    diseases: [
      {
        name: 'Rice Blast (Magnaporthe oryzae)',
        symptoms: 'Spindle-shaped spots with grey centers and brown margins on leaves and neck.',
        prevention: 'Use resistant varieties, avoid excessive nitrogen, and maintain proper plant spacing.',
      },
      {
        name: 'Bacterial Leaf Blight',
        symptoms: 'Water-soaked stripes along leaf margins turning yellow-white and drying.',
        prevention: 'Use certified disease-free seed, avoid standing stagnant water, and balance potash.',
      },
    ],
    pests: [
      {
        name: 'Brown Planthopper (BPH)',
        management: 'Alternate wetting and drying irrigation, conserve mirid bug predators, use neem-based sprays before chemical options.',
      },
      {
        name: 'Yellow Stem Borer',
        management: 'Install pheromone traps (4–5/acre), clip seedling leaf tips before transplanting, release Trichogramma egg cards.',
      },
    ],
    irrigationCare: 'Maintain 2–5 cm water during tillering; drain field 15 days prior to harvesting for uniform grain maturity.',
  },
  {
    crop: 'Tomato',
    diseases: [
      {
        name: 'Early Blight (Alternaria solani)',
        symptoms: 'Concentric target-ring brown spots starting on lower older leaves.',
        prevention: 'Stake plants, mulch soil to prevent rain splash, and rotate away from solanaceous crops for 2 seasons.',
      },
      {
        name: 'Late Blight (Phytophthora infestans)',
        symptoms: 'Dark water-soaked lesions on leaves and stems with white fungal growth in humid weather.',
        prevention: 'Avoid overhead irrigation in evenings; remove infected debris promptly and ensure canopy airflow.',
      },
    ],
    pests: [
      {
        name: 'Whitefly & Leaf Curl Vector',
        management: 'Install yellow sticky traps (10–12/acre), grow maize barrier rows, and spray neem oil (3 ml/L) early.',
      },
      {
        name: 'Fruit Borer (Helicoverpa)',
        management: 'Intercrop marigold as trap crop, place pheromone traps, and apply Bacillus thuringiensis (Bt) bio-spray.',
      },
    ],
    irrigationCare: 'Irrigate steadily at root zone (drip preferred) to avoid blossom-end rot and fruit cracking.',
  },
  {
    crop: 'Potato',
    diseases: [
      {
        name: 'Late Blight',
        symptoms: 'Irregular pale-green to dark-brown water-soaked patches rapidly rotting foliage and tubers.',
        prevention: 'Use disease-free certified seed tubers, ridge soil high around stems, and monitor cool humid spells.',
      },
      {
        name: 'Common Scab',
        symptoms: 'Rough corky lesions on tuber skin.',
        prevention: 'Maintain uniform soil moisture during tuber initiation and avoid fresh uncomposted manure.',
      },
    ],
    pests: [
      {
        name: 'Potato Tuber Moth & Aphids',
        management: 'Deep earthing-up of ridges, yellow sticky traps, and timely haulm cutting.',
      },
    ],
    irrigationCare: 'Critical moisture needed at stolon formation and tuber bulking; stop watering 10–12 days before harvest.',
  },
  {
    crop: 'Maize',
    diseases: [
      {
        name: 'Turcicum Leaf Blight',
        symptoms: 'Long boat-shaped greyish-green to tan lesions on lower leaves.',
        prevention: 'Select tolerant hybrids, plow down infected residue, and maintain balanced potassium.',
      },
    ],
    pests: [
      {
        name: 'Fall Armyworm (Spodoptera frugiperda)',
        management: 'Scout whorls weekly; apply sand + lime or neem azadirachtin into whorls early; use pheromone traps.',
      },
    ],
    irrigationCare: 'Ensure moisture at knee-high, tasseling, and silking stages; avoid waterlogging in seedling phase.',
  },
  {
    crop: 'Cotton',
    diseases: [
      {
        name: 'Alternaria Leaf Spot & Wilt',
        symptoms: 'Brown concentric spots on leaves or sudden wilting of branches.',
        prevention: 'Deep summer plowing, seed treatment with Trichoderma viride, and crop rotation with sorghum/pulses.',
      },
    ],
    pests: [
      {
        name: 'Pink Bollworm & Sucking Pests (Aphids/Jassids)',
        management: 'Install pheromone traps at flowering, remove rosette flowers, avoid ratoon cotton, and conserve ladybird beetles.',
      },
    ],
    irrigationCare: 'Irrigate at square formation, flowering, and boll development; avoid excess moisture at boll opening.',
  },
  {
    crop: 'Ragi (Finger Millet)',
    diseases: [
      {
        name: 'Finger Millet Blast',
        symptoms: 'Diamond-shaped spots on leaves and neck/finger browning reducing grain fill.',
        prevention: 'Treat seeds with bio-fungicide, avoid dense sowing, and grow blast-tolerant GPU varieties.',
      },
    ],
    pests: [
      {
        name: 'Pink Stem Borer & Aphids',
        management: 'Keep bunds weed-free, encourage natural predators, and use neem kernel extract if threshold exceeded.',
      },
    ],
    irrigationCare: 'Drought-hardy crop; one protective irrigation at flowering and grain filling boosts yield significantly.',
  },
  {
    crop: 'Banana',
    diseases: [
      {
        name: 'Panama Wilt & Sigatoka Leaf Spot',
        symptoms: 'Yellowing of older leaf margins or necrotic streaks along leaf veins.',
        prevention: 'Plant tissue-culture saplings, maintain clean drainage, and remove severely spotted older leaves.',
      },
    ],
    pests: [
      {
        name: 'Rhizome Weevil & Nematodes',
        management: 'Trim and hot-water treat suckers, apply neem cake around pseudostem base, and use pheromone traps.',
      },
    ],
    irrigationCare: 'Requires frequent moisture without stagnation; drip irrigation with mulching gives optimal bunch weight.',
  },
  {
    crop: 'Mango',
    diseases: [
      {
        name: 'Powdery Mildew & Anthracnose',
        symptoms: 'White powdery coating on panicles or black sunken spots on young fruits.',
        prevention: 'Prune crowded inner branches for sunlight penetration and protect panicles during humid morning dew.',
      },
    ],
    pests: [
      {
        name: 'Mango Hopper & Fruit Fly',
        management: 'Keep orchard clean, hang methyl eugenol fruit fly traps before fruit maturity, and avoid over-dense canopies.',
      },
    ],
    irrigationCare: 'Stop irrigation 2 months before flowering; resume light irrigation after pea-stage fruit set.',
  },
];

export const DISEASE_GUIDE_MAP = {
  blight: {
    symptoms: 'Dark water-soaked lesions or concentric rings on leaves that spread rapidly in humid conditions.',
    prevention: 'Remove affected leaves, avoid overhead evening watering, improve spacing, and apply copper oxychloride or bio-fungicide per label guidance.',
  },
  rust: {
    symptoms: 'Orange, yellow, or reddish-brown powdery pustules on leaf undersides.',
    prevention: 'Plant resistant cultivars, clear alternate weed hosts, and ensure proper potassium nutrition.',
  },
  mildew: {
    symptoms: 'White or grey powdery fungal patches on upper leaf surfaces and tender shoots.',
    prevention: 'Increase sunlight and airflow via pruning, avoid excess nitrogen, and use wettable sulphur or neem formulations safely.',
  },
  spot: {
    symptoms: 'Circular or angular brown/black spots often surrounded by yellow halos.',
    prevention: 'Practice 2–3 year crop rotation, mulch soil to stop rain splash, and use certified clean seed.',
  },
  mosaic: {
    symptoms: 'Mottled light-and-dark green leaf patterns, curling, and stunted growth.',
    prevention: 'Control sap-sucking insect vectors (aphids/whiteflies) with sticky traps and rogue out infected plants early.',
  },
  healthy: {
    symptoms: 'Uniform vibrant leaf color with no necrotic lesions, wilt, or fungal pustules.',
    prevention: 'Continue balanced nutrition, regular field scouting, and preventive mulching.',
  },
};

export function matchDiseaseGuidance(label) {
  const lower = String(label || '').toLowerCase();
  for (const [key, guide] of Object.entries(DISEASE_GUIDE_MAP)) {
    if (lower.includes(key)) return guide;
  }
  return {
    symptoms: 'Visible discoloration, spots, or tissue stress detected on leaf sample.',
    prevention: 'Isolate affected foliage, inspect adjacent plants, avoid wet-leaf overhead irrigation, and consult a local agronomist before chemical spraying.',
  };
}
