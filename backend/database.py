"""SQLite storage layer for the Smart Food Waste Management System."""
import sqlite3
from contextlib import contextmanager
from pathlib import Path

DB_PATH = Path(__file__).resolve().parent.parent / "data" / "foodwaste.db"

SCHEMA = """
CREATE TABLE IF NOT EXISTS messes (
    id INTEGER PRIMARY KEY,
    name TEXT NOT NULL,
    enrolled INTEGER NOT NULL,
    lat REAL, lon REAL
);

CREATE TABLE IF NOT EXISTS meal_history (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    date TEXT NOT NULL,
    mess_id INTEGER NOT NULL,
    meal TEXT NOT NULL,              -- breakfast | lunch | dinner
    enrolled INTEGER NOT NULL,
    expected_attendance INTEGER NOT NULL,  -- from ID-card scans / RSVP
    is_holiday INTEGER NOT NULL,
    is_exam INTEGER NOT NULL,
    special_menu INTEGER NOT NULL,
    temp_c REAL NOT NULL,
    rain INTEGER NOT NULL,
    served INTEGER NOT NULL,         -- actual plates served
    prepared_kg REAL NOT NULL,
    served_kg REAL NOT NULL,         -- food that left the counter onto plates
    consumed_kg REAL NOT NULL,       -- served_kg minus plate waste
    wasted_kg REAL NOT NULL,
    used_ai INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS bins (
    id TEXT PRIMARY KEY,
    mess_id INTEGER NOT NULL,
    category TEXT NOT NULL,          -- plate | kitchen | spoiled
    capacity_kg REAL NOT NULL
);

CREATE TABLE IF NOT EXISTS bin_readings (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    ts TEXT NOT NULL,
    bin_id TEXT NOT NULL,
    weight_kg REAL NOT NULL,         -- cumulative weight on the load cell
    delta_kg REAL NOT NULL           -- change since last reading
);

CREATE TABLE IF NOT EXISTS ngos (
    id INTEGER PRIMARY KEY,
    name TEXT NOT NULL,
    kind TEXT NOT NULL,
    lat REAL NOT NULL, lon REAL NOT NULL,
    daily_capacity_kg REAL NOT NULL,
    accepts_cooked INTEGER NOT NULL,
    phone TEXT,
    open_from INTEGER NOT NULL, open_to INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS surplus (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    ts TEXT NOT NULL,
    mess_id INTEGER NOT NULL,
    item TEXT NOT NULL,
    kg REAL NOT NULL,
    cooked INTEGER NOT NULL,
    best_before TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'open',   -- open | dispatched | delivered
    ngo_id INTEGER
);

CREATE TABLE IF NOT EXISTS rsvps (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    date TEXT NOT NULL,
    mess_id INTEGER NOT NULL,
    meal TEXT NOT NULL,
    student_id TEXT NOT NULL,
    attending INTEGER NOT NULL,
    UNIQUE(date, mess_id, meal, student_id)
);
"""


def connect() -> sqlite3.Connection:
    DB_PATH.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(DB_PATH, check_same_thread=False)
    conn.row_factory = sqlite3.Row
    return conn


@contextmanager
def get_conn():
    conn = connect()
    try:
        yield conn
        conn.commit()
    finally:
        conn.close()


def init_db():
    with get_conn() as c:
        c.executescript(SCHEMA)


def rows(conn, sql, params=()):
    return [dict(r) for r in conn.execute(sql, params).fetchall()]
