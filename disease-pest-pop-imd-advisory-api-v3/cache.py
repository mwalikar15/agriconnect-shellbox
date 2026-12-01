"""
cache.py — In-Memory Weather & Soil Cache
──────────────────────────────────────────
• Caches Agromonitoring API responses (weather + soil) keyed by
  rounded lat/lon so nearby requests share the same entry.
• Fresh data fetched once at 06:00 IST (configurable in config.py).
• APScheduler fires the nightly cache-wipe at 00:30 UTC (= 06:00 IST).
• Falls back gracefully if a cache miss occurs during the day.

Cache key: f"{round(lat,2)}:{round(lon,2)}"
  → rounds to ~1.1 km precision — accurate enough for district-level
    ICAR zone matching while grouping requests from the same farm.
"""

import logging
from datetime import datetime, timezone, timedelta
from threading import Lock
from typing import Any

from config import CACHE_TTL_SECONDS, CACHE_REFRESH_HOUR_IST, CACHE_REFRESH_MINUTE

log = logging.getLogger(__name__)

IST = timezone(timedelta(hours=5, minutes=30))


# ── Cache store ───────────────────────────────────────────────────────────────

class WeatherCache:
    """Thread-safe in-memory cache for Agromonitoring API responses."""

    def __init__(self):
        self._lock  = Lock()
        self._store: dict[str, dict[str, Any]] = {}
        # Track when each key was last fetched
        self._fetched_at: dict[str, datetime] = {}
        # ISO date string (IST) for which the cache is valid
        self._cache_date: str | None = None

    # ── Key helpers ───────────────────────────────────────────────────────────

    @staticmethod
    def make_key(lat: float, lon: float) -> str:
        """Round to 2 decimal places (~1.1 km) for locality grouping."""
        return f"{round(lat, 2)}:{round(lon, 2)}"

    # ── Read ──────────────────────────────────────────────────────────────────

    def get(self, lat: float, lon: float) -> dict | None:
        key = self.make_key(lat, lon)
        with self._lock:
            entry = self._store.get(key)
            if entry is None:
                return None
            # Hard-expire after TTL even without a scheduler wipe
            fetched = self._fetched_at.get(key)
            if fetched:
                age = (datetime.now(timezone.utc) - fetched).total_seconds()
                if age > CACHE_TTL_SECONDS:
                    log.info("Cache expired for key %s (age %.0fs)", key, age)
                    del self._store[key]
                    del self._fetched_at[key]
                    return None
            return entry

    # ── Write ─────────────────────────────────────────────────────────────────

    def set(self, lat: float, lon: float, data: dict) -> None:
        key = self.make_key(lat, lon)
        now = datetime.now(timezone.utc)
        with self._lock:
            self._store[key] = data
            self._fetched_at[key] = now
            self._cache_date = datetime.now(IST).date().isoformat()
        log.info("Cache SET  key=%s  date=%s", key, self._cache_date)

    # ── Invalidation ─────────────────────────────────────────────────────────

    def clear(self) -> int:
        """Wipe the entire cache. Called at 06:00 IST by the scheduler."""
        with self._lock:
            count = len(self._store)
            self._store.clear()
            self._fetched_at.clear()
            self._cache_date = datetime.now(IST).date().isoformat()
        log.info("Cache CLEARED — %d entries wiped (morning refresh)", count)
        return count

    def invalidate(self, lat: float, lon: float) -> bool:
        """Remove a single location from cache (force re-fetch)."""
        key = self.make_key(lat, lon)
        with self._lock:
            if key in self._store:
                del self._store[key]
                self._fetched_at.pop(key, None)
                log.info("Cache INVALIDATED key=%s", key)
                return True
        return False

    # ── Stats ─────────────────────────────────────────────────────────────────

    def stats(self) -> dict:
        with self._lock:
            now_ist = datetime.now(IST)
            entries = []
            for key, fetched in self._fetched_at.items():
                age_s = (datetime.now(timezone.utc) - fetched).total_seconds()
                parts = key.split(":")
                entries.append({
                    "key":       key,
                    "lat":       float(parts[0]),
                    "lon":       float(parts[1]),
                    "age_mins":  round(age_s / 60, 1),
                    "fetched_at_utc": fetched.isoformat(),
                })

            # Time until next refresh
            refresh_ist = now_ist.replace(
                hour=CACHE_REFRESH_HOUR_IST,
                minute=CACHE_REFRESH_MINUTE,
                second=0, microsecond=0
            )
            if now_ist >= refresh_ist:
                refresh_ist += timedelta(days=1)
            mins_until = (refresh_ist - now_ist).total_seconds() / 60

            return {
                "total_entries":        len(self._store),
                "cache_date_ist":       self._cache_date,
                "now_ist":              now_ist.strftime("%Y-%m-%d %H:%M IST"),
                "next_refresh_ist":     refresh_ist.strftime("%Y-%m-%d %H:%M IST"),
                "mins_until_refresh":   round(mins_until, 1),
                "refresh_schedule":     f"Daily at {CACHE_REFRESH_HOUR_IST:02d}:{CACHE_REFRESH_MINUTE:02d} IST",
                "entries":              entries,
            }


# Singleton
weather_cache = WeatherCache()
