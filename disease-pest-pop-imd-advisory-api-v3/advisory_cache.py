"""
advisory_cache.py
-----------------
Two-level cache for the advisory pipeline:

  Level 1 — In-memory LRU (per process, instant)
    Key: (state_name, district_name, language, date)
    TTL: advisory bulletins are issued every 5 days, cache for 6h

  Level 2 — Disk cache (survives restarts)
    Path: .advisory_cache/<state>_<district>_<lang>_<date>.json
    TTL: same 6h

Usage:
    from advisory_cache import get_cached, set_cached

    cached = get_cached(state, district, language)
    if cached:
        return cached            # instant

    result = ... expensive pipeline ...
    set_cached(state, district, language, result)
"""

import json
import hashlib
import os
import time
from datetime import datetime
from pathlib import Path
from typing import Optional

CACHE_DIR = Path(__file__).parent / ".advisory_cache"
CACHE_TTL  = 6 * 3600   # 6 hours in seconds

# In-memory LRU (simple dict, bounded to 64 entries)
_mem_cache: dict[str, tuple[float, dict]] = {}
_MEM_MAX = 64


def _cache_key(state: str, district: str, language: str) -> str:
    date_str = datetime.now().strftime("%Y-%m-%d")
    raw = f"{state}|{district}|{language}|{date_str}"
    return hashlib.md5(raw.encode()).hexdigest()


def _disk_path(key: str) -> Path:
    CACHE_DIR.mkdir(exist_ok=True)
    return CACHE_DIR / f"{key}.json"


def get_cached(state: str, district: str, language: str) -> Optional[dict]:
    key = _cache_key(state, district, language)
    now = time.time()

    # L1: memory
    if key in _mem_cache:
        ts, data = _mem_cache[key]
        if now - ts < CACHE_TTL:
            return data
        del _mem_cache[key]

    # L2: disk
    path = _disk_path(key)
    if path.exists():
        try:
            payload = json.loads(path.read_text())
            if now - payload["_ts"] < CACHE_TTL:
                _mem_cache[key] = (payload["_ts"], payload["data"])
                return payload["data"]
            path.unlink(missing_ok=True)
        except Exception:
            path.unlink(missing_ok=True)

    return None


def set_cached(state: str, district: str, language: str, data: dict) -> None:
    key  = _cache_key(state, district, language)
    now  = time.time()

    # L1
    if len(_mem_cache) >= _MEM_MAX:
        oldest = min(_mem_cache, key=lambda k: _mem_cache[k][0])
        del _mem_cache[oldest]
    _mem_cache[key] = (now, data)

    # L2
    try:
        _disk_path(key).write_text(
            json.dumps({"_ts": now, "data": data}, ensure_ascii=False)
        )
    except Exception:
        pass   # disk cache is best-effort


def invalidate(state: str, district: str, language: str) -> None:
    key = _cache_key(state, district, language)
    _mem_cache.pop(key, None)
    _disk_path(key).unlink(missing_ok=True)


def clear_all() -> None:
    _mem_cache.clear()
    if CACHE_DIR.exists():
        for f in CACHE_DIR.glob("*.json"):
            f.unlink(missing_ok=True)
