import { CROP_PROFILES } from '../ml/train.js';
import { PEST_PREVENTION_DB } from './pestDb.js';

const LANG_NAMES = {
  en: 'English',
  kn: 'Kannada',
  hi: 'Hindi',
  te: 'Telugu',
  ta: 'Tamil',
  ml: 'Malayalam',
};

/**
 * Answers agricultural questions using:
 * 1) Connected external LLM API (GEMINI_API_KEY or OPENAI_API_KEY) when configured
 * 2) Local structured agricultural knowledge base fallback (never pretends external AI if unconfigured)
 */
export async function answerFarmingQuestion({ question, language = 'en', locationName = 'Mahadevapura, Bengaluru' }) {
  const cleanQ = String(question || '').trim();
  if (!cleanQ) {
    throw new Error('Please enter or speak a question.');
  }
  const langLabel = LANG_NAMES[language] || 'English';

  const geminiKey = process.env.GEMINI_API_KEY?.trim();
  const openaiKey = process.env.OPENAI_API_KEY?.trim();

  if (geminiKey) {
    const sysPrompt = `You are Farm-Assist AI, a concise, practical agricultural adviser helping farmers near ${locationName}. Respond clearly in ${langLabel} using simple farmer-friendly language.`;
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${encodeURIComponent(geminiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ role: 'user', parts: [{ text: `${sysPrompt}\n\nFarmer question: ${cleanQ}` }] }],
        }),
        signal: AbortSignal.timeout(15000),
      }
    );
    if (res.ok) {
      const data = await res.json();
      const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
      if (text) {
        return {
          mode: 'gemini_api',
          externalAiConfigured: true,
          answer: text.trim(),
          language,
        };
      }
    }
  }

  if (openaiKey) {
    const res = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${openaiKey}`,
      },
      body: JSON.stringify({
        model: 'gpt-4o-mini',
        messages: [
          {
            role: 'system',
            content: `You are Farm-Assist AI helping farmers near ${locationName}. Answer concisely in ${langLabel} using simple practical advice.`,
          },
          { role: 'user', content: cleanQ },
        ],
      }),
      signal: AbortSignal.timeout(15000),
    });
    if (res.ok) {
      const data = await res.json();
      const text = data?.choices?.[0]?.message?.content;
      if (text) {
        return {
          mode: 'openai_api',
          externalAiConfigured: true,
          answer: text.trim(),
          language,
        };
      }
    }
  }

  // Deterministic Local Agronomic Knowledge Base fallback (explicitly tagged as local KB)
  const lower = cleanQ.toLowerCase();
  const matchedCrop = Object.keys(CROP_PROFILES).find((c) => lower.includes(c.toLowerCase()));
  const matchedPest = PEST_PREVENTION_DB.find((p) => lower.includes(p.crop.toLowerCase().split(' ')[0]));

  let answer = '';
  if (matchedPest && (lower.includes('disease') || lower.includes('pest') || lower.includes('blight') || lower.includes('spot') || lower.includes('insect'))) {
    const d = matchedPest.diseases[0];
    const p = matchedPest.pests[0];
    answer = `${matchedPest.crop} Care & Protection: Common disease is ${d.name} (${d.symptoms} Prevention: ${d.prevention}). Key pest: ${p.name} (${p.management}). Irrigation: ${matchedPest.irrigationCare}`;
  } else if (matchedCrop) {
    const prof = CROP_PROFILES[matchedCrop];
    answer = `${matchedCrop} Agronomic Profile: Best suited for ${prof.seasons.join(' / ')} season(s). Recommended NPK target is around N=${prof.N[0]}, P=${prof.P[0]}, K=${prof.K[0]} kg/ha, soil pH ~${prof.ph[0]}, temperature ~${prof.temp[0]}°C, and rainfall ~${prof.rainfall[0]} mm. Open the AI Crop Adviser or Crop Yield AI module for a field-specific ML prediction.`;
  } else if (lower.includes('soil') || lower.includes('ph') || lower.includes('npk') || lower.includes('fertilizer')) {
    answer = 'For balanced soil health, test Nitrogen (N), Phosphorus (P), Potassium (K), and soil pH (ideal 6.0–7.5 for most crops). Use agricultural lime for acidic soils (<5.5 pH) and gypsum + organic compost for alkaline soils (>7.8 pH). Open the Soil Analysis module to evaluate your exact readings.';
  } else if (lower.includes('weather') || lower.includes('rain') || lower.includes('spray') || lower.includes('irrigation')) {
    answer = `Check the Weather Prediction module for live 24-hour and 7-day forecasts at ${locationName}. Avoid spraying pesticides or top-dressing urea right before heavy rain (>50% probability) or high wind (>20 km/h).`;
  } else if (lower.includes('cost') || lower.includes('profit') || lower.includes('expense') || lower.includes('budget')) {
    answer = 'Use the Farming Cost Estimation module to total your seeds, fertilizers, pesticides, labour, irrigation, and machinery costs per acre, and estimate net profit based on your expected harvest price.';
  } else {
    answer = `I can help with crop selection, soil NPK/pH, weather advisories, crop diseases/pests, yield estimates, and cultivation costs for ${locationName}. Note: External conversational AI (GEMINI_API_KEY / OPENAI_API_KEY) is not configured in .env, so responses currently use Farm-Assist's built-in agricultural knowledge base. Try asking about a specific crop (e.g., Rice, Tomato, Ragi, Cotton), soil pH, or weather spraying advice.`;
  }

  return {
    mode: 'local_knowledge_base',
    externalAiConfigured: false,
    answer,
    language,
    setupHint: 'Add GEMINI_API_KEY or OPENAI_API_KEY in .env to enable full multilingual generative AI voice answers.',
  };
}
