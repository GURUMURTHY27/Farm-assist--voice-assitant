# Farm-Assist AI — Smart Agriculture Web Application

**Tagline:** *Empowering Farmers With Smart Solutions!*

**Live Deployment:** [https://farm-assist-d762.onrender.com/#home](https://farm-assist-d762.onrender.com/#home)

## Features Implemented
- **Page 1 — Welcome & Preferences**: Language selection (English, Kannada, Hindi, Telugu, Tamil, Malayalam), Voice Assistant ON/OFF toggle, `localStorage` persistence, and zero-login onboarding.
- **Page 2 — Main Homepage**: Monochrome professional UI (`#FFFFFF` / `#0A0A0A` with `#16A34A` green status indicators), Hero section, 4 core feature cards with Explore buttons, Pincode location tracking beside AI Crop Adviser & Crop Yield AI, one-week weather forecast on Crop Diseases AI, Advantages, Limitations, Future Scope, Help & FAQ with helpline numbers, Contact & Feedback, and Footer.
- **Module 1 — Weather Prediction**: Sleek MIUI-inspired dynamic full-screen weather interface defaulting to **Bengaluru (°C)** with Sunny, Rainy, Partly Cloudy, Night, and Live Open-Meteo API states, 24-hour strip, 7-day forecast with range bars, AQI pill, and 2-column detail grid + farming advisories.
- **Module 2 — AI Crop Adviser**: Pincode + GPS location tracking, NPK/pH/climate inputs, and trained Gaussian Naive Bayes ML classifier (`server/ml/train.js`) with top-3 recommendations, cultivation guidance, fertilizer tips, database saving, and PDF export.
- **Module 3 — Crop Disease Detection AI**: Leaf photograph upload with preview, 7-day weather context, and real model integration (`DISEASE_MODEL_URL` / `HF_API_TOKEN`). Displays an explicit unavailability message and setup steps when no vision model is connected rather than faking results.
- **Module 4 — Crop Yield Prediction AI**: Trained per-crop Ridge Regression ML model predicting tonnes/ha, quintals/acre, production ranges, influencing factors, and productivity tips with PDF export.
- **Module 5 — Soil Quality Analysis**: ICAR-aligned NPK & pH health scoring, deficiency/excess explanations, and amendment plans.
- **Module 6 — Farming Cost Estimation**: Per-acre input expense breakdown, revenue, and profit/loss estimates with PDF export.
- **Module 7 — Crop Prevention & Pest Management**: Crop-wise disease/pest database, safe IPM guidance, irrigation care, and live weather-driven early warning alerts.
- **Multilingual Voice Assistant**: Browser Web Speech API speech-to-text & text-to-speech in all 6 languages with text fallback and global ON/OFF toggle.

## Running Locally

```bash
npm install
npm run train
npm run dev
```

- Frontend: `http://localhost:5173`
- Backend API: `http://localhost:8000`
- Optional Python FastAPI ML Service (`backend/`):
  ```bash
  cd backend
  pip install -r requirements.txt
  python train_models.py
  uvicorn main:app --port 8001
  ```
