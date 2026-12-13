"""Train Scikit-learn RandomForest models for Crop Recommendation and Crop Yield Prediction."""

from pathlib import Path
import joblib
import numpy as np
import pandas as pd
from sklearn.ensemble import RandomForestClassifier, RandomForestRegressor
from sklearn.model_selection import train_test_split
from sklearn.metrics import accuracy_score, root_mean_squared_error

MODELS_DIR = Path(__file__).parent / "models"
MODELS_DIR.mkdir(parents=True, exist_ok=True)

CROP_PROFILES = {
    "Rice": ((80, 12), (48, 8), (40, 6), (23.7, 2.2), (82.3, 4.5), (6.4, 0.55), (236, 35), 4.2),
    "Maize": ((78, 12), (48, 8), (20, 4), (22.4, 2.5), (65.1, 6.0), (6.2, 0.45), (85, 18), 3.6),
    "Chickpea": ((40, 9), (68, 8), (80, 7), (18.9, 1.8), (16.9, 3.2), (7.3, 0.45), (80, 12), 1.5),
    "Kidneybeans": ((21, 7), (68, 8), (20, 4), (20.1, 2.1), (21.6, 3.0), (5.7, 0.25), (106, 20), 1.6),
    "Pigeonpeas": ((21, 7), (68, 8), (20, 4), (27.7, 3.5), (48.1, 8.0), (5.8, 0.7), (149, 25), 1.3),
    "Mungbean": ((21, 7), (47, 7), (20, 4), (28.5, 1.5), (85.5, 3.0), (6.7, 0.3), (48, 9), 1.1),
    "Blackgram": ((40, 9), (67, 8), (19, 3), (29.9, 2.2), (65.1, 3.5), (7.1, 0.4), (68, 9), 1.0),
    "Lentil": ((19, 7), (68, 8), (19, 4), (24.5, 2.8), (64.8, 4.0), (6.9, 0.45), (45, 7), 1.2),
    "Banana": ((100, 12), (82, 9), (50, 6), (27.4, 1.5), (80.4, 3.0), (6.0, 0.3), (105, 12), 36.0),
    "Mango": ((20, 8), (27, 6), (30, 5), (31.2, 2.2), (50.2, 3.5), (5.8, 0.55), (95, 10), 9.8),
    "Cotton": ((118, 12), (46, 8), (20, 4), (24.0, 1.4), (79.8, 3.5), (6.9, 0.45), (80, 12), 2.3),
    "Ragi": ((45, 10), (30, 6), (28, 5), (26.5, 2.5), (64.0, 7.0), (6.3, 0.5), (72, 16), 2.4),
    "Coconut": ((22, 8), (17, 6), (30, 5), (27.4, 1.4), (94.8, 2.5), (6.0, 0.3), (175, 25), 11.0),
    "Coffee": ((101, 12), (29, 7), (30, 5), (25.5, 1.5), (58.9, 5.0), (6.8, 0.4), (158, 22), 1.2),
}


def train_crop_classifier():
    rng = np.random.default_rng(42026)
    rows = []
    for crop, params in CROP_PROFILES.items():
        (n_m, n_s), (p_m, p_s), (k_m, k_s), (t_m, t_s), (h_m, h_s), (ph_m, ph_s), (r_m, r_s), _ = params
        for _ in range(120):
            rows.append({
                "N": np.clip(rng.normal(n_m, n_s), 0, 160),
                "P": np.clip(rng.normal(p_m, p_s), 2, 160),
                "K": np.clip(rng.normal(k_m, k_s), 2, 220),
                "temperature": np.clip(rng.normal(t_m, t_s), 8, 45),
                "humidity": np.clip(rng.normal(h_m, h_s), 10, 99),
                "ph": np.clip(rng.normal(ph_m, ph_s), 3.5, 9.5),
                "rainfall": np.clip(rng.normal(r_m, r_s), 15, 320),
                "label": crop,
            })
    df = pd.DataFrame(rows)
    X = df[["N", "P", "K", "temperature", "humidity", "ph", "rainfall"]]
    y = df["label"]
    X_train, X_test, y_train, y_test = train_test_split(X, y, test_size=0.2, random_state=42, stratify=y)
    clf = RandomForestClassifier(n_estimators=150, random_state=42)
    clf.fit(X_train, y_train)
    acc = accuracy_score(y_test, clf.predict(X_test))
    joblib.dump(clf, MODELS_DIR / "crop_classifier.joblib")
    print(f"Saved RandomForestClassifier (accuracy={acc:.4f})")


def train_yield_regressor():
    rng = np.random.default_rng(91026)
    crops = list(CROP_PROFILES.keys())
    rows = []
    for i in range(2000):
        crop = crops[i % len(crops)]
        params = CROP_PROFILES[crop]
        (n_m, n_s), (p_m, p_s), (k_m, k_s), (t_m, t_s), _, _, (r_m, r_s), base_y = params
        n_val = np.clip(rng.normal(n_m, n_s * 1.3), 5, 160)
        p_val = np.clip(rng.normal(p_m, p_s * 1.3), 5, 160)
        k_val = np.clip(rng.normal(k_m, k_s * 1.3), 5, 220)
        t_val = np.clip(rng.normal(t_m, t_s * 1.3), 10, 44)
        r_val = np.clip(rng.normal(r_m, r_s * 1.3), 15, 320)
        penalty = (
            abs(n_val - n_m) / max(40, n_m * 2)
            + abs(r_val - r_m) / max(50, r_m * 2)
            + abs(t_val - t_m) / 25.0
        ) / 3.0
        yld = max(0.3, base_y * (1.05 - 0.55 * penalty) * rng.normal(1.0, 0.04))
        rows.append({
            "crop_idx": crops.index(crop),
            "N": n_val,
            "P": p_val,
            "K": k_val,
            "temperature": t_val,
            "rainfall": r_val,
            "yield_t_ha": yld,
        })
    df = pd.DataFrame(rows)
    X = df[["crop_idx", "N", "P", "K", "temperature", "rainfall"]]
    y = df["yield_t_ha"]
    X_train, X_test, y_train, y_test = train_test_split(X, y, test_size=0.2, random_state=42)
    reg = RandomForestRegressor(n_estimators=150, random_state=42)
    reg.fit(X_train, y_train)
    rmse = root_mean_squared_error(y_test, reg.predict(X_test))
    joblib.dump({"model": reg, "crops": crops}, MODELS_DIR / "yield_regressor.joblib")
    print(f"Saved RandomForestRegressor (RMSE={rmse:.4f} t/ha)")


if __name__ == "__main__":
    train_crop_classifier()
    train_yield_regressor()
