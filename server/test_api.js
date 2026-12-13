import assert from 'node:assert/strict';
import { deflateSync } from 'node:zlib';

const BASE = process.env.TEST_BASE || 'http://localhost:8000';

function makeSolidPng(w, h, r, g, b) {
  const raw = Buffer.alloc(h * (1 + w * 3));
  for (let y = 0; y < h; y++) {
    const off = y * (1 + w * 3);
    raw[off] = 0;
    for (let x = 0; x < w; x++) {
      raw[off + 1 + x * 3] = r;
      raw[off + 2 + x * 3] = g;
      raw[off + 3 + x * 3] = b;
    }
  }
  const crc = (buf) => {
    let c = 0xffffffff;
    for (const byte of buf) {
      c ^= byte;
      for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
    }
    return (c ^ 0xffffffff) >>> 0;
  };
  const chunk = (t, d) => {
    const l = Buffer.alloc(4);
    l.writeUInt32BE(d.length);
    const tb = Buffer.from(t);
    const cb = Buffer.alloc(4);
    cb.writeUInt32BE(crc(Buffer.concat([tb, d])));
    return Buffer.concat([l, tb, d, cb]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8;
  ihdr[9] = 2;
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

async function runTests() {
  // 1. Health
  const h = await fetch(`${BASE}/api/health`).then((r) => r.json());
  assert.equal(h.status, 'ok');
  assert.equal(h.models.cropRecommendation.ready, true);
  assert.equal(h.models.cropRecommendation.cropCount, 33);
  assert.equal(h.models.cropYield.ready, true);

  // 2. Pincode lookup (560048 -> Mahadevapura)
  const pin = await fetch(`${BASE}/api/location/pincode/560048`).then((r) => r.json());
  assert.equal(pin.pincode, '560048');
  assert.ok(pin.fullLabel.includes('Mahadevapura'));

  // 3. Weather API (with windDirection, cloudCover, fetchedAt, rule-based 48h/spraying/irrigation insights)
  const w = await fetch(`${BASE}/api/weather?lat=12.9901&lon=77.7119&name=Mahadevapura`).then((r) => r.json());
  assert.equal(w.daily.length, 7);
  assert.ok(typeof w.current.tempC === 'number');
  assert.ok(w.current.windDirection);
  assert.ok(typeof w.current.cloudCover === 'number');
  assert.ok(w.fetchedAt);
  assert.ok(typeof w.farmingAdvisory.rainNext48HoursMm === 'number');
  assert.ok(w.farmingAdvisory.sprayingStatus);
  assert.ok(w.farmingAdvisory.irrigationStatus);

  // 4. Crop Recommendation ML prediction (3-5 ranked crops with real ML probabilities + agronomic benchmarks)
  const crop = await fetch(`${BASE}/api/crop/recommend`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ N: 80, P: 48, K: 40, ph: 6.4, temperature: 24, humidity: 82, rainfall: 230, season: 'Kharif', location: 'Mahadevapura' }),
  }).then((r) => r.json());
  assert.equal(crop.primaryRecommendation.crop, 'Rice');
  assert.equal(crop.primaryRecommendation.isBestMatch, true);
  assert.ok(crop.recommendations.length >= 3 && crop.recommendations.length <= 5);
  assert.ok(Array.isArray(crop.sources) && crop.sources.length >= 2);
  assert.ok(Boolean(crop.lastUpdated));
  for (let i = 0; i < crop.recommendations.length; i++) {
    assert.equal(crop.recommendations[i].rank, i + 1);
    assert.ok(typeof crop.recommendations[i].modelProbabilityPercent === 'number');
    assert.ok(typeof crop.recommendations[i].agronomicMatchPercent === 'number');
    assert.ok(crop.recommendations[i].supportingData?.targetN);
  }
  assert.ok(crop.historyId > 0);

  // 5. Yield Prediction ML
  const yld = await fetch(`${BASE}/api/yield/predict`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ crop: 'Rice', landAreaAcres: 2.5, soilType: 'Red Loam', N: 80, P: 48, K: 40, rainfall: 220, temperature: 24, irrigation: 'Irrigated', season: 'Kharif' }),
  }).then((r) => r.json());
  assert.ok(yld.totalEstimatedTonnes > 1);

  // 6. Soil Analysis
  const soil = await fetch(`${BASE}/api/soil/analyze`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ N: 65, P: 40, K: 45, ph: 6.5, soilType: 'Red Loam' }),
  }).then((r) => r.json());
  assert.ok(soil.score >= 80);

  // 7. Cost Estimation
  const cost = await fetch(`${BASE}/api/cost/estimate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ landAreaAcres: 2, seeds: 2000, fertilizers: 3000, pesticides: 1000, labour: 5000, irrigation: 1500, machinery: 2500, transportation: 1000, other: 500, expectedYieldQuintals: 30, expectedSellingPricePerQuintal: 2000 }),
  }).then((r) => r.json());
  assert.equal(cost.totalEstimatedExpenditure, 16500);
  assert.equal(cost.estimatedProfitOrLoss, 43500);

  // 8. Disease Upload: non-farm image -> 422 "Please upload only farm related images."
  const nonFarmForm = new FormData();
  nonFarmForm.append('image', new Blob([makeSolidPng(64, 64, 245, 245, 245)], { type: 'image/png' }), 'screenshot.png');
  const disNonFarm = await fetch(`${BASE}/api/disease/predict`, { method: 'POST', body: nonFarmForm });
  assert.equal(disNonFarm.status, 422);
  const disNonFarmJson = await disNonFarm.json();
  assert.equal(disNonFarmJson.error, 'Please upload only farm related images.');

  // 9. Disease Upload: real PlantVillage leaf sample -> accurate detection
  const hfRow = await fetch('https://datasets-server.huggingface.co/rows?dataset=BrandonFors/Plant-Diseases-PlantVillage-Dataset&config=default&split=train&offset=0&length=1').then((r) => r.json());
  const sampleUrl = hfRow?.rows?.[0]?.row?.image?.src;
  if (sampleUrl) {
    const imgBuf = Buffer.from(await (await fetch(sampleUrl)).arrayBuffer());
    const leafForm = new FormData();
    leafForm.append('image', new Blob([imgBuf], { type: 'image/jpeg' }), 'leaf.jpg');
    const leafRes = await fetch(`${BASE}/api/disease/predict`, { method: 'POST', body: leafForm });
    assert.equal(leafRes.status, 200);
    const leafJson = await leafRes.json();
    assert.equal(leafJson.isFarmImage, true);
    assert.ok(leafJson.crop);
    assert.ok(leafJson.confidencePercent >= 60);
    assert.equal(leafJson.top3.length, 3);
    assert.ok(leafJson.organicTreatment && leafJson.chemicalTreatment && leafJson.prevention);
  }

  // 10. History & Search
  const hist = await fetch(`${BASE}/api/history`).then((r) => r.json());
  assert.ok(hist.length >= 4);
  const search = await fetch(`${BASE}/api/search?q=Wheat`).then((r) => r.json());
  assert.ok(search.crops.length >= 1);

  console.log('All upgraded API integration assertions passed!');
}

runTests().catch((err) => {
  console.error(err);
  process.exit(1);
});
