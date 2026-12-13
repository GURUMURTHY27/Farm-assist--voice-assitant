import React, { useState } from 'react';
import { MapPin, Navigation, ExternalLink, Loader2 } from 'lucide-react';
import { LocationInfo, LanguageCode } from '../types';
import { api } from '../utils/api';
import { t } from '../i18n/translations';

interface PincodeTrackerProps {
  language: LanguageCode;
  location: LocationInfo;
  onLocationResolved: (loc: LocationInfo) => void;
  compact?: boolean;
}

export const PincodeTracker: React.FC<PincodeTrackerProps> = ({
  language,
  location,
  onLocationResolved,
  compact = false,
}) => {
  const [pincode, setPincode] = useState(location.pincode || '560048');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleTrack = async (e?: React.FormEvent) => {
    e?.preventDefault();
    setError('');
    const clean = pincode.trim();
    if (!/^\d{6}$/.test(clean)) {
      setError(t(language, 'pincodeInvalidError'));
      return;
    }
    setLoading(true);
    try {
      const data = await api.lookupPincode(clean);
      onLocationResolved({
        pincode: data.pincode,
        area: data.area,
        district: data.district,
        state: data.state,
        fullLabel: data.fullLabel,
        latitude: data.latitude ?? 12.9901,
        longitude: data.longitude ?? 77.7119,
      });
    } catch (err: any) {
      setError(err.message || t(language, 'pincodeLookupError'));
    } finally {
      setLoading(false);
    }
  };

  const handleGps = () => {
    if (!navigator.geolocation) {
      setError(t(language, 'geoUnsupported'));
      return;
    }
    setError('');
    setLoading(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const lat = pos.coords.latitude;
        const lon = pos.coords.longitude;
        onLocationResolved({
          area: t(language, 'gpsLocationLabel'),
          fullLabel: `${t(language, 'gpsLocationLabel')} (${lat.toFixed(4)}, ${lon.toFixed(4)})`,
          latitude: lat,
          longitude: lon,
        });
        setLoading(false);
      },
      (geoErr) => {
        setError(geoErr.message || t(language, 'geoDenied'));
        setLoading(false);
      },
      { timeout: 8000 }
    );
  };

  const mapsUrl = `https://www.google.com/maps?q=${location.latitude},${location.longitude}`;

  return (
    <div className={compact ? 'space-y-2' : 'rounded-xl border border-neutral-200 bg-neutral-50/70 p-3.5 space-y-2.5'}>
      <form onSubmit={handleTrack} className="flex flex-wrap items-center gap-2">
        <div className="relative flex-1 min-w-[165px]">
          <MapPin className="w-3.5 h-3.5 text-neutral-500 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            inputMode="numeric"
            maxLength={6}
            value={pincode}
            onChange={(e) => setPincode(e.target.value.replace(/\D/g, ''))}
            placeholder={t(language, 'pincodePlaceholder')}
            className="w-full rounded-lg border border-neutral-300 bg-white pl-8 pr-3 py-1.5 text-xs sm:text-sm text-neutral-900 focus:outline-none focus:ring-2 focus:ring-neutral-950"
          />
        </div>
        <button
          type="submit"
          disabled={loading}
          className="inline-flex items-center gap-1.5 rounded-lg bg-neutral-950 hover:bg-neutral-800 disabled:opacity-60 text-white text-xs font-medium px-3 py-1.5 transition cursor-pointer"
        >
          {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <MapPin className="w-3.5 h-3.5" />}
          <span>{t(language, 'trackLocation')}</span>
        </button>
        {!compact && (
          <button
            type="button"
            onClick={handleGps}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-300 bg-white hover:bg-neutral-100 text-neutral-800 text-xs font-medium px-3 py-1.5 transition cursor-pointer"
          >
            <Navigation className="w-3.5 h-3.5" />
            <span>{t(language, 'useGps')}</span>
          </button>
        )}
      </form>

      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-1.5">
          <span className="inline-block w-2 h-2 rounded-full bg-green-600" aria-hidden="true" />
          <span className="font-medium text-neutral-900">{location.fullLabel}</span>
          {location.pincode && (
            <span className="text-neutral-500">({location.pincode})</span>
          )}
        </div>
        <a
          href={mapsUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 text-neutral-600 hover:text-neutral-950 underline-offset-2 hover:underline"
        >
          <span>{t(language, 'googleMaps')}</span>
          <ExternalLink className="w-3 h-3" />
        </a>
      </div>

      {error && <p className="text-xs text-red-600">{error}</p>}
    </div>
  );
};
