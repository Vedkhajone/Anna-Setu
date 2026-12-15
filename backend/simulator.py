"""Simulates the smart weighing bins (load cell + ESP32) when no hardware is attached.

Real bins POST to /api/iot/reading with the same payload, see hardware/smart_bin_esp32.ino.
"""
import asyncio
import random
from datetime import datetime

from database import get_conn

RATE = {"plate": (0.2, 1.6), "kitchen": (0.0, 1.0), "spoiled": (0.0, 0.35)}


def record_reading(conn, bin_id: str, weight_kg: float) -> dict:
    prev = conn.execute(
        "SELECT weight_kg FROM bin_readings WHERE bin_id=? ORDER BY id DESC LIMIT 1", (bin_id,)
    ).fetchone()
    prev_w = prev[0] if prev else 0.0
    delta = weight_kg - prev_w
    ts = datetime.now().isoformat(timespec="seconds")
    conn.execute(
        "INSERT INTO bin_readings (ts, bin_id, weight_kg, delta_kg) VALUES (?,?,?,?)",
        (ts, bin_id, round(weight_kg, 2), round(delta, 2)),
    )
    return {"bin_id": bin_id, "ts": ts, "weight_kg": round(weight_kg, 2), "delta_kg": round(delta, 2)}


async def run(interval: float = 4.0):
    while True:
        try:
            with get_conn() as c:
                bins = c.execute("SELECT id, category, capacity_kg FROM bins").fetchall()
                for b in bins:
                    last = c.execute(
                        "SELECT weight_kg FROM bin_readings WHERE bin_id=? ORDER BY id DESC LIMIT 1", (b["id"],)
                    ).fetchone()
                    w = last[0] if last else random.uniform(0, b["capacity_kg"] * 0.4)
                    if w >= b["capacity_kg"] * 0.95:
                        w = 0.0  # bin emptied by staff
                    else:
                        lo, hi = RATE[b["category"]]
                        w = min(b["capacity_kg"], w + random.uniform(lo, hi))
                    record_reading(c, b["id"], w)
                # keep the table small
                c.execute("DELETE FROM bin_readings WHERE id < (SELECT MAX(id) - 5000 FROM bin_readings)")
        except Exception as e:  # never kill the loop
            print("simulator error:", e)
        await asyncio.sleep(interval)
