"""Generates realistic synthetic history so the demo works out of the box.

The first ~150 days reflect the *traditional* approach (cooks prepare a fixed
share of enrolment). The final PILOT_DAYS days reflect prep quantities driven
by the AI forecast, which is what the impact dashboard compares.
"""
import math
import random
from datetime import date, timedelta

from database import get_conn, init_db

random.seed(42)

CAMPUS = (19.8866, 74.4786)  # Sanjivani University, Kopargaon (approx.)

MESSES = [
    (1, "Sumit Canteen", 850, 19.8871, 74.4779),
    (2, "Bharti Solar", 620, 19.8859, 74.4795),
    (3, "Vaishnavi Canteen", 1200, 19.8866, 74.4788),
]

MEALS = {  # base attendance share, kg of food per plate
    "breakfast": (0.58, 0.28),
    "lunch": (0.78, 0.52),
    "dinner": (0.84, 0.48),
}

BINS = [
    (f"BIN-{m}{c[0].upper()}", m, c, cap)
    for m, *_ in MESSES
    for c, cap in (("plate", 120.0), ("kitchen", 80.0), ("spoiled", 40.0))
]

# Fictional demo partners around Kopargaon (replace with real, verified partners).
NGOS = [
    (1, "Annapurna Community Kitchen", "Community kitchen", 19.8912, 74.4801, 120, 1, "+91 90000 00001", 7, 22),
    (2, "Seva Old-Age Home", "Old-age home", 19.8795, 74.4712, 40, 1, "+91 90000 00002", 8, 20),
    (3, "Asha Children's Shelter", "Orphanage", 19.8990, 74.4905, 60, 1, "+91 90000 00003", 7, 21),
    (4, "Godavari Roti Bank", "Food bank", 19.8702, 74.4650, 150, 1, "+91 90000 00004", 6, 23),
    (5, "Green Earth Compost Co-op", "Compost / biogas", 19.8650, 74.4920, 500, 0, "+91 90000 00005", 6, 18),
    (6, "Shirdi Road Night Shelter", "Night shelter", 19.8400, 74.4800, 80, 1, "+91 90000 00006", 17, 23),
]

HISTORY_DAYS = 180
PILOT_DAYS = 30

# Festival / vacation windows (day offsets from start) and exam weeks
HOLIDAY_RANGES = [(40, 47), (95, 99), (140, 142)]
EXAM_RANGES = [(60, 72), (160, 172)]


def in_ranges(i, ranges):
    return any(a <= i <= b for a, b in ranges)


def simulate_day(i, d, mess, meal, pilot):
    mess_id, _, enrolled, *_ = mess
    base, per_plate = MEALS[meal]
    dow = d.weekday()
    holiday = in_ranges(i, HOLIDAY_RANGES) or (dow == 6 and random.random() < 0.15)
    exam = in_ranges(i, EXAM_RANGES)
    special = 1 if (dow == 6 and meal == "lunch") or random.random() < 0.05 else 0
    # Seasonal temperature for Maharashtra, starting in late March
    temp = 29 + 6 * math.sin((i + 10) / 365 * 2 * math.pi) + random.gauss(0, 1.8)
    monsoon = 70 <= i <= 170
    rain = 1 if random.random() < (0.45 if monsoon else 0.04) else 0

    share = base
    if dow >= 5:
        share *= 0.80 if meal != "breakfast" else 0.70
    if holiday:
        share *= 0.35
    if exam:
        share *= 1.08
    if special:
        share *= 1.14
    if rain:
        share *= 1.06
    if meal == "breakfast" and temp > 33:
        share *= 0.95
    if mess_id == 3:  # canteen is more volatile
        share *= random.uniform(0.85, 1.12)
    share *= random.gauss(1, 0.04)
    served = max(10, int(enrolled * min(share, 0.98)))

    # Attendance signal from ID-card scans / RSVP: informative but noisy
    expected = int(served * random.gauss(1.0, 0.07))

    per_plate_actual = per_plate * (1.12 if special else 1.0) * random.gauss(1, 0.03)
    demand_kg = served * per_plate_actual

    if pilot:
        prepared = demand_kg * random.uniform(1.03, 1.09)
    else:
        # Traditional rule of thumb: ~80% of enrolment, never run out
        prepared = max(enrolled * 0.80 * per_plate * random.gauss(1, 0.04), demand_kg * 1.03)

    served_kg = min(prepared, demand_kg)
    plate_waste = served_kg * (0.07 if pilot else 0.11) * random.uniform(0.8, 1.2)
    consumed = served_kg - plate_waste
    wasted = prepared - consumed

    return (
        d.isoformat(), mess_id, meal, enrolled, expected, int(holiday), int(exam),
        special, round(temp, 1), rain, served, round(prepared, 2), round(served_kg, 2),
        round(consumed, 2), round(wasted, 2), int(pilot),
    )


def seed(force=False):
    init_db()
    with get_conn() as c:
        if not force and c.execute("SELECT COUNT(*) FROM meal_history").fetchone()[0]:
            return False
        for t in ("messes", "meal_history", "bins", "bin_readings", "ngos", "surplus", "rsvps"):
            c.execute(f"DELETE FROM {t}")

        c.executemany("INSERT INTO messes VALUES (?,?,?,?,?)", MESSES)
        c.executemany("INSERT INTO bins VALUES (?,?,?,?)", BINS)
        c.executemany("INSERT INTO ngos VALUES (?,?,?,?,?,?,?,?,?,?)", NGOS)

        start = date.today() - timedelta(days=HISTORY_DAYS)
        records = []
        for i in range(HISTORY_DAYS):
            d = start + timedelta(days=i)
            pilot = i >= HISTORY_DAYS - PILOT_DAYS
            for mess in MESSES:
                for meal in MEALS:
                    records.append(simulate_day(i, d, mess, meal, pilot))
        c.executemany(
            """INSERT INTO meal_history (date, mess_id, meal, enrolled, expected_attendance,
               is_holiday, is_exam, special_menu, temp_c, rain, served, prepared_kg,
               served_kg, consumed_kg, wasted_kg, used_ai)
               VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)""",
            records,
        )

        c.executemany(
            "INSERT INTO surplus (ts, mess_id, item, kg, cooked, best_before, status, ngo_id) VALUES (?,?,?,?,?,?,?,?)",
            [
                ((date.today() - timedelta(days=k)).isoformat() + "T14:30:00", 1 + k % 3,
                 item, kg, 1, (date.today() - timedelta(days=k)).isoformat() + "T20:00:00", "delivered", 1 + k % 4)
                for k, (item, kg) in enumerate([
                    ("Veg pulao", 18.5), ("Chapati", 9.0), ("Dal tadka", 14.0), ("Poha", 7.5),
                    ("Rice & sambar", 21.0), ("Mixed veg sabzi", 11.0), ("Chapati", 12.5),
                ], start=1)
            ],
        )
    return True


if __name__ == "__main__":
    seed(force=True)
    print("Database seeded.")
