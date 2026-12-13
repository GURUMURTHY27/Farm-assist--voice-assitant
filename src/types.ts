export type LanguageCode = 'en' | 'kn' | 'hi' | 'te' | 'ta' | 'ml';

export type PageId =
  | 'home'
  | 'weather'
  | 'crop-adviser'
  | 'crop-disease'
  | 'crop-yield'
  | 'soil-analysis'
  | 'cost-estimation'
  | 'pest-management'
  | 'voice-assistant'
  | 'search'
  | 'profile'
  | 'history'
  | 'settings'
  | 'about';

export interface UserPreferences {
  hasCompletedWelcome: boolean;
  language: LanguageCode;
  voiceEnabled: boolean;
  tempUnit: 'C' | 'F';
}

export interface LocationInfo {
  pincode?: string;
  area: string;
  district?: string;
  state?: string;
  fullLabel: string;
  latitude: number;
  longitude: number;
}

export interface WeatherForecast {
  source?: 'google_weather' | 'open_meteo';
  sourceLabel?: string;
  fallbackNote?: string | null;
  cached?: boolean;
  locationName: string;
  latitude: number;
  longitude: number;
  timezone: string;
  fetchedAt: string;
  current: {
    tempC: number;
    feelsLikeC: number;
    humidity: number;
    windKmh: number;
    windDirection?: string;
    windDirectionDegrees?: number | null;
    cloudCover?: number;
    pressureHpa: number;
    precipitationMm: number;
    rainProbToday: number;
    uvIndex: number;
    highC: number;
    lowC: number;
    sunrise: string;
    sunset: string;
    isDay: boolean;
    condition: string;
    state: 'sunny' | 'rainy' | 'cloudy' | 'night';
    icon: string;
    aqi: number | null;
    aqiCategory: string;
  };
  hourly: Array<{
    time: string;
    hourLabel: string;
    tempC: number;
    rainProb: number;
    rainMm?: number;
    condition: string;
    icon: string;
  }>;
  daily: Array<{
    date: string;
    dayName: string;
    tempMaxC: number;
    tempMinC: number;
    rainProb: number;
    rainMm: number;
    uvMax: number;
    windMaxKmh: number;
    sunrise: string;
    sunset: string;
    condition: string;
    icon: string;
  }>;
  farmingAdvisory: {
    rainNext48HoursMm?: number;
    rainNext48HoursMaxProb?: number;
    sprayingStatus?: { suitable: boolean; label: string; reason: string };
    irrigationStatus?: { suitable: boolean; label: string; reason: string };
    warnings: string[];
    suggestions: string[];
  };
}

export interface FarmerProfile {
  id: number;
  name: string;
  phone: string;
  village: string;
  district: string;
  state: string;
  pincode: string;
  land_area_acres: number;
  soil_type: string;
  preferred_crops: string[];
  language: LanguageCode;
  voice_enabled: boolean;
}

export interface PredictionRecord {
  id: number;
  module: string;
  title: string;
  location: string;
  input: Record<string, unknown>;
  result: Record<string, unknown>;
  is_saved: boolean;
  created_at: string;
}
