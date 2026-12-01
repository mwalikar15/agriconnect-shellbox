"""
scheduler.py — Daily Cache Refresh Scheduler
─────────────────────────────────────────────
Uses APScheduler to fire a cache-clear at 06:00 IST every morning.
This ensures every request after 06:00 IST fetches fresh data from
the Agromonitoring API, giving farmers morning-bulletin-aligned alerts.

Schedule: 06:00 IST = 00:30 UTC
  (IST = UTC + 5h 30m, so 06:00 - 5h30m = 00:30 UTC)
"""

import logging
from datetime import datetime, timezone, timedelta

from apscheduler.schedulers.asyncio import AsyncIOScheduler
from apscheduler.triggers.cron      import CronTrigger

from cache  import weather_cache
from config import CACHE_REFRESH_HOUR_IST, CACHE_REFRESH_MINUTE

log = logging.getLogger(__name__)

IST = timezone(timedelta(hours=5, minutes=30))

# Convert IST time to UTC for the cron trigger
# 06:00 IST → 00:30 UTC
_utc_hour   = (CACHE_REFRESH_HOUR_IST * 60 + CACHE_REFRESH_MINUTE - 330) // 60 % 24
_utc_minute = (CACHE_REFRESH_HOUR_IST * 60 + CACHE_REFRESH_MINUTE - 330) % 60


def _morning_cache_refresh():
    """Wipe the weather cache so next request fetches fresh data."""
    count = weather_cache.clear()
    now_ist = datetime.now(IST).strftime("%Y-%m-%d %H:%M IST")
    log.info(
        "☀ Morning cache refresh complete — %d entries cleared — %s",
        count, now_ist,
    )


def create_scheduler() -> AsyncIOScheduler:
    """
    Create and return a configured AsyncIOScheduler.
    The caller (main.py lifespan) starts and shuts it down.
    """
    scheduler = AsyncIOScheduler(timezone="UTC")

    scheduler.add_job(
        _morning_cache_refresh,
        trigger=CronTrigger(hour=_utc_hour, minute=_utc_minute, timezone="UTC"),
        id="morning_cache_refresh",
        name=f"Daily cache wipe at {CACHE_REFRESH_HOUR_IST:02d}:{CACHE_REFRESH_MINUTE:02d} IST "
             f"({_utc_hour:02d}:{_utc_minute:02d} UTC)",
        replace_existing=True,
        misfire_grace_time=300,   # allow up to 5 min late start
    )

    log.info(
        "Scheduler configured — cache refresh at %02d:%02d IST (%02d:%02d UTC) daily",
        CACHE_REFRESH_HOUR_IST, CACHE_REFRESH_MINUTE, _utc_hour, _utc_minute,
    )
    return scheduler
