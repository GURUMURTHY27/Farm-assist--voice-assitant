-- PostgreSQL / Supabase schema for Farm-Assist AI

CREATE TABLE IF NOT EXISTS farmer_profile (
  id INTEGER PRIMARY KEY DEFAULT 1,
  name TEXT NOT NULL DEFAULT 'Farmer',
  phone TEXT DEFAULT '',
  village TEXT DEFAULT 'Mahadevapura',
  district TEXT DEFAULT 'Bengaluru Urban',
  state TEXT DEFAULT 'Karnataka',
  pincode TEXT DEFAULT '560048',
  land_area_acres NUMERIC(10, 2) DEFAULT 2.5,
  soil_type TEXT DEFAULT 'Red Loam',
  preferred_crops JSONB DEFAULT '["Rice","Ragi","Tomato"]'::jsonb,
  language TEXT DEFAULT 'en',
  voice_enabled BOOLEAN DEFAULT TRUE,
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

INSERT INTO farmer_profile (id) VALUES (1) ON CONFLICT (id) DO NOTHING;

CREATE TABLE IF NOT EXISTS prediction_history (
  id BIGSERIAL PRIMARY KEY,
  module TEXT NOT NULL,
  title TEXT NOT NULL,
  location TEXT DEFAULT '',
  input_json JSONB NOT NULL,
  result_json JSONB NOT NULL,
  is_saved BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_prediction_history_module ON prediction_history(module);
CREATE INDEX IF NOT EXISTS idx_prediction_history_saved ON prediction_history(is_saved);

CREATE TABLE IF NOT EXISTS feedback_messages (
  id BIGSERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  contact TEXT DEFAULT '',
  category TEXT DEFAULT 'General',
  message TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);
