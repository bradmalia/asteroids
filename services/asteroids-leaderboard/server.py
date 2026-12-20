#!/usr/bin/env python3
"""Lightweight global leaderboard HTTP + SQLite API for Modern Asteroids 3D."""

from collections import deque
from datetime import datetime, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
import os
import re
import sqlite3
import threading
import time
from urllib.parse import parse_qs, urlparse

HOST = os.environ.get("HOST", "127.0.0.1")
PORT = int(os.environ.get("PORT", "8790"))
DB_PATH = os.environ.get("LEADERBOARD_DB", os.path.join(os.path.dirname(__file__), "leaderboard.db"))

MAX_BODY_BYTES = 1024
MAX_SCORE = 10_000_000
DEFAULT_LIMIT = 10
MAX_LIMIT = 50
RATE_LIMIT_MAX = 15
RATE_LIMIT_WINDOW_S = 60.0

DB_LOCK = threading.Lock()
RATE_LOCK = threading.Lock()
RATE_BUCKETS: dict[str, deque[float]] = {}


def init_db() -> sqlite3.Connection:
    """Initialize SQLite connection with WAL mode and required schema."""
    os.makedirs(os.path.dirname(os.path.abspath(DB_PATH)), exist_ok=True)
    conn = sqlite3.connect(DB_PATH, check_same_thread=False)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA journal_mode=WAL;")
    conn.execute("PRAGMA busy_timeout=5000;")
    conn.execute(
        """
        CREATE TABLE IF NOT EXISTS scores (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            initials TEXT NOT NULL,
            score INTEGER NOT NULL,
            created_at TEXT NOT NULL
        );
        """
    )
    conn.execute(
        "CREATE INDEX IF NOT EXISTS idx_scores_rank ON scores (score DESC, id ASC);"
    )
    conn.commit()
    return conn


CONN = init_db()


def format_date(created_at: str) -> str:
    """Format UTC ISO timestamp as MM/DD/YYYY."""
    try:
        dt = datetime.strptime(created_at, "%Y-%m-%dT%H:%M:%SZ")
        return f"{dt.month}/{dt.day}/{dt.year}"
    except ValueError:
        return created_at[:10]


def row_to_dict(row: sqlite3.Row) -> dict:
    return {
        "id": row["id"],
        "initials": row["initials"],
        "score": row["score"],
        "date": format_date(row["created_at"]),
        "created_at": row["created_at"],
    }


def fetch_top_scores(limit: int) -> list[dict]:
    with DB_LOCK:
        rows = CONN.execute(
            "SELECT id, initials, score, created_at FROM scores ORDER BY score DESC, id ASC LIMIT ?",
            (limit,),
        ).fetchall()
    return [row_to_dict(r) for r in rows]


def sanitize_initials(raw: object) -> str:
    if not isinstance(raw, str):
        return "???"
    cleaned = re.sub(r"[^A-Z0-9]", "", raw.strip().upper())[:3]
    return cleaned or "???"


def is_rate_limited(client_ip: str) -> bool:
    now = time.monotonic()
    with RATE_LOCK:
        bucket = RATE_BUCKETS.setdefault(client_ip, deque())
        while bucket and now - bucket[0] > RATE_LIMIT_WINDOW_S:
            bucket.popleft()
        if len(bucket) >= RATE_LIMIT_MAX:
            return True
        bucket.append(now)
        return False


def normalize_path(raw_path: str) -> str:
    path = urlparse(raw_path).path
    if path.startswith("/asteroids/api"):
        path = path[len("/asteroids/api"):] or "/"
    return path


class LeaderboardHandler(BaseHTTPRequestHandler):
    server_version = "AsteroidsLeaderboard/1.0"

    def log_message(self, format: str, *args) -> None:
        # Keep systemd journal concise
        super().log_message(format, *args)

    def send_json(self, status: int, payload: dict) -> None:
        body = json.dumps(payload).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def client_ip(self) -> str:
        forwarded = self.headers.get("X-Forwarded-For", "")
        if forwarded:
            return forwarded.split(",")[0].strip()
        return self.client_address[0]

    def do_GET(self) -> None:
        parsed = urlparse(self.path)
        path = normalize_path(parsed.path)

        if path == "/health":
            self.send_json(200, {"ok": True})
            return

        if path == "/scores":
            qs = parse_qs(parsed.query)
            limit = DEFAULT_LIMIT
            if "limit" in qs:
                try:
                    limit = max(1, min(MAX_LIMIT, int(qs["limit"][0])))
                except ValueError:
                    self.send_json(400, {"error": "Invalid limit parameter"})
                    return
            self.send_json(200, {"scores": fetch_top_scores(limit)})
            return

        self.send_json(404, {"error": "Not found"})

    def do_POST(self) -> None:
        path = normalize_path(self.path)
        if path != "/scores":
            self.send_json(404, {"error": "Not found"})
            return

        if is_rate_limited(self.client_ip()):
            self.send_json(429, {"error": "Too many submissions; please wait a moment"})
            return

        try:
            length = int(self.headers.get("Content-Length", "0"))
        except ValueError:
            self.send_json(400, {"error": "Invalid Content-Length"})
            return

        if length <= 0 or length > MAX_BODY_BYTES:
            self.send_json(400, {"error": "Payload must be between 1 and 1024 bytes"})
            return

        raw_body = self.rfile.read(length)
        try:
            data = json.loads(raw_body.decode("utf-8"))
        except (UnicodeDecodeError, json.JSONDecodeError):
            self.send_json(400, {"error": "Invalid JSON body"})
            return

        if not isinstance(data, dict):
            self.send_json(400, {"error": "JSON object expected"})
            return

        score = data.get("score")
        if isinstance(score, bool) or not isinstance(score, int) or score < 0 or score > MAX_SCORE:
            self.send_json(400, {"error": f"score must be an integer between 0 and {MAX_SCORE}"})
            return

        initials = sanitize_initials(data.get("initials"))
        created_at = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")

        with DB_LOCK:
            cursor = CONN.execute(
                "INSERT INTO scores (initials, score, created_at) VALUES (?, ?, ?)",
                (initials, score, created_at),
            )
            CONN.commit()
            entry_id = cursor.lastrowid

        entry = {
            "id": entry_id,
            "initials": initials,
            "score": score,
            "date": format_date(created_at),
            "created_at": created_at,
        }
        self.send_json(201, {"entry": entry, "scores": fetch_top_scores(DEFAULT_LIMIT)})

    def do_PUT(self) -> None:
        self.send_json(405, {"error": "Method not allowed"})

    def do_DELETE(self) -> None:
        self.send_json(405, {"error": "Method not allowed"})


def main() -> None:
    server = ThreadingHTTPServer((HOST, PORT), LeaderboardHandler)
    print(f"Asteroids leaderboard listening on http://{HOST}:{PORT} (db={DB_PATH})", flush=True)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()
        CONN.close()


if __name__ == "__main__":
    main()
