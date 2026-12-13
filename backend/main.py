"""Farm-Assist Python FastAPI Backend (Scikit-learn + TensorFlow/PyTorch Hook + PostgreSQL/Supabase)."""

import io
import os
from pathlib import Path
import joblib
import numpy as np
from dotenv import load_dotenv
from fastapi import FastAPI, File, Form, Header, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from PIL import Image, ImageOps
from pydantic import BaseModel, Field

load_dotenv()

app = FastAPI(title="Farm-Assist Python AI Service", version="1.0.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

MODELS_DIR = Path(__file__).parent / "models"
CROP_MODEL_PATH = MODELS_DIR / "crop_classifier.joblib"
YIELD_MODEL_PATH = MODELS_DIR / "yield_regressor.joblib"
DISEASE_MODEL_PATH = MODELS_DIR / "plant_disease_model.h5"

_CROP_CLF = None
_YIELD_BUNDLE = None
_DISEASE_MODEL = None
_API_KEY = os.getenv("DISEASE_MODEL_API_KEY", "").strip()


def _get_crop_model():
    global _CROP_CLF
    if _CROP_CLF is None:
        if not CROP_MODEL_PATH.exists():
            raise HTTPException(status_code=503, detail="Run train_models.py first to generate crop_classifier.joblib.")
        _CROP_CLF = joblib.load(CROP_MODEL_PATH)
    return _CROP_CLF


def _get_yield_bundle():
    global _YIELD_BUNDLE
    if _YIELD_BUNDLE is None:
        if not YIELD_MODEL_PATH.exists():
            raise HTTPException(status_code=503, detail="Run train_models.py first to generate yield_regressor.joblib.")
        _YIELD_BUNDLE = joblib.load(YIELD_MODEL_PATH)
    return _YIELD_BUNDLE


def _get_disease_model():
    global _DISEASE_MODEL
    if _DISEASE_MODEL is None:
        if not DISEASE_MODEL_PATH.exists():
            raise HTTPException(
                status_code=503,
                detail="Trained TensorFlow/PyTorch disease model (models/plant_disease_model.h5) is not installed.",
            )
        import tensorflow as tf  # type: ignore
        _DISEASE_MODEL = tf.keras.models.load_model(DISEASE_MODEL_PATH)
    return _DISEASE_MODEL


class CropRecommendRequest(BaseModel):
    N: float = Field(..., ge=0, le=300)
    P: float = Field(..., ge=0, le=300)
    K: float = Field(..., ge=0, le=400)
    temperature: float = Field(..., ge=-5, le=55)
    humidity: float = Field(..., ge=0, le=100)
    ph: float = Field(..., ge=2.0, le=11.0)
    rainfall: float = Field(..., ge=0, le=2000)


class YieldPredictRequest(BaseModel):
    crop: str
    landAreaAcres: float = Field(..., gt=0)
    N: float = Field(..., ge=0)
    P: float = Field(..., ge=0)
    K: float = Field(..., ge=0)
    temperature: float
    rainfall: float


@app.get("/health")
def health():
    return {
        "status": "ok",
        "crop_model_ready": CROP_MODEL_PATH.exists(),
        "yield_model_ready": YIELD_MODEL_PATH.exists(),
        "disease_model_ready": DISEASE_MODEL_PATH.exists(),
    }


@app.post("/crop/recommend")
def recommend_crop(req: CropRecommendRequest):
    clf = _get_crop_model()
    X = np.array([[req.N, req.P, req.K, req.temperature, req.humidity, req.ph, req.rainfall]])
    probs = clf.predict_proba(X)[0]
    classes = clf.classes_
    ranked = sorted(zip(classes, probs), key=lambda pair: pair[1], reverse=True)[:3]
    return {
        "recommendations": [
            {"crop": c, "suitabilityPercent": round(float(p) * 100, 1)} for c, p in ranked
        ]
    }


@app.post("/yield/predict")
def predict_yield(req: YieldPredictRequest):
    bundle = _get_yield_bundle()
    reg = bundle["model"]
    crops = bundle["crops"]
    if req.crop not in crops:
        raise HTTPException(status_code=400, detail=f"Unsupported crop '{req.crop}'. Supported: {crops}")
    X = np.array([[crops.index(req.crop), req.N, req.P, req.K, req.temperature, req.rainfall]])
    t_per_ha = float(reg.predict(X)[0])
    total_tonnes = round(t_per_ha * req.landAreaAcres * 0.404686, 2)
    return {
        "crop": req.crop,
        "estimatedYieldTonnesPerHa": round(t_per_ha, 2),
        "totalEstimatedTonnes": total_tonnes,
    }


@app.post("/predict")
async def predict_disease(
    file: UploadFile = File(...),
    identifyOnly: str | None = Form(default=None),
    selectedCrop: str | None = Form(default=None),
    authorization: str | None = Header(default=None),
):
    if _API_KEY and authorization != f"Bearer {_API_KEY}":
        raise HTTPException(status_code=401, detail="Unauthorized external AI request.")
    model = _get_disease_model()
    content = await file.read()
    img = ImageOps.exif_transpose(Image.open(io.BytesIO(content))).convert("RGB").resize((224, 224))
    arr = np.expand_dims(np.asarray(img, dtype=np.float32) / 255.0, axis=0)
    preds = model.predict(arr, verbose=0)[0]
    idx = int(np.argmax(preds))
    return {
        "label": f"Class_{idx}",
        "confidence": float(preds[idx]),
        "identifyOnly": identifyOnly == "true",
        "selectedCrop": selectedCrop,
    }
