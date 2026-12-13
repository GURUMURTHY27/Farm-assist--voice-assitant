/**
 * Agronomic Soil Quality Analysis & Cost Estimation Services
 */

export function analyzeSoilQuality({ N, P, K, ph, soilType }) {
  const nVal = Number(N);
  const pVal = Number(P);
  const kVal = Number(K);
  const phVal = Number(ph);

  // ICAR-aligned macronutrient classification (kg/ha)
  const nStatus = nVal < 50 ? 'Low (Deficient)' : nVal <= 110 ? 'Optimal' : 'High (Excess)';
  const pStatus = pVal < 25 ? 'Low (Deficient)' : pVal <= 75 ? 'Optimal' : 'High (Excess)';
  const kStatus = kVal < 25 ? 'Low (Deficient)' : kVal <= 90 ? 'Optimal' : 'High (Excess)';
  const phStatus =
    phVal < 5.5
      ? 'Acidic'
      : phVal <= 7.5
      ? 'Neutral / Optimal'
      : phVal <= 8.2
      ? 'Slightly Alkaline'
      : 'Strongly Alkaline';

  let score = 100;
  if (nVal < 50) score -= 18;
  else if (nVal > 125) score -= 8;
  if (pVal < 25) score -= 15;
  else if (pVal > 110) score -= 7;
  if (kVal < 25) score -= 15;
  else if (kVal > 150) score -= 6;
  if (phVal < 5.5 || phVal > 8.2) score -= 22;
  else if (phVal < 6.0 || phVal > 7.6) score -= 10;

  score = Math.max(20, Math.min(100, score));
  const overallStatus = score >= 80 ? 'Good / Optimal' : score >= 58 ? 'Moderate' : 'Needs Improvement';

  const nutrientAnalysis = [
    {
      nutrient: 'Nitrogen (N)',
      value: `${nVal} kg/ha`,
      status: nStatus,
      explanation:
        nVal < 50
          ? 'Low nitrogen causes pale yellowing of older leaves (chlorosis) and stunted vegetative growth.'
          : nVal <= 110
          ? 'Adequate nitrogen supports strong leaf canopy and chlorophyll synthesis.'
          : 'Excess nitrogen encourages excessive soft foliage, lodging, and higher pest susceptibility.',
    },
    {
      nutrient: 'Phosphorus (P)',
      value: `${pVal} kg/ha`,
      status: pStatus,
      explanation:
        pVal < 25
          ? 'Phosphorus deficiency slows root development, delays flowering, and may cause purplish leaf tints.'
          : pVal <= 75
          ? 'Balanced phosphorus promotes early root vigor, energy transfer, and seed setting.'
          : 'High phosphorus can lock up zinc and iron micronutrients in the root zone.',
    },
    {
      nutrient: 'Potassium (K)',
      value: `${kVal} kg/ha`,
      status: kStatus,
      explanation:
        kVal < 25
          ? 'Low potassium causes scorching along leaf margins and reduces drought and disease resistance.'
          : kVal <= 90
          ? 'Optimal potassium strengthens stems, regulates water uptake, and improves grain/fruit quality.'
          : 'Excess potassium can interfere with magnesium and calcium uptake.',
    },
    {
      nutrient: 'Soil pH',
      value: `${phVal}`,
      status: phStatus,
      explanation:
        phVal < 5.5
          ? 'Strongly acidic soil reduces phosphorus availability and increases aluminum/manganese toxicity.'
          : phVal <= 7.5
          ? 'Neutral pH maximizes nutrient availability and beneficial microbial activity.'
          : 'Alkaline pH restricts availability of iron, zinc, manganese, and phosphorus.',
    },
  ];

  const recommendations = [];
  if (nVal < 50) recommendations.push('Apply split doses of Urea (or Ammonium Sulphate) alongside 2–3 tonnes/acre well-rotted FYM / vermicompost.');
  if (nVal > 125) recommendations.push('Pause nitrogenous top-dressing; grow a short pulse/legume rotation or balance with Potassium.');
  if (pVal < 25) recommendations.push('Apply Diammonium Phosphate (DAP) or Single Super Phosphate (SSP) in the root zone at sowing.');
  if (kVal < 25) recommendations.push('Incorporate Muriate of Potash (MOP) or wood ash / composted crop residue.');
  if (phVal < 5.5) recommendations.push('Broadcast agricultural limestone (dolomite/calcite) 3–4 weeks before planting and incorporate into topsoil.');
  if (phVal > 7.8) recommendations.push('Apply agricultural gypsum with organic green manure (Dhaincha/Sunhemp) and ensure proper drainage.');

  const soilTypeNotes = {
    Alluvial: 'Alluvial soils are fertile with good moisture retention; maintain organic carbon with crop residue mulching.',
    'Black Cotton': 'Black Cotton (Vertisol) swells when wet and cracks when dry; avoid waterlogging with raised beds.',
    'Red Loam': 'Red Loam drains quickly and often needs regular organic matter and split fertilizer applications.',
    Laterite: 'Laterite soils tend toward acidity and leaching; prioritize lime buffering and compost.',
    'Sandy Loam': 'Sandy Loam warms fast but leaches nutrients quickly; use drip fertigation and mulching.',
    'Clay Loam': 'Clay Loam holds nutrients well; avoid heavy tillage when wet to prevent compaction.',
  };

  recommendations.push(soilTypeNotes[soilType] || 'Incorporate organic matter annually to sustain soil structure and microbial diversity.');

  return {
    soilType,
    score,
    overallStatus,
    nutrientAnalysis,
    recommendations,
  };
}

export function calculateFarmingCosts(input) {
  const area = Math.max(0.1, Number(input.landAreaAcres || 1));
  const items = [
    { key: 'seeds', label: 'Seeds & Planting Material', amount: Math.max(0, Number(input.seeds || 0)) },
    { key: 'fertilizers', label: 'Fertilizers & Soil Amendments', amount: Math.max(0, Number(input.fertilizers || 0)) },
    { key: 'pesticides', label: 'Pesticides & Crop Protection', amount: Math.max(0, Number(input.pesticides || 0)) },
    { key: 'labour', label: 'Labour Charges', amount: Math.max(0, Number(input.labour || 0)) },
    { key: 'irrigation', label: 'Irrigation & Power/Water', amount: Math.max(0, Number(input.irrigation || 0)) },
    { key: 'machinery', label: 'Machinery & Tractor Hiring', amount: Math.max(0, Number(input.machinery || 0)) },
    { key: 'transportation', label: 'Transportation & Mandi Logistics', amount: Math.max(0, Number(input.transportation || 0)) },
    { key: 'other', label: 'Other Miscellaneous Expenses', amount: Math.max(0, Number(input.other || 0)) },
  ];

  const totalExpenditure = Number(items.reduce((s, i) => s + i.amount, 0).toFixed(2));
  const costPerAcre = Number((totalExpenditure / area).toFixed(2));
  const expectedYieldQuintals = Math.max(0, Number(input.expectedYieldQuintals || 0));
  const expectedSellingPricePerQuintal = Math.max(0, Number(input.expectedSellingPricePerQuintal || 0));
  const expectedRevenue = Number((expectedYieldQuintals * expectedSellingPricePerQuintal).toFixed(2));
  const estimatedProfitOrLoss = Number((expectedRevenue - totalExpenditure).toFixed(2));
  const roiPercent = totalExpenditure > 0 ? Number(((estimatedProfitOrLoss / totalExpenditure) * 100).toFixed(1)) : 0;

  return {
    isEstimate: true,
    note: 'All cost, revenue, and profit figures are estimates based on user-entered inputs.',
    landAreaAcres: area,
    breakdown: items.map((item) => ({
      ...item,
      sharePercent: totalExpenditure > 0 ? Number(((item.amount / totalExpenditure) * 100).toFixed(1)) : 0,
    })),
    totalEstimatedExpenditure: totalExpenditure,
    estimatedCostPerAcre: costPerAcre,
    expectedRevenue: expectedSellingPricePerQuintal > 0 ? expectedRevenue : null,
    estimatedProfitOrLoss: expectedSellingPricePerQuintal > 0 ? estimatedProfitOrLoss : null,
    estimatedRoiPercent: expectedSellingPricePerQuintal > 0 ? roiPercent : null,
  };
}
