"""Demand forecasting: predicts plates served and kg of food taken per meal.

Two gradient-boosted models are trained on meal history:
  * plates  -> headcount to expect at the counter
  * kg      -> food actually taken (the quantity the kitchen should cook)
A safety buffer is derived from the validation residuals so the kitchen
rarely runs out while still cooking far less than the rule of thumb.
"""
from datetime import date as Date

import joblib
import numpy as np
import pandas as pd
from sklearn.ensemble import GradientBoostingRegressor
from sklearn.metrics import mean_absolute_error, mean_absolute_percentage_error

from database import DB_PATH, get_conn

MODEL_PATH = DB_PATH.parent / "model.joblib"
MEAL_CODE = {"breakfast": 0, "lunch": 1, "dinner": 2}
PER_PLATE_KG = {"breakfast": 0.28, "lunch": 0.52, "dinner": 0.48}

# Default menus: dish -> share of the meal's weight
MENUS = {
    "breakfast": {"Poha / Upma": 0.45, "Boiled eggs / Sprouts": 0.15, "Bread & butter": 0.20, "Tea / Milk": 0.20},
    "lunch": {"Rice": 0.32, "Chapati": 0.22, "Dal": 0.22, "Sabzi": 0.18, "Salad & curd": 0.06},
    "dinner": {"Chapati": 0.30, "Rice": 0.25, "Dal / Curry": 0.25, "Sabzi": 0.20},
}

FEATURES = [
    "mess_id", "meal_code", "dow", "is_weekend", "month", "enrolled",
    "expected_attendance", "is_holiday", "is_exam", "special_menu",
    "temp_c", "rain", "lag_kg", "lag_plates",
]

CO2E_PER_KG = 2.5    # kg CO2-equivalent per kg food wasted (incl. landfill methane)
CH4_PER_KG = 0.06    # kg methane per kg food waste in landfill
COST_PER_KG = 60.0   # INR cost of raw material + fuel + labour per cooked kg
KG_PER_MEAL = 0.45   # kg of cooked food that makes one donated meal


def load_history() -> pd.DataFrame:
    with get_conn() as c:
        df = pd.read_sql_query("SELECT * FROM meal_history ORDER BY date", c)
    return add_features(df)


def add_features(df: pd.DataFrame) -> pd.DataFrame:
    df = df.copy()
    d = pd.to_datetime(df["date"])
    df["dow"] = d.dt.dayofweek
    df["is_weekend"] = (df["dow"] >= 5).astype(int)
    df["month"] = d.dt.month
    df["meal_code"] = df["meal"].map(MEAL_CODE)
    df = df.sort_values(["mess_id", "meal", "date"])
    grp = df.groupby(["mess_id", "meal"])
    df["lag_kg"] = grp["served_kg"].transform(lambda s: s.shift(1).rolling(7, min_periods=1).mean())
    df["lag_plates"] = grp["served"].transform(lambda s: s.shift(1).rolling(7, min_periods=1).mean())
    df[["lag_kg", "lag_plates"]] = df[["lag_kg", "lag_plates"]].bfill()
    return df.sort_values(["date", "mess_id", "meal_code"]).reset_index(drop=True)


def _gbr():
    return GradientBoostingRegressor(n_estimators=350, max_depth=4, learning_rate=0.05,
                                     subsample=0.9, random_state=7)


def train() -> dict:
    df = load_history()
    dates = sorted(df["date"].unique())
    cutoff = dates[int(len(dates) * 0.8)]
    tr, va = df[df["date"] < cutoff], df[df["date"] >= cutoff]

    m_kg, m_pl = _gbr(), _gbr()
    m_kg.fit(tr[FEATURES], tr["served_kg"])
    m_pl.fit(tr[FEATURES], tr["served"])

    pred_kg = m_kg.predict(va[FEATURES])
    rel_err = (va["served_kg"].values - pred_kg) / np.maximum(pred_kg, 1)
    buffer = float(np.clip(np.quantile(rel_err, 0.85), 0.03, 0.12))

    baseline = va["enrolled"] * 0.80 * va["meal"].map(PER_PLATE_KG)
    metrics = {
        "mae_kg": round(float(mean_absolute_error(va["served_kg"], pred_kg)), 2),
        "mape": round(float(mean_absolute_percentage_error(va["served_kg"], pred_kg)) * 100, 2),
        "baseline_mape": round(float(mean_absolute_percentage_error(va["served_kg"], baseline)) * 100, 2),
        "mae_plates": round(float(mean_absolute_error(va["served"], m_pl.predict(va[FEATURES]))), 1),
        "safety_buffer_pct": round(buffer * 100, 1),
        "train_rows": int(len(tr)), "validation_rows": int(len(va)),
        "feature_importance": sorted(
            ({"feature": f, "importance": round(float(i), 4)} for f, i in zip(FEATURES, m_kg.feature_importances_)),
            key=lambda x: -x["importance"],
        ),
    }

    # Refit on all data for serving
    m_kg.fit(df[FEATURES], df["served_kg"])
    m_pl.fit(df[FEATURES], df["served"])
    joblib.dump({"kg": m_kg, "plates": m_pl, "buffer": buffer, "metrics": metrics}, MODEL_PATH)
    return metrics


_cache = {}


def get_model():
    if "m" not in _cache:
        if not MODEL_PATH.exists():
            train()
        _cache["m"] = joblib.load(MODEL_PATH)
    return _cache["m"]


def reload():
    _cache.pop("m", None)


def _recent_lags(conn, mess_id, meal, day):
    r = conn.execute(
        """SELECT AVG(served_kg), AVG(served) FROM (
             SELECT served_kg, served FROM meal_history
             WHERE mess_id=? AND meal=? AND date<? ORDER BY date DESC LIMIT 7)""",
        (mess_id, meal, day),
    ).fetchone()
    return r[0] or 0.0, r[1] or 0.0


def forecast(mess_id: int, meal: str, day: str, expected_attendance: int | None = None,
             is_holiday=0, is_exam=0, special_menu=0, temp_c=30.0, rain=0) -> dict:
    bundle = get_model()
    with get_conn() as c:
        mess = c.execute("SELECT * FROM messes WHERE id=?", (mess_id,)).fetchone()
        if mess is None:
            raise ValueError("Unknown mess")
        lag_kg, lag_pl = _recent_lags(c, mess_id, meal, day)
        weekend = int(Date.fromisoformat(day).weekday() >= 5)
        similar = c.execute(
            """SELECT AVG(expected_attendance) FROM (
                 SELECT expected_attendance FROM meal_history
                 WHERE mess_id=? AND meal=? AND is_holiday=? AND is_exam=?
                   AND (CAST(strftime('%w', date) AS INT) IN (0, 6))=? AND date<?
                 ORDER BY date DESC LIMIT 8)""",
            (mess_id, meal, is_holiday, is_exam, weekend, day),
        ).fetchone()[0]
        rsvp = c.execute(
            "SELECT SUM(attending=0), SUM(attending=1) FROM rsvps WHERE date=? AND mess_id=? AND meal=?",
            (day, mess_id, meal),
        ).fetchone()

    skips = rsvp[0] or 0
    if expected_attendance is None:
        # No scan data yet: use similar past days, minus students who opted out in the app
        expected_attendance = max(0, int(similar or lag_pl) - skips)

    d = Date.fromisoformat(day)
    row = pd.DataFrame([{
        "mess_id": mess_id, "meal_code": MEAL_CODE[meal], "dow": d.weekday(),
        "is_weekend": int(d.weekday() >= 5), "month": d.month, "enrolled": mess["enrolled"],
        "expected_attendance": expected_attendance, "is_holiday": is_holiday, "is_exam": is_exam,
        "special_menu": special_menu, "temp_c": temp_c, "rain": rain,
        "lag_kg": lag_kg, "lag_plates": lag_pl,
    }])[FEATURES]

    kg = float(bundle["kg"].predict(row)[0])
    plates = int(round(bundle["plates"].predict(row)[0]))
    buffer = bundle["buffer"]
    recommended = kg * (1 + buffer)
    traditional = mess["enrolled"] * 0.80 * PER_PLATE_KG[meal]
    saved = max(0.0, traditional - recommended)

    return {
        "mess": mess["name"], "mess_id": mess_id, "meal": meal, "date": day,
        "expected_attendance": expected_attendance, "app_opt_outs": skips,
        "predicted_plates": plates, "predicted_kg": round(kg, 1),
        "safety_buffer_pct": round(buffer * 100, 1),
        "recommended_kg": round(recommended, 1),
        "traditional_kg": round(traditional, 1),
        "kg_saved": round(saved, 1),
        # On busy days the rule of thumb under-cooks; the forecast flags it early
        "shortage_risk_kg": round(max(0.0, kg - traditional), 1),
        "cost_saved_inr": round(saved * COST_PER_KG),
        "co2e_avoided_kg": round(saved * CO2E_PER_KG, 1),
        "prep_plan": [
            {"dish": dish, "kg": round(recommended * share, 1)}
            for dish, share in MENUS[meal].items()
        ],
    }


if __name__ == "__main__":
    import json
    print(json.dumps(train(), indent=2))
