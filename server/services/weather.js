/**
 * Live Weather & Geocoding Service
 * Primary: Google Maps Platform Weather API + Google Geocoding API
 * Secondary Fallback: Open-Meteo Forecast/AQI + India Post + Nominatim
 */

const WEATHER_CACHE_TTL_MS = 15 * 60 * 1000; // 15 minutes
const weatherCache = new Map();

const WMO_LABELS = {
  0: { label: 'Sunny', state: 'sunny', icon: 'sun' },
  1: { label: 'Mostly Clear', state: 'sunny', icon: 'sun' },
  2: { label: 'Partly Cloudy', state: 'cloudy', icon: 'partly-cloudy' },
  3: { label: 'Overcast', state: 'cloudy', icon: 'cloud' },
  45: { label: 'Foggy', state: 'cloudy', icon: 'fog' },
  48: { label: 'Depositing Rime Fog', state: 'cloudy', icon: 'fog' },
  51: { label: 'Light Drizzle', state: 'rainy', icon: 'drizzle' },
  53: { label: 'Moderate Drizzle', state: 'rainy', icon: 'drizzle' },
  55: { label: 'Dense Drizzle', state: 'rainy', icon: 'rain' },
  61: { label: 'Light Rain', state: 'rainy', icon: 'rain' },
  63: { label: 'Moderate Rain', state: 'rainy', icon: 'rain' },
  65: { label: 'Heavy Rain', state: 'rainy', icon: 'heavy-rain' },
  80: { label: 'Rain Showers', state: 'rainy', icon: 'rain' },
  81: { label: 'Moderate Showers', state: 'rainy', icon: 'rain' },
  82: { label: 'Heavy Showers', state: 'rainy', icon: 'heavy-rain' },
  95: { label: 'Thunderstorm', state: 'rainy', icon: 'storm' },
  96: { label: 'Thunderstorm & Hail', state: 'rainy', icon: 'storm' },
  99: { label: 'Severe Thunderstorm', state: 'rainy', icon: 'storm' },
};

export function degreesToCardinal(deg) {
  if (deg === null || deg === undefined || Number.isNaN(Number(deg))) return 'N/A';
  const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  return dirs[Math.round(((Number(deg) % 360) + 360) % 360 / 45) % 8];
}

export function mapWmoCode(code, isDay = 1) {
  const base = WMO_LABELS[code] || { label: 'Partly Cloudy', state: 'cloudy', icon: 'partly-cloudy' };
  if (!isDay && base.state === 'sunny') return { label: 'Clear Night', state: 'night', icon: 'moon' };
  if (!isDay && base.state === 'cloudy') return { label: base.label, state: 'night', icon: 'cloud-night' };
  return base;
}

function mapGoogleCondition(type = '', isDay = true) {
  const t = String(type).toUpperCase();
  if (t.includes('THUNDER') || t.includes('STORM')) return { state: 'rainy', icon: 'storm' };
  if (t.includes('HEAVY_RAIN') || t.includes('DOWNPOUR')) return { state: 'rainy', icon: 'heavy-rain' };
  if (t.includes('RAIN') || t.includes('SHOWERS') || t.includes('DRIZZLE')) return { state: 'rainy', icon: 'rain' };
  if (t.includes('CLOUD') || t.includes('OVERCAST') || t.includes('FOG') || t.includes('MIST')) {
    return { state: isDay ? 'cloudy' : 'night', icon: isDay ? 'partly-cloudy' : 'cloud-night' };
  }
  return { state: isDay ? 'sunny' : 'night', icon: isDay ? 'sun' : 'moon' };
}

function getGoogleApiKey() {
  return process.env.GOOGLE_WEATHER_API_KEY?.trim() || process.env.GOOGLE_MAPS_API_KEY?.trim() || '';
}

function formatTimeInZone(isoStr, timeZone) {
  if (!isoStr) return '--:--';
  try {
    return new Intl.DateTimeFormat('en-GB', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
      timeZone: timeZone || 'Asia/Kolkata',
    }).format(new Date(isoStr));
  } catch {
    return String(isoStr).slice(11, 16) || '--:--';
  }
}

async function googleGeocode(query, apiKey) {
  const res = await fetch(
    `https://maps.googleapis.com/maps/api/geocode/json?address=${encodeURIComponent(query)}&key=${encodeURIComponent(apiKey)}`,
    { signal: AbortSignal.timeout(7000) }
  );
  if (!res.ok) return null;
  const data = await res.json();
  const hit = data?.results?.[0];
  if (!hit) return null;
  const comps = hit.address_components || [];
  const getComp = (type) => comps.find((c) => c.types?.includes(type))?.long_name || '';
  const area = getComp('sublocality_level_1') || getComp('sublocality') || getComp('locality') || hit.formatted_address.split(',')[0];
  const district = getComp('administrative_area_level_2') || getComp('locality') || '';
  const state = getComp('administrative_area_level_1') || '';
  return {
    area,
    district,
    state,
    fullLabel: hit.formatted_address,
    latitude: hit.geometry.location.lat,
    longitude: hit.geometry.location.lng,
    source: 'google_geocoding',
  };
}

export async function reverseGeocode(lat, lon) {
  const apiKey = getGoogleApiKey();
  if (apiKey) {
    try {
      const res = await fetch(
        `https://maps.googleapis.com/maps/api/geocode/json?latlng=${lat},${lon}&key=${encodeURIComponent(apiKey)}`,
        { signal: AbortSignal.timeout(6000) }
      );
      if (res.ok) {
        const data = await res.json();
        const hit = data?.results?.[0];
        if (hit) {
          const comps = hit.address_components || [];
          const area = comps.find((c) => c.types?.includes('sublocality_level_1') || c.types?.includes('locality'))?.long_name;
          return {
            area: area || hit.formatted_address.split(',')[0],
            fullLabel: hit.formatted_address,
            latitude: Number(lat),
            longitude: Number(lon),
          };
        }
      }
    } catch {
      // fallback below
    }
  }

  try {
    const res = await fetch(
      `https://nominatim.openstreetmap.org/reverse?lat=${lat}&lon=${lon}&format=json`,
      { headers: { 'User-Agent': 'FarmAssistAI/1.0 (smart-agriculture)' }, signal: AbortSignal.timeout(6000) }
    );
    if (res.ok) {
      const data = await res.json();
      const addr = data?.address || {};
      const area = addr.suburb || addr.village || addr.town || addr.city || 'Current Location';
      const city = addr.city || addr.state_district || addr.state || '';
      return {
        area,
        district: addr.state_district || '',
        state: addr.state || '',
        fullLabel: [area, city, addr.state].filter(Boolean).slice(0, 3).join(', '),
        latitude: Number(lat),
        longitude: Number(lon),
      };
    }
  } catch {
    // fallback below
  }

  return {
    area: 'GPS Location',
    fullLabel: `GPS (${Number(lat).toFixed(4)}, ${Number(lon).toFixed(4)})`,
    latitude: Number(lat),
    longitude: Number(lon),
  };
}

export async function lookupPincode(pincode) {
  const clean = String(pincode || '').trim();
  if (!/^\d{6}$/.test(clean)) {
    throw new Error('Please enter a valid 6-digit Indian pincode.');
  }

  const apiKey = getGoogleApiKey();
  if (apiKey) {
    const gGeo = await googleGeocode(`${clean}, India`, apiKey).catch(() => null);
    if (gGeo) {
      return { pincode: clean, ...gGeo };
    }
  }

  let areaName = null;
  let district = null;
  let state = null;

  try {
    const postRes = await fetch(`https://api.postalpincode.in/pincode/${clean}`, {
      signal: AbortSignal.timeout(7000),
    });
    if (postRes.ok) {
      const postData = await postRes.json();
      const first = postData?.[0]?.PostOffice?.[0];
      if (first) {
        areaName = first.Name;
        district = first.District;
        state = first.State;
      }
    }
  } catch {
    // Fallback to Nominatim below
  }

  let lat = null;
  let lon = null;
  let displayName = null;
  try {
    const nomRes = await fetch(
      `https://nominatim.openstreetmap.org/search?postalcode=${encodeURIComponent(clean)}&country=India&format=json&limit=1`,
      {
        headers: { 'User-Agent': 'FarmAssistAI/1.0 (smart-agriculture)' },
        signal: AbortSignal.timeout(7000),
      }
    );
    if (nomRes.ok) {
      const nomData = await nomRes.json();
      if (nomData?.[0]) {
        lat = Number(nomData[0].lat);
        lon = Number(nomData[0].lon);
        displayName = nomData[0].display_name;
      }
    }
  } catch {
    // Fallback via Open-Meteo geocoding with area/district name
  }

  if ((lat === null || lon === null) && (district || areaName)) {
    const query = areaName || district;
    const geoRes = await fetch(
      `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(query)}&count=1&language=en&format=json`,
      { signal: AbortSignal.timeout(7000) }
    );
    if (geoRes.ok) {
      const geoData = await geoRes.json();
      if (geoData?.results?.[0]) {
        lat = geoData.results[0].latitude;
        lon = geoData.results[0].longitude;
      }
    }
  }

  if (!areaName && !displayName) {
    throw new Error(`Could not resolve pincode ${clean}. Check the pincode and try again.`);
  }

  const friendlyArea = clean === '560048' ? 'Mahadevapura' : areaName || clean;
  const cityLabel = district || state || 'India';
  const fullLabel = `${friendlyArea}, ${cityLabel}${state && cityLabel !== state ? `, ${state}` : ''}`;

  return {
    pincode: clean,
    area: friendlyArea,
    postOffice: areaName,
    district: district || '',
    state: state || '',
    fullLabel,
    displayName: displayName || fullLabel,
    latitude: lat,
    longitude: lon,
  };
}

export async function geocodeCity(query) {
  const clean = String(query || '').trim();
  if (!clean) throw new Error('Location name is required.');

  if (/^\d{6}$/.test(clean)) {
    return lookupPincode(clean);
  }

  const apiKey = getGoogleApiKey();
  if (apiKey) {
    const gGeo = await googleGeocode(clean, apiKey).catch(() => null);
    if (gGeo) return gGeo;
  }

  const res = await fetch(
    `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(clean)}&count=5&language=en&format=json`,
    { signal: AbortSignal.timeout(7000) }
  );
  if (!res.ok) throw new Error('Location lookup service failed.');
  const data = await res.json();
  const hit = data?.results?.[0];
  if (!hit) {
    throw new Error(`Location "${clean}" not found.`);
  }
  return {
    area: hit.name,
    district: hit.admin2 || hit.admin1 || '',
    state: hit.admin1 || '',
    country: hit.country || '',
    fullLabel: [hit.name, hit.admin1, hit.country].filter(Boolean).join(', '),
    latitude: hit.latitude,
    longitude: hit.longitude,
  };
}

function computeFarmingAdvisory({ current, hourly48, daily }) {
  const warnings = [];
  const suggestions = [];
  const today = daily[0] || { rainMm: 0, rainProb: 0, tempMaxC: current.tempC, tempMinC: current.tempC };

  // Next 48 hours real rain calculation
  const next48RainMm = Number(
    (hourly48?.length ? hourly48.reduce((s, h) => s + (h.rainMm || 0), 0) : (daily[0]?.rainMm || 0) + (daily[1]?.rainMm || 0)).toFixed(1)
  );
  const next48MaxProb = Math.max(
    ...(hourly48?.length ? hourly48.map((h) => h.rainProb || 0) : [daily[0]?.rainProb || 0, daily[1]?.rainProb || 0])
  );

  // Rule-based warnings
  if (next48RainMm >= 20 || next48MaxProb >= 70) {
    warnings.push(
      `Rain expected in next 48 hours (~${next48RainMm} mm, up to ${next48MaxProb}% probability): clear field drainage and hold fertilizer/pesticide application.`
    );
  }
  if (current.tempC >= 36 || today.tempMaxC >= 37) {
    warnings.push(
      `Heat stress alert (${today.tempMaxC}°C max): irrigate early morning or evening and apply organic mulch to protect soil moisture.`
    );
  }
  if (current.tempC <= 10 || today.tempMinC <= 8) {
    warnings.push(
      `Cold stress alert (${today.tempMinC}°C min): protect tender seedlings with mulching or light evening irrigation.`
    );
  }
  if (current.windKmh >= 20) {
    warnings.push(
      `High wind speed warning (${current.windKmh} km/h ${current.windDirection || ''}): avoid foliar spraying today to prevent spray drift.`
    );
  }

  // Rule-based Irrigation & Spraying day suitability
  const sprayingGood = current.windKmh < 18 && next48MaxProb < 50 && (today.rainMm ?? 0) < 2;
  const irrigationGood = next48RainMm < 8 && next48MaxProb < 60;

  const sprayingStatus = sprayingGood
    ? { suitable: true, label: 'Good Day for Spraying', reason: `Low wind (${current.windKmh} km/h) and low near-term rain risk (${next48MaxProb}%).` }
    : {
        suitable: false,
        label: 'Poor Day for Spraying',
        reason:
          current.windKmh >= 18
            ? `Wind speed (${current.windKmh} km/h) increases drift risk.`
            : `Rain risk (${next48MaxProb}% in next 48h) can wash off foliar spray.`,
      };

  const irrigationStatus = irrigationGood
    ? { suitable: true, label: 'Good Day for Irrigation', reason: `Dry 48-hour outlook (~${next48RainMm} mm rain expected). Schedule early-morning or evening watering.` }
    : { suitable: false, label: 'Delay Irrigation', reason: `Significant rain expected in next 48h (~${next48RainMm} mm, ${next48MaxProb}% prob).` };

  if (sprayingGood) suggestions.push(sprayingStatus.reason);
  if (current.humidity >= 80) {
    suggestions.push(`High humidity (${current.humidity}%): inspect lower leaves for fungal blight or mildew.`);
  }
  const weekRainTotal = daily.reduce((s, d) => s + (d.rainMm || 0), 0);
  suggestions.push(
    `7-day cumulative rainfall forecast: ~${weekRainTotal.toFixed(1)} mm. Next 48h peak rain probability: ${next48MaxProb}%.`
  );

  return {
    rainNext48HoursMm: next48RainMm,
    rainNext48HoursMaxProb: next48MaxProb,
    sprayingStatus,
    irrigationStatus,
    warnings,
    suggestions,
  };
}

async function fetchGoogleWeather(lat, lon, locationName, apiKey) {
  const base = 'https://weather.googleapis.com/v1';
  const coords = `location.latitude=${lat}&location.longitude=${lon}&key=${encodeURIComponent(apiKey)}`;

  const [curRes, hrRes, dayRes, aqiRes] = await Promise.all([
    fetch(`${base}/currentConditions:lookup?${coords}&unitsSystem=METRIC`, { signal: AbortSignal.timeout(9000) }),
    fetch(`${base}/forecast/hours:lookup?${coords}&hours=48&unitsSystem=METRIC`, { signal: AbortSignal.timeout(9000) }),
    fetch(`${base}/forecast/days:lookup?${coords}&days=7&unitsSystem=METRIC`, { signal: AbortSignal.timeout(9000) }),
    fetch(`https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${lat}&longitude=${lon}&current=us_aqi`, {
      signal: AbortSignal.timeout(6000),
    }).catch(() => null),
  ]);

  if (!curRes.ok || !hrRes.ok || !dayRes.ok) {
    const errText = await curRes.text().catch(() => '');
    throw new Error(`Google Weather API HTTP ${curRes.status}: ${errText.slice(0, 180)}`);
  }

  const [cur, hrData, dayData] = await Promise.all([curRes.json(), hrRes.json(), dayRes.json()]);
  let aqi = null;
  if (aqiRes && aqiRes.ok) {
    const aj = await aqiRes.json();
    aqi = aj?.current?.us_aqi ?? null;
  }

  const timeZone = cur.timeZone?.id || 'Asia/Kolkata';
  const isDay = cur.isDaytime !== false;
  const gCond = mapGoogleCondition(cur.weatherCondition?.type, isDay);

  const hourlyAll = (hrData.forecastHours || []).map((h, idx) => {
    const hCond = mapGoogleCondition(h.weatherCondition?.type, h.isDaytime !== false);
    return {
      time: h.interval?.startTime || '',
      hourLabel: idx === 0 ? 'Now' : formatTimeInZone(h.interval?.startTime, timeZone),
      tempC: Math.round(h.temperature?.degrees ?? 0),
      rainProb: Math.round(h.precipitation?.probability?.percent ?? 0),
      rainMm: Number((h.precipitation?.qpf?.quantity ?? 0).toFixed(1)),
      condition: h.weatherCondition?.description?.text || 'Clear',
      icon: hCond.icon,
    };
  });

  const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const daily = (dayData.forecastDays || []).slice(0, 7).map((d, i) => {
    const dateIso = d.interval?.startTime || '';
    const dt = new Date(dateIso);
    const dayCond = mapGoogleCondition(d.daytimeForecast?.weatherCondition?.type, true);
    const sunrise = formatTimeInZone(d.sunEvents?.sunriseTime, timeZone);
    const sunset = formatTimeInZone(d.sunEvents?.sunsetTime, timeZone);
    return {
      date: dateIso.slice(0, 10),
      dayName: i === 0 ? 'Today' : dayNames[dt.getDay()],
      tempMaxC: Math.round(d.maxTemperature?.degrees ?? 0),
      tempMinC: Math.round(d.minTemperature?.degrees ?? 0),
      rainProb: Math.round(d.daytimeForecast?.precipitation?.probability?.percent ?? 0),
      rainMm: Number((d.daytimeForecast?.precipitation?.qpf?.quantity ?? 0).toFixed(1)),
      uvMax: Number((d.daytimeForecast?.uvIndex ?? 0).toFixed(1)),
      windMaxKmh: Math.round(d.daytimeForecast?.wind?.speed?.value ?? 0),
      sunrise,
      sunset,
      condition: d.daytimeForecast?.weatherCondition?.description?.text || 'Clear',
      icon: dayCond.icon,
    };
  });

  const today = daily[0] || {};
  const windDeg = cur.wind?.direction?.degrees ?? null;
  const windDir = cur.wind?.direction?.cardinal || degreesToCardinal(windDeg);
  const current = {
    tempC: Math.round(cur.temperature?.degrees ?? 0),
    feelsLikeC: Math.round(cur.feelsLikeTemperature?.degrees ?? cur.temperature?.degrees ?? 0),
    humidity: Math.round(cur.relativeHumidity ?? 0),
    windKmh: Math.round(cur.wind?.speed?.value ?? 0),
    windDirection: windDir,
    windDirectionDegrees: windDeg,
    cloudCover: Math.round(cur.cloudCover ?? 0),
    pressureHpa: Math.round(cur.airPressure?.meanSeaLevelMillibars ?? 1013),
    precipitationMm: Number((cur.precipitation?.qpf?.quantity ?? 0).toFixed(1)),
    rainProbToday: Math.round(cur.precipitation?.probability?.percent ?? today.rainProb ?? 0),
    uvIndex: Number((cur.uvIndex ?? today.uvMax ?? 0).toFixed(1)),
    highC: today.tempMaxC ?? Math.round(cur.temperature?.degrees ?? 0),
    lowC: today.tempMinC ?? Math.round(cur.temperature?.degrees ?? 0),
    sunrise: today.sunrise || '06:15',
    sunset: today.sunset || '18:10',
    isDay,
    condition: cur.weatherCondition?.description?.text || 'Clear',
    state: gCond.state,
    icon: gCond.icon,
    aqi,
    aqiCategory: aqi === null ? 'Unavailable' : aqi <= 50 ? 'Good' : aqi <= 100 ? 'Moderate' : aqi <= 150 ? 'Sensitive' : 'Poor',
  };

  return {
    source: 'google_weather',
    sourceLabel: 'Google Maps Platform Weather API',
    fallbackNote: null,
    cached: false,
    locationName,
    latitude: lat,
    longitude: lon,
    timezone: timeZone,
    fetchedAt: new Date().toISOString(),
    current,
    hourly: hourlyAll.slice(0, 24),
    daily,
    farmingAdvisory: computeFarmingAdvisory({ current, hourly48: hourlyAll.slice(0, 48), daily }),
  };
}

async function fetchOpenMeteoWeather(lat, lon, locationName, fallbackReason = null) {
  const weatherUrl =
    `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}` +
    `&current=temperature_2m,relative_humidity_2m,apparent_temperature,is_day,precipitation,rain,weather_code,cloud_cover,surface_pressure,wind_speed_10m,wind_direction_10m` +
    `&hourly=temperature_2m,precipitation_probability,precipitation,weather_code,is_day` +
    `&daily=weather_code,temperature_2m_max,temperature_2m_min,sunrise,sunset,uv_index_max,precipitation_sum,precipitation_probability_max,wind_speed_10m_max` +
    `&timezone=auto&forecast_days=7`;

  const aqiUrl = `https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${lat}&longitude=${lon}&current=us_aqi,pm2_5`;

  const [wRes, aqiRes] = await Promise.all([
    fetch(weatherUrl, { signal: AbortSignal.timeout(9000) }),
    fetch(aqiUrl, { signal: AbortSignal.timeout(9000) }).catch(() => null),
  ]);

  if (!wRes.ok) {
    throw new Error(`Weather API error (${wRes.status}). Please try again.`);
  }

  const w = await wRes.json();
  let aqi = null;
  if (aqiRes && aqiRes.ok) {
    const aqiJson = await aqiRes.json();
    aqi = aqiJson?.current?.us_aqi ?? null;
  }

  const cur = w.current;
  const condition = mapWmoCode(cur.weather_code, cur.is_day);

  const currentTimeStr = cur.time?.slice(0, 13);
  let startIdx = w.hourly.time.findIndex((t) => t.startsWith(currentTimeStr));
  if (startIdx < 0) startIdx = 0;

  const hourly48 = w.hourly.time.slice(startIdx, startIdx + 48).map((time, offset) => {
    const idx = startIdx + offset;
    const cond = mapWmoCode(w.hourly.weather_code[idx], w.hourly.is_day[idx]);
    return {
      time,
      hourLabel: offset === 0 ? 'Now' : time.slice(11, 16),
      tempC: Math.round(w.hourly.temperature_2m[idx]),
      rainProb: w.hourly.precipitation_probability[idx] ?? 0,
      rainMm: Number((w.hourly.precipitation?.[idx] ?? 0).toFixed(1)),
      condition: cond.label,
      icon: cond.icon,
    };
  });

  const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const daily = w.daily.time.map((dateStr, i) => {
    const d = new Date(`${dateStr}T00:00:00`);
    const cond = mapWmoCode(w.daily.weather_code[i], 1);
    return {
      date: dateStr,
      dayName: i === 0 ? 'Today' : dayNames[d.getDay()],
      tempMaxC: Math.round(w.daily.temperature_2m_max[i]),
      tempMinC: Math.round(w.daily.temperature_2m_min[i]),
      rainProb: w.daily.precipitation_probability_max[i] ?? 0,
      rainMm: Number((w.daily.precipitation_sum[i] ?? 0).toFixed(1)),
      uvMax: Number((w.daily.uv_index_max[i] ?? 0).toFixed(1)),
      windMaxKmh: Math.round(w.daily.wind_speed_10m_max[i] ?? 0),
      sunrise: w.daily.sunrise[i]?.slice(11, 16) || '06:15',
      sunset: w.daily.sunset[i]?.slice(11, 16) || '18:10',
      condition: cond.label,
      icon: cond.icon,
    };
  });

  const today = daily[0];
  const aqiCategory =
    aqi === null
      ? 'Unavailable'
      : aqi <= 50
      ? 'Good'
      : aqi <= 100
      ? 'Moderate'
      : aqi <= 150
      ? 'Sensitive'
      : 'Poor';

  const current = {
    tempC: Math.round(cur.temperature_2m),
    feelsLikeC: Math.round(cur.apparent_temperature),
    humidity: Math.round(cur.relative_humidity_2m),
    windKmh: Math.round(cur.wind_speed_10m),
    windDirection: degreesToCardinal(cur.wind_direction_10m),
    windDirectionDegrees: cur.wind_direction_10m ?? null,
    cloudCover: Math.round(cur.cloud_cover ?? 0),
    pressureHpa: Math.round(cur.surface_pressure),
    precipitationMm: Number((cur.precipitation ?? 0).toFixed(1)),
    rainProbToday: today.rainProb,
    uvIndex: today.uvMax,
    highC: today.tempMaxC,
    lowC: today.tempMinC,
    sunrise: today.sunrise,
    sunset: today.sunset,
    isDay: Boolean(cur.is_day),
    condition: condition.label,
    state: condition.state,
    icon: condition.icon,
    aqi,
    aqiCategory,
  };

  return {
    source: 'open_meteo',
    sourceLabel: 'Open-Meteo Weather API (Fallback)',
    fallbackNote:
      fallbackReason ||
      'Showing secondary Open-Meteo weather data (configure GOOGLE_MAPS_API_KEY in .env for Google Weather API).',
    cached: false,
    locationName,
    latitude: lat,
    longitude: lon,
    timezone: w.timezone,
    fetchedAt: new Date().toISOString(),
    current,
    hourly: hourly48.slice(0, 24),
    daily,
    farmingAdvisory: computeFarmingAdvisory({ current, hourly48, daily }),
  };
}

export async function fetchWeatherForecast({ lat = 12.9901, lon = 77.7119, locationName = 'Mahadevapura, Bengaluru', forceRefresh = false }) {
  const cacheKey = `${Number(lat).toFixed(3)},${Number(lon).toFixed(3)}`;
  const cached = weatherCache.get(cacheKey);
  if (!forceRefresh && cached && Date.now() - cached.ts < WEATHER_CACHE_TTL_MS) {
    return { ...cached.data, locationName: locationName || cached.data.locationName, cached: true };
  }

  const googleKey = getGoogleApiKey();
  let result = null;
  let fallbackReason = null;

  if (googleKey) {
    try {
      result = await fetchGoogleWeather(lat, lon, locationName, googleKey);
    } catch (err) {
      fallbackReason = `Google Weather API unavailable (${err.message}); using Open-Meteo fallback.`;
    }
  }

  if (!result) {
    try {
      result = await fetchOpenMeteoWeather(lat, lon, locationName, fallbackReason);
    } catch (omErr) {
      const omReason = fallbackReason
        ? `${fallbackReason} Open-Meteo error (${omErr.message}); using MET Norway fallback.`
        : `Open-Meteo unavailable (${omErr.message}); using MET Norway fallback.`;
      try {
        result = await fetchMetNoWeather(lat, lon, locationName, omReason);
      } catch (metErr) {
        if (cached) {
          return {
            ...cached.data,
            locationName: locationName || cached.data.locationName,
            cached: true,
            fallbackNote: `Showing cached weather (${metErr.message}).`,
          };
        }
        throw omErr;
      }
    }
  }

  weatherCache.set(cacheKey, { ts: Date.now(), data: result });
  return result;
}

function mapMetSymbol(symbol = '') {
  const s = symbol.toLowerCase();
  if (s.includes('thunder')) return { label: 'Thunderstorm', state: 'rainy', icon: 'storm' };
  if (s.includes('heavyrain')) return { label: 'Heavy Rain', state: 'rainy', icon: 'heavy-rain' };
  if (s.includes('rain') || s.includes('sleet')) return { label: 'Rain', state: 'rainy', icon: 'rain' };
  if (s.includes('cloudy') || s.includes('fog')) return { label: 'Cloudy', state: 'cloudy', icon: 'cloud' };
  if (s.includes('partlycloudy') || s.includes('fair')) return { label: 'Partly Cloudy', state: 'cloudy', icon: 'partly-cloudy' };
  if (s.includes('night')) return { label: 'Clear Night', state: 'night', icon: 'moon' };
  return { label: 'Sunny', state: 'sunny', icon: 'sun' };
}

async function fetchMetNoWeather(lat, lon, locationName, fallbackReason = null) {
  const url = `https://api.met.no/weatherapi/locationforecast/2.0/compact?lat=${Number(lat).toFixed(4)}&lon=${Number(lon).toFixed(4)}`;
  const res = await fetch(url, {
    headers: { 'User-Agent': 'FarmAssistAI/1.0 (https://farm-assist-d762.onrender.com)' },
    signal: AbortSignal.timeout(9000),
  });
  if (!res.ok) {
    throw new Error(`MET Norway API error (${res.status}).`);
  }
  const json = await res.json();
  const series = json?.properties?.timeseries;
  if (!Array.isArray(series) || series.length === 0) {
    throw new Error('MET Norway returned empty timeseries.');
  }

  const first = series[0];
  const det = first.data?.instant?.details || {};
  const next1 = first.data?.next_1_hours || first.data?.next_6_hours || {};
  const sym = next1.summary?.symbol_code || 'clearsky_day';
  const cond = mapMetSymbol(sym);

  const hourly48 = series.slice(0, 48).map((item, idx) => {
    const idet = item.data?.instant?.details || {};
    const inext = item.data?.next_1_hours || item.data?.next_6_hours || {};
    const icond = mapMetSymbol(inext.summary?.symbol_code || sym);
    const rainMm = Number((inext.details?.precipitation_amount ?? 0).toFixed(1));
    return {
      time: item.time,
      hourLabel: idx === 0 ? 'Now' : item.time.slice(11, 16),
      tempC: Math.round(idet.air_temperature ?? 26),
      rainProb: rainMm > 0 ? Math.min(95, Math.max(35, Math.round(rainMm * 25))) : 10,
      rainMm,
      condition: icond.label,
      icon: icond.icon,
    };
  });

  const dayMap = new Map();
  for (const item of series) {
    const dateStr = item.time.slice(0, 10);
    if (!dayMap.has(dateStr)) dayMap.set(dateStr, []);
    dayMap.get(dateStr).push(item);
  }
  const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const daily = Array.from(dayMap.entries())
    .slice(0, 7)
    .map(([dateStr, items], idx) => {
      const temps = items.map((x) => x.data?.instant?.details?.air_temperature).filter((v) => typeof v === 'number');
      const winds = items.map((x) => (x.data?.instant?.details?.wind_speed ?? 0) * 3.6);
      const rainSum = items.reduce((s, x) => s + (x.data?.next_1_hours?.details?.precipitation_amount ?? 0), 0);
      const midItem = items[Math.floor(items.length / 2)] || items[0];
      const dcond = mapMetSymbol(
        (midItem.data?.next_6_hours || midItem.data?.next_1_hours)?.summary?.symbol_code || sym
      );
      const d = new Date(`${dateStr}T00:00:00Z`);
      return {
        date: dateStr,
        dayName: idx === 0 ? 'Today' : dayNames[d.getUTCDay()],
        tempMaxC: Math.round(temps.length ? Math.max(...temps) : 30),
        tempMinC: Math.round(temps.length ? Math.min(...temps) : 20),
        rainProb: rainSum > 0.2 ? Math.min(95, Math.max(35, Math.round(rainSum * 15))) : 10,
        rainMm: Number(rainSum.toFixed(1)),
        uvMax: 6.0,
        windMaxKmh: Math.round(winds.length ? Math.max(...winds) : 12),
        sunrise: '06:15',
        sunset: '18:10',
        condition: dcond.label,
        icon: dcond.icon,
      };
    });

  const today = daily[0] || { tempMaxC: 30, tempMinC: 20, rainProb: 10, uvMax: 6, sunrise: '06:15', sunset: '18:10' };
  const tempC = Math.round(det.air_temperature ?? 26);
  const current = {
    tempC,
    feelsLikeC: tempC,
    humidity: Math.round(det.relative_humidity ?? 65),
    windKmh: Math.round((det.wind_speed ?? 3) * 3.6),
    windDirection: degreesToCardinal(det.wind_from_direction),
    windDirectionDegrees: det.wind_from_direction ?? null,
    cloudCover: Math.round(det.cloud_area_fraction ?? 30),
    pressureHpa: Math.round(det.air_pressure_at_sea_level ?? 1013),
    precipitationMm: Number((next1.details?.precipitation_amount ?? 0).toFixed(1)),
    rainProbToday: today.rainProb,
    uvIndex: today.uvMax,
    highC: today.tempMaxC,
    lowC: today.tempMinC,
    sunrise: today.sunrise,
    sunset: today.sunset,
    isDay: !sym.includes('night'),
    condition: cond.label,
    state: cond.state,
    icon: cond.icon,
    aqi: null,
    aqiCategory: 'Unavailable',
  };

  return {
    source: 'met_no',
    sourceLabel: 'MET Norway Weather API (Fallback)',
    fallbackNote: fallbackReason || 'Showing MET Norway weather forecast.',
    cached: false,
    locationName,
    latitude: lat,
    longitude: lon,
    timezone: 'UTC',
    fetchedAt: new Date().toISOString(),
    current,
    hourly: hourly48.slice(0, 24),
    daily,
    farmingAdvisory: computeFarmingAdvisory({ current, hourly48, daily }),
  };
}
