import { deflateSync } from 'node:zlib';
import { analyzeLeafImage } from './services/diseaseDetector.js';

function makeSolidPng(w, h, r, g, b, stripe = false) {
  const raw = Buffer.alloc(h * (1 + w * 3));
  for (let y = 0; y < h; y++) {
    const off = y * (1 + w * 3);
    raw[off] = 0;
    for (let x = 0; x < w; x++) {
      const dark = stripe && (y % 12 < 3 || x % 24 < 2);
      raw[off + 1 + x * 3] = dark ? 30 : r;
      raw[off + 2 + x * 3] = dark ? 30 : g;
      raw[off + 3 + x * 3] = dark ? 35 : b;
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

async function fetchDatasetSamples(dataset, offset, length) {
  const url = `https://datasets-server.huggingface.co/rows?dataset=${encodeURIComponent(dataset)}&config=default&split=train&offset=${offset}&length=${length}`;
  for (let attempt = 0; attempt < 4; attempt++) {
    const res = await fetch(url);
    if (res.status === 429) {
      await new Promise((r) => setTimeout(r, 2500 * (attempt + 1)));
      continue;
    }
    if (!res.ok) throw new Error(`Dataset ${dataset} HTTP ${res.status}`);
    return res.json();
  }
  throw new Error(`Dataset ${dataset} rate-limited (429)`);
}

async function gatherTestSet() {
  const tests = [];

  // 10 Rice images (Blast, Brownspot, Healthy) across 3 spaced offsets
  const riceNames = ['Bacterialblight', 'Blast', 'Brownspot', 'Healthy', 'Tungro'];
  for (const off of [2000, 3500, 5600]) {
    const r = await fetchDatasetSamples('sharmin3/Rice-Leaf-Disease', off, 10);
    for (const rowWrap of r.rows || []) {
      const lbl = riceNames[rowWrap.row.label];
      if (['Blast', 'Brownspot', 'Healthy'].includes(lbl) && tests.filter((t) => t.gtCrop === 'Rice').length < 10) {
        tests.push({ gtCrop: 'Rice', gtDisease: lbl, url: rowWrap.row.image.src });
      }
    }
  }

  // 5 Wheat images (field wheat dataset)
  const wData = await fetchDatasetSamples('Project-AgML/wheat_disease_detection', 0, 5);
  for (const rowWrap of wData.rows || []) {
    tests.push({ gtCrop: 'Wheat', gtDisease: 'Wheat', url: rowWrap.row.image.src });
  }

  // PlantVillage: Corn (10), Tomato (5), Potato (5), Apple (5) using verified offsets
  const pvSample = await fetchDatasetSamples('BrandonFors/Plant-Diseases-PlantVillage-Dataset', 0, 10);
  const pvNames = pvSample.features[1].type.names;
  const probeChunks = [
    pvSample,
    await fetchDatasetSamples('BrandonFors/Plant-Diseases-PlantVillage-Dataset', 5500, 8),
    await fetchDatasetSamples('BrandonFors/Plant-Diseases-PlantVillage-Dataset', 7000, 8),
    await fetchDatasetSamples('BrandonFors/Plant-Diseases-PlantVillage-Dataset', 21000, 8),
    await fetchDatasetSamples('BrandonFors/Plant-Diseases-PlantVillage-Dataset', 33000, 8),
  ];

  const targets = { Corn: 10, Tomato: 5, Potato: 5, Apple: 5 };
  const counts = { Corn: 0, Tomato: 0, Potato: 0, Apple: 0 };

  for (const chunk of probeChunks) {
    for (const rowWrap of chunk.rows || []) {
      const rawName = pvNames[rowWrap.row.label] || '';
      const crop = rawName.startsWith('Corn')
        ? 'Corn'
        : rawName.startsWith('Tomato')
        ? 'Tomato'
        : rawName.startsWith('Potato')
        ? 'Potato'
        : rawName.startsWith('Apple')
        ? 'Apple'
        : null;
      if (crop && counts[crop] < targets[crop]) {
        counts[crop]++;
        tests.push({ gtCrop: crop, gtDisease: rawName, url: rowWrap.row.image.src });
      }
    }
  }

  // 5 Non-farm images
  tests.push({ gtCrop: 'Non-Farm', gtDisease: 'White Screenshot', buf: makeSolidPng(96, 96, 245, 245, 245, false) });
  tests.push({ gtCrop: 'Non-Farm', gtDisease: 'Text Document Grid', buf: makeSolidPng(120, 120, 240, 240, 240, true) });
  tests.push({ gtCrop: 'Non-Farm', gtDisease: 'Dark UI Screen', buf: makeSolidPng(96, 96, 25, 28, 36, true) });
  tests.push({ gtCrop: 'Non-Farm', gtDisease: 'Blue Banner', buf: makeSolidPng(96, 96, 30, 90, 210, false) });
  tests.push({ gtCrop: 'Non-Farm', gtDisease: 'Grey Card', buf: makeSolidPng(96, 96, 160, 160, 165, true) });

  return tests;
}

async function runBenchmark() {
  console.log('Gathering 45 test images (10 Rice, 10 Corn, 5 Tomato, 5 Potato, 5 Wheat, 5 Apple, 5 Non-Farm)...');
  const tests = await gatherTestSet();
  console.log('Collected counts:', tests.reduce((m, t) => ((m[t.gtCrop] = (m[t.gtCrop] || 0) + 1), m), {}));

  const crops = ['Rice', 'Corn', 'Tomato', 'Potato', 'Wheat', 'Apple', 'Non-Farm'];
  const predLabels = [...crops, 'Other/Uncertain'];
  const matrix = Object.fromEntries(crops.map((c) => [c, Object.fromEntries(predLabels.map((p) => [p, 0]))]));

  let riceAsCorn = 0;
  const origLog = console.log;
  // Silence per-request debug logs during batch benchmark for clean matrix output
  console.log = () => {};

  for (let i = 0; i < tests.length; i++) {
    const t = tests[i];
    const buf = t.buf || Buffer.from(await (await fetch(t.url)).arrayBuffer());
    const mime = t.buf ? 'image/png' : 'image/jpeg';
    const res = await analyzeLeafImage(buf, mime);

    let predCrop = 'Other/Uncertain';
    if (!res.isFarmImage) predCrop = 'Non-Farm';
    else if (res.crop && crops.includes(res.crop)) predCrop = res.crop;

    if (t.gtCrop === 'Rice' && predCrop === 'Corn') riceAsCorn++;
    matrix[t.gtCrop][predCrop] = (matrix[t.gtCrop][predCrop] || 0) + 1;
    origLog(`[${i + 1}/${tests.length}] GT=${t.gtCrop} (${t.gtDisease}) -> Pred=${predCrop} | Disease=${res.disease || res.error || res.message} (${res.confidencePercent ?? res.cropConfidencePercent ?? ''}%)`);
  }

  console.log = origLog;
  console.log('\n=== CROP CONFUSION MATRIX ===');
  console.table(matrix);

  console.log('\n=== PER-CROP METRICS ===');
  let totalCorrect = 0;
  for (const c of crops) {
    const tp = matrix[c][c];
    const fn = Object.values(matrix[c]).reduce((a, b) => a + b, 0) - tp;
    const fp = crops.reduce((sum, gt) => (gt === c ? sum : sum + (matrix[gt][c] || 0)), 0);
    const prec = tp + fp > 0 ? tp / (tp + fp) : 0;
    const rec = tp + fn > 0 ? tp / (tp + fn) : 0;
    const f1 = prec + rec > 0 ? (2 * prec * rec) / (prec + rec) : 0;
    totalCorrect += tp;
    console.log(
      `${c.padEnd(10)} | Support=${tp + fn} | Precision=${(prec * 100).toFixed(1)}% | Recall=${(rec * 100).toFixed(1)}% | F1=${(f1 * 100).toFixed(1)}%`
    );
  }
  console.log(`\nOverall Accuracy: ${((totalCorrect / tests.length) * 100).toFixed(1)}% (${totalCorrect}/${tests.length})`);
  console.log(`Rice misclassified as Corn: ${riceAsCorn}`);
}

runBenchmark().catch((e) => {
  console.error(e);
  process.exit(1);
});
