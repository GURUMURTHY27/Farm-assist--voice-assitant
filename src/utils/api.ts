async function requestJson<T>(url: string, options?: RequestInit): Promise<T> {
  const res = await fetch(url, options);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error || `Request failed (${res.status})`) as Error & { payload?: unknown; status?: number };
    err.payload = data;
    err.status = res.status;
    throw err;
  }
  return data as T;
}

function sleepWithAbort(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new DOMException('Aborted', 'AbortError'));
      return;
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      reject(new DOMException('Aborted', 'AbortError'));
    };
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

function sendFormOnce(
  url: string,
  form: FormData,
  signal?: AbortSignal,
  onUploadProgress?: (pct: number) => void
): Promise<{ ok: boolean; status: number; data: any }> {
  if (!onUploadProgress || typeof XMLHttpRequest === 'undefined') {
    return fetch(url, { method: 'POST', body: form, signal }).then(async (res) => ({
      ok: res.ok,
      status: res.status,
      data: await res.json().catch(() => ({})),
    }));
  }
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', url);
    xhr.timeout = 85000;
    const onAbort = () => xhr.abort();
    if (signal) {
      if (signal.aborted) {
        reject(new DOMException('Aborted', 'AbortError'));
        return;
      }
      signal.addEventListener('abort', onAbort, { once: true });
    }
    xhr.upload.onprogress = (evt) => {
      if (evt.lengthComputable && evt.total > 0) {
        onUploadProgress(Math.min(100, Math.round((evt.loaded / evt.total) * 100)));
      }
    };
    xhr.onload = () => {
      signal?.removeEventListener('abort', onAbort);
      onUploadProgress(100);
      let data: any = {};
      try {
        data = xhr.responseText ? JSON.parse(xhr.responseText) : {};
      } catch {
        data = {};
      }
      resolve({ ok: xhr.status >= 200 && xhr.status < 300, status: xhr.status, data });
    };
    xhr.onerror = () => {
      signal?.removeEventListener('abort', onAbort);
      reject(new TypeError('Network connection failed while contacting the AI server.'));
    };
    xhr.ontimeout = () => {
      signal?.removeEventListener('abort', onAbort);
      resolve({
        ok: false,
        status: 504,
        data: { error: 'Request timed out while waiting for AI inference.' },
      });
    };
    xhr.onabort = () => {
      signal?.removeEventListener('abort', onAbort);
      reject(new DOMException('Aborted', 'AbortError'));
    };
    xhr.send(form);
  });
}

export const api = {
  health: () => requestJson<any>('/api/health'),
  lookupPincode: (pincode: string) => requestJson<any>(`/api/location/pincode/${encodeURIComponent(pincode)}`),
  searchLocation: (q: string) => requestJson<any>(`/api/location/search?q=${encodeURIComponent(q)}`),
  getWeather: (params: { lat?: number; lon?: number; name?: string; q?: string }) => {
    const sp = new URLSearchParams();
    if (params.lat !== undefined) sp.set('lat', String(params.lat));
    if (params.lon !== undefined) sp.set('lon', String(params.lon));
    if (params.name) sp.set('name', params.name);
    if (params.q) sp.set('q', params.q);
    return requestJson<any>(`/api/weather?${sp.toString()}`);
  },
  recommendCrop: (body: Record<string, unknown>) =>
    requestJson<any>('/api/crop/recommend', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }),
  predictDisease: async (
    file: File,
    options?: {
      identifyOnly?: boolean;
      selectedCrop?: string;
      signal?: AbortSignal;
      onUploadProgress?: (pct: number) => void;
    }
  ) => {
    const maxAttempts = 3;
    let lastError: any;
    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      const form = new FormData();
      form.append('image', file);
      if (options?.identifyOnly) form.append('identifyOnly', 'true');
      if (options?.selectedCrop) form.append('selectedCrop', options.selectedCrop);
      try {
        const res = await sendFormOnce(
          '/api/disease/predict',
          form,
          options?.signal,
          options?.onUploadProgress
        );
        if (res.ok) return res.data;
        const transient = res.status === 502 || res.status === 503 || res.status === 504;
        if (transient && attempt < maxAttempts) {
          await sleepWithAbort(attempt * 900, options?.signal);
          continue;
        }
        const msg =
          res.data?.error ||
          (transient
            ? `AI service is temporarily busy or warming up (HTTP ${res.status}). Please retry this image.`
            : `Request failed (${res.status})`);
        const err = new Error(msg) as Error & { payload?: unknown; status?: number };
        err.payload = res.data;
        err.status = res.status;
        throw err;
      } catch (err: any) {
        if (err?.name === 'AbortError') throw err;
        lastError = err;
        const isNetwork = !err?.status && (err instanceof TypeError || /fetch|network/i.test(String(err?.message)));
        if (isNetwork && attempt < maxAttempts) {
          await sleepWithAbort(attempt * 900, options?.signal);
          continue;
        }
        if (isNetwork) {
          const netErr = new Error('Network error contacting Farm-Assist AI server. Please check connection and retry.') as Error & {
            payload?: unknown;
            status?: number;
          };
          netErr.payload = err?.payload;
          throw netErr;
        }
        throw err;
      }
    }
    throw lastError;
  },
  predictYield: (body: Record<string, unknown>) =>
    requestJson<any>('/api/yield/predict', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }),
  analyzeSoil: (body: Record<string, unknown>) =>
    requestJson<any>('/api/soil/analyze', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }),
  estimateCost: (body: Record<string, unknown>) =>
    requestJson<any>('/api/cost/estimate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }),
  getPests: (crop?: string) =>
    requestJson<any>(crop ? `/api/pests?crop=${encodeURIComponent(crop)}` : '/api/pests'),
  askAssistant: (body: { question: string; language: string; locationName: string }) =>
    requestJson<any>('/api/assistant/ask', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }),
  getProfile: () => requestJson<any>('/api/profile'),
  updateProfile: (body: Record<string, unknown>) =>
    requestJson<any>('/api/profile', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }),
  getHistory: (savedOnly = false) => requestJson<any[]>(`/api/history?saved=${savedOnly}`),
  toggleSaveHistory: (id: number, saved: boolean) =>
    requestJson<any>(`/api/history/${id}/save`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ saved }),
    }),
  deleteHistory: (id: number) => requestJson<any>(`/api/history/${id}`, { method: 'DELETE' }),
  searchAll: (q: string) => requestJson<any>(`/api/search?q=${encodeURIComponent(q)}`),
  submitFeedback: (body: { name: string; contact: string; category: string; message: string }) =>
    requestJson<any>('/api/feedback', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }),
};
