"""FastAPI server: REST API + static dashboard / mobile app.

Run from the project root:  python -m uvicorn main:app --app-dir backend --reload
"""
import asyncio
import math
import os
from contextlib import asynccontextmanager
from datetime import date, datetime, timedelta
from pathlib import Path
from typing import Literal, Optional

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

import model
import simulator
from database import get_conn, init_db, rows
from seed import CAMPUS, seed

FRONTEND = Path(__file__).resolve().parent.parent / "frontend"
Meal = Literal["breakfast", "lunch", "dinner"]


@asynccontextmanager
async def lifespan(app: FastAPI):
    init_db()
    if seed():
        model.train()
    model.get_model()
    task = None
    if os.getenv("SIMULATE_BINS", "1") == "1":
        task = asyncio.create_task(simulator.run())
    yield
    if task:
        task.cancel()


app = FastAPI(title="AnnaSetu - Smart Food Waste Management", lifespan=lifespan)
app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_methods=["*"], allow_headers=["*"])


# ---------------------------------------------------------------- schemas
class ForecastIn(BaseModel):
    mess_id: int
    meal: Meal
    date: str = Field(default_factory=lambda: date.today().isoformat())
    expected_attendance: Optional[int] = None
    is_holiday: int = 0
    is_exam: int = 0
    special_menu: int = 0
    temp_c: float = 30.0
    rain: int = 0


class ReadingIn(BaseModel):
    bin_id: str
    weight_kg: float


class SurplusIn(BaseModel):
    mess_id: int
    item: str
    kg: float = Field(gt=0)
    cooked: int = 1
    hours_safe: float = 4.0


class DispatchIn(BaseModel):
    ngo_id: int


class RsvpIn(BaseModel):
    student_id: str
    mess_id: int
    meal: Meal
    date: str
    attending: bool


class MealLogIn(BaseModel):
    date: str
    mess_id: int
    meal: Meal
    expected_attendance: int
    served: int
    prepared_kg: float
    served_kg: float
    plate_waste_kg: float
    is_holiday: int = 0
    is_exam: int = 0
    special_menu: int = 0
    temp_c: float = 30.0
    rain: int = 0


# ---------------------------------------------------------------- helpers
def haversine(a, b):
    lat1, lon1, lat2, lon2 = map(math.radians, (*a, *b))
    h = math.sin((lat2 - lat1) / 2) ** 2 + math.cos(lat1) * math.cos(lat2) * math.sin((lon2 - lon1) / 2) ** 2
    return 6371 * 2 * math.asin(math.sqrt(h))


def impact(kg):
    return {
        "kg": round(kg, 1),
        "cost_inr": round(kg * model.COST_PER_KG),
        "co2e_kg": round(kg * model.CO2E_PER_KG, 1),
        "methane_kg": round(kg * model.CH4_PER_KG, 1),
        "meals": int(kg / model.KG_PER_MEAL),
    }


# ---------------------------------------------------------------- core data
@app.get("/api/messes")
def messes():
    with get_conn() as c:
        return rows(c, "SELECT * FROM messes")


@app.get("/api/overview")
def overview():
    with get_conn() as c:
        per = rows(c, """
            SELECT used_ai, COUNT(DISTINCT date) days, SUM(prepared_kg) prepared, SUM(wasted_kg) wasted,
                   SUM(served) plates, SUM(prepared_kg - served_kg) leftover, SUM(served_kg - consumed_kg) plate
            FROM meal_history GROUP BY used_ai""")
        donated = c.execute("SELECT COALESCE(SUM(kg),0) FROM surplus WHERE status!='open'").fetchone()[0]
        open_surplus = c.execute("SELECT COALESCE(SUM(kg),0) FROM surplus WHERE status='open'").fetchone()[0]
        today_bins = c.execute("""
            SELECT COALESCE(SUM(delta_kg),0) FROM bin_readings
            WHERE delta_kg > 0 AND ts >= ?""", (date.today().isoformat(),)).fetchone()[0]

    by = {r["used_ai"]: r for r in per}
    before, after = by.get(0), by.get(1)
    out = {"donated": impact(donated), "open_surplus_kg": round(open_surplus, 1),
           "bins_today_kg": round(today_bins, 1), "metrics": model.get_model()["metrics"]}
    if before and after:
        wpd_before = before["wasted"] / before["days"]
        wpd_after = after["wasted"] / after["days"]
        out.update({
            "waste_per_day_before": round(wpd_before, 1),
            "waste_per_day_after": round(wpd_after, 1),
            "waste_pct_before": round(before["wasted"] / before["prepared"] * 100, 1),
            "waste_pct_after": round(after["wasted"] / after["prepared"] * 100, 1),
            "waste_per_plate_g_before": round(before["wasted"] / before["plates"] * 1000),
            "waste_per_plate_g_after": round(after["wasted"] / after["plates"] * 1000),
            "reduction_pct": round((1 - wpd_after / wpd_before) * 100, 1),
            "pilot_days": after["days"],
            "pilot_saved": impact((wpd_before - wpd_after) * after["days"]),
            "yearly_projection": impact((wpd_before - wpd_after) * 365),
            "breakdown_after": {"kitchen_leftover": round(after["leftover"], 1), "plate": round(after["plate"], 1)},
        })
    return out


@app.get("/api/trend")
def trend(days: int = 90, mess_id: Optional[int] = None):
    since = (date.today() - timedelta(days=days)).isoformat()
    q = """SELECT date, SUM(prepared_kg) prepared, SUM(consumed_kg) consumed, SUM(wasted_kg) wasted,
                  SUM(served) plates, MAX(used_ai) used_ai
           FROM meal_history WHERE date >= ? {} GROUP BY date ORDER BY date"""
    with get_conn() as c:
        if mess_id:
            return rows(c, q.format("AND mess_id=?"), (since, mess_id))
        return rows(c, q.format(""), (since,))


@app.get("/api/breakdown")
def breakdown(days: int = 30):
    since = (date.today() - timedelta(days=days)).isoformat()
    with get_conn() as c:
        return {
            "by_meal": rows(c, """SELECT meal, ROUND(SUM(wasted_kg),1) wasted, ROUND(SUM(prepared_kg),1) prepared
                                  FROM meal_history WHERE date>=? GROUP BY meal""", (since,)),
            "by_mess": rows(c, """SELECT m.name, ROUND(SUM(h.wasted_kg),1) wasted, ROUND(SUM(h.prepared_kg),1) prepared
                                  FROM meal_history h JOIN messes m ON m.id=h.mess_id
                                  WHERE date>=? GROUP BY m.name""", (since,)),
            "by_dow": rows(c, """SELECT CAST(strftime('%w', date) AS INT) dow, ROUND(AVG(wasted_kg),1) wasted
                                 FROM meal_history WHERE date>=? GROUP BY dow ORDER BY dow""", (since,)),
        }


@app.post("/api/meals/log")
def log_meal(m: MealLogIn):
    """Closes the loop: actual outcome of a meal becomes new training data."""
    consumed = m.served_kg - m.plate_waste_kg
    with get_conn() as c:
        enrolled = c.execute("SELECT enrolled FROM messes WHERE id=?", (m.mess_id,)).fetchone()
        if not enrolled:
            raise HTTPException(404, "Unknown mess")
        c.execute("""INSERT INTO meal_history (date, mess_id, meal, enrolled, expected_attendance, is_holiday,
                     is_exam, special_menu, temp_c, rain, served, prepared_kg, served_kg, consumed_kg, wasted_kg, used_ai)
                     VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,1)""",
                  (m.date, m.mess_id, m.meal, enrolled[0], m.expected_attendance, m.is_holiday, m.is_exam,
                   m.special_menu, m.temp_c, m.rain, m.served, m.prepared_kg, m.served_kg, consumed,
                   m.prepared_kg - consumed))
    return {"ok": True, "wasted_kg": round(m.prepared_kg - consumed, 2)}


# ---------------------------------------------------------------- AI forecasting
@app.post("/api/forecast")
def do_forecast(f: ForecastIn):
    try:
        args = f.model_dump()
        args["day"] = args.pop("date")
        return model.forecast(**args)
    except ValueError as e:
        raise HTTPException(404, str(e))


@app.get("/api/forecast/week")
def week(mess_id: int = 1):
    today = date.today()
    out = []
    for i in range(7):
        d = (today + timedelta(days=i)).isoformat()
        for meal in model.MEAL_CODE:
            r = model.forecast(mess_id, meal, d)
            out.append({k: r[k] for k in ("date", "meal", "predicted_plates", "recommended_kg", "traditional_kg", "kg_saved", "shortage_risk_kg")})
    return out


@app.get("/api/forecast/today")
def today_plan():
    d = date.today().isoformat()
    with get_conn() as c:
        ids = [r[0] for r in c.execute("SELECT id FROM messes").fetchall()]
    out = []
    for mid in ids:
        for meal in model.MEAL_CODE:
            r = model.forecast(mid, meal, d)
            out.append({k: r[k] for k in ("mess", "mess_id", "meal", "predicted_plates", "recommended_kg",
                                          "traditional_kg", "kg_saved", "shortage_risk_kg")})
    return out


@app.get("/api/model/metrics")
def metrics():
    return model.get_model()["metrics"]


@app.post("/api/model/retrain")
def retrain():
    m = model.train()
    model.reload()
    return m


# ---------------------------------------------------------------- IoT bins
@app.post("/api/iot/reading")
def iot_reading(r: ReadingIn):
    with get_conn() as c:
        if not c.execute("SELECT 1 FROM bins WHERE id=?", (r.bin_id,)).fetchone():
            raise HTTPException(404, "Unknown bin")
        return simulator.record_reading(c, r.bin_id, r.weight_kg)


@app.get("/api/bins")
def bins():
    with get_conn() as c:
        data = rows(c, """
            SELECT b.id, b.category, b.capacity_kg, m.name mess, b.mess_id,
                   (SELECT weight_kg FROM bin_readings r WHERE r.bin_id=b.id ORDER BY id DESC LIMIT 1) weight_kg,
                   (SELECT ts FROM bin_readings r WHERE r.bin_id=b.id ORDER BY id DESC LIMIT 1) ts
            FROM bins b JOIN messes m ON m.id=b.mess_id ORDER BY b.mess_id, b.category""")
    for b in data:
        b["weight_kg"] = b["weight_kg"] or 0
        b["fill_pct"] = round(b["weight_kg"] / b["capacity_kg"] * 100)
        b["alert"] = b["fill_pct"] >= 85
    return data


@app.get("/api/bins/{bin_id}/history")
def bin_history(bin_id: str, limit: int = 60):
    with get_conn() as c:
        return list(reversed(rows(c, "SELECT ts, weight_kg FROM bin_readings WHERE bin_id=? ORDER BY id DESC LIMIT ?",
                                  (bin_id, limit))))


# ---------------------------------------------------------------- surplus -> NGOs
@app.get("/api/ngos")
def ngos():
    with get_conn() as c:
        data = rows(c, "SELECT * FROM ngos")
    for n in data:
        n["distance_km"] = round(haversine(CAMPUS, (n["lat"], n["lon"])), 1)
    return {"campus": CAMPUS, "ngos": data}


@app.get("/api/surplus")
def list_surplus():
    with get_conn() as c:
        return rows(c, """SELECT s.*, m.name mess, n.name ngo FROM surplus s
                          JOIN messes m ON m.id=s.mess_id LEFT JOIN ngos n ON n.id=s.ngo_id
                          ORDER BY s.id DESC LIMIT 50""")


@app.post("/api/surplus")
def add_surplus(s: SurplusIn):
    now = datetime.now()
    with get_conn() as c:
        cur = c.execute("INSERT INTO surplus (ts, mess_id, item, kg, cooked, best_before) VALUES (?,?,?,?,?,?)",
                        (now.isoformat(timespec="seconds"), s.mess_id, s.item, s.kg, s.cooked,
                         (now + timedelta(hours=s.hours_safe)).isoformat(timespec="seconds")))
        sid = cur.lastrowid
    return {"id": sid, "matches": match(sid)}


@app.get("/api/surplus/{sid}/match")
def match(sid: int):
    with get_conn() as c:
        s = c.execute("SELECT * FROM surplus WHERE id=?", (sid,)).fetchone()
        if not s:
            raise HTTPException(404, "Unknown surplus")
        mess = c.execute("SELECT lat, lon FROM messes WHERE id=?", (s["mess_id"],)).fetchone()
        ngo_rows = rows(c, "SELECT * FROM ngos")
        taken = dict(c.execute("""SELECT ngo_id, SUM(kg) FROM surplus
                                  WHERE ngo_id IS NOT NULL AND substr(ts,1,10)=? GROUP BY ngo_id""",
                               (date.today().isoformat(),)).fetchall())

    now = datetime.now()
    hours_left = (datetime.fromisoformat(s["best_before"]) - now).total_seconds() / 3600
    out = []
    for n in ngo_rows:
        dist = haversine((mess["lat"], mess["lon"]), (n["lat"], n["lon"]))
        eta_min = round(dist / 20 * 60 + 10)  # 20 km/h city speed + 10 min loading
        remaining = n["daily_capacity_kg"] - taken.get(n["id"], 0)
        open_now = n["open_from"] <= now.hour < n["open_to"]
        food_ok = bool(n["accepts_cooked"]) == bool(s["cooked"]) or not s["cooked"]
        reasons = []
        score = 100 - dist * 6
        if not food_ok:
            score -= 60; reasons.append("does not accept cooked food")
        if remaining < s["kg"]:
            score -= 25; reasons.append(f"only {remaining:.0f} kg capacity left")
        if not open_now:
            score -= 20; reasons.append("closed right now")
        if eta_min / 60 > hours_left:
            score -= 40; reasons.append("cannot reach before food expires")
        out.append({
            "ngo_id": n["id"], "name": n["name"], "kind": n["kind"], "phone": n["phone"],
            "distance_km": round(dist, 1), "eta_min": eta_min, "capacity_left_kg": round(remaining, 1),
            "open_now": open_now, "score": round(max(score, 0), 1), "warnings": reasons,
            "meals": int(s["kg"] / model.KG_PER_MEAL),
        })
    return sorted(out, key=lambda x: -x["score"])


@app.post("/api/surplus/{sid}/dispatch")
def dispatch(sid: int, d: DispatchIn):
    with get_conn() as c:
        c.execute("UPDATE surplus SET status='dispatched', ngo_id=? WHERE id=?", (d.ngo_id, sid))
    return {"ok": True}


@app.post("/api/surplus/{sid}/delivered")
def delivered(sid: int):
    with get_conn() as c:
        c.execute("UPDATE surplus SET status='delivered' WHERE id=?", (sid,))
    return {"ok": True}


# ---------------------------------------------------------------- student RSVP (mobile app)
@app.post("/api/rsvp")
def rsvp(r: RsvpIn):
    with get_conn() as c:
        c.execute("""INSERT INTO rsvps (date, mess_id, meal, student_id, attending) VALUES (?,?,?,?,?)
                     ON CONFLICT(date, mess_id, meal, student_id) DO UPDATE SET attending=excluded.attending""",
                  (r.date, r.mess_id, r.meal, r.student_id, int(r.attending)))
    return {"ok": True}


@app.get("/api/rsvp/summary")
def rsvp_summary(day: Optional[str] = None, student_id: Optional[str] = None):
    day = day or date.today().isoformat()
    with get_conn() as c:
        summary = rows(c, """SELECT mess_id, meal, SUM(attending=1) attending, SUM(attending=0) skipping
                             FROM rsvps WHERE date=? GROUP BY mess_id, meal""", (day,))
        mine = rows(c, "SELECT mess_id, meal, attending FROM rsvps WHERE date=? AND student_id=?",
                    (day, student_id)) if student_id else []
    return {"date": day, "summary": summary, "mine": mine}


# ---------------------------------------------------------------- static frontend
app.mount("/static", StaticFiles(directory=FRONTEND), name="static")


@app.get("/")
def index():
    return FileResponse(FRONTEND / "index.html")


@app.get("/mobile")
def mobile():
    return FileResponse(FRONTEND / "mobile.html")


@app.get("/manifest.json")
def manifest():
    return FileResponse(FRONTEND / "manifest.json")


@app.get("/sw.js")
def sw():
    return FileResponse(FRONTEND / "sw.js", media_type="application/javascript")
