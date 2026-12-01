"""
weather_service.py — Agromonitoring API + Daily Cache
──────────────────────────────────────────────────────
Fetches weather AND soil data from Agromonitoring.com.
Results are cached per (lat, lon) and refreshed at 06:00 IST daily.

API docs:
  Current weather : https://agromonitoring.com/api/current-weather
  Forecast weather: https://agromonitoring.com/api/forecast-weather
  Current soil    : https://agromonitoring.com/api/current-soil
"""

import logging
import math
from datetime import datetime, timezone, timedelta

import httpx

from cache import weather_cache
from config import (
    AGROMONITORING_API_KEY,
    AGRO_WEATHER_CURRENT,
    AGRO_WEATHER_FORECAST,
    AGRO_SOIL_CURRENT,
    HTTP_TIMEOUT_SECONDS,
    HTTP_RETRIES,
)

log = logging.getLogger(__name__)

IST = timezone(timedelta(hours=5, minutes=30))

# ── WMO weather condition codes (shared with fallback) ────────────────────────
WMO_CODES = {
    200: "Thunderstorm with light rain",   201: "Thunderstorm with rain",
    202: "Thunderstorm with heavy rain",   210: "Light thunderstorm",
    211: "Thunderstorm",                   212: "Heavy thunderstorm",
    221: "Ragged thunderstorm",            230: "Thunderstorm + drizzle",
    300: "Light drizzle",                  301: "Drizzle",
    302: "Heavy drizzle",                  310: "Light freezing drizzle",
    500: "Light rain",                     501: "Moderate rain",
    502: "Heavy rain",                     503: "Very heavy rain",
    504: "Extreme rain",                   511: "Freezing rain",
    520: "Light shower rain",              521: "Shower rain",
    522: "Heavy shower rain",              531: "Ragged shower rain",
    600: "Light snow",                     601: "Snow",
    602: "Heavy snow",                     611: "Sleet",
    620: "Light snow shower",              621: "Snow shower",
    800: "Clear sky",                      801: "Few clouds (11–25%)",
    802: "Scattered clouds (25–50%)",      803: "Broken clouds (51–84%)",
    804: "Overcast (85–100%)",
}

# Agromonitoring soil moisture field descriptions
SOIL_FIELDS = {
    "t0":    "Soil temperature at surface (°C)",
    "t10":   "Soil temperature at 10 cm depth (°C)",
    "moisture": "Volumetric soil moisture (m³/m³)",
}


# ── Main public function ──────────────────────────────────────────────────────

async def fetch_weather_and_soil(lat: float, lon: float) -> dict:
    """
    Return combined weather + soil data for the given location.

    1. Check in-memory cache first (keyed by rounded lat/lon).
    2. If cache miss: call Agromonitoring for current weather,
       5-day forecast, and current soil data concurrently.
    3. Normalise into a flat dict compatible with the PoP engine.
    4. Store result in cache before returning.
    """
    cached = weather_cache.get(lat, lon)
    if cached:
        log.debug("Cache HIT  lat=%.4f lon=%.4f", lat, lon)
        return {**cached, "cache_hit": True}

    log.info("Cache MISS lat=%.4f lon=%.4f — fetching from Agromonitoring", lat, lon)
    result = await _fetch_from_agromonitoring(lat, lon)
    weather_cache.set(lat, lon, result)
    return {**result, "cache_hit": False}


# ── Fetch from Agromonitoring ─────────────────────────────────────────────────

async def _fetch_from_agromonitoring(lat: float, lon: float) -> dict:
    """Call all three Agromonitoring endpoints and merge the results."""
    params = {"lat": lat, "lon": lon, "appid": AGROMONITORING_API_KEY}

    async with httpx.AsyncClient(timeout=HTTP_TIMEOUT_SECONDS) as client:
        # Fire all three requests concurrently
        import asyncio
        current_task  = _safe_get(client, AGRO_WEATHER_CURRENT,  params, "current weather")
        forecast_task = _safe_get(client, AGRO_WEATHER_FORECAST, params, "forecast weather")
        soil_task     = _safe_get(client, AGRO_SOIL_CURRENT,     params, "soil data")

        current_raw, forecast_raw, soil_raw = await asyncio.gather(
            current_task, forecast_task, soil_task
        )

    # If all three failed, fall back to climatological
    if current_raw is None and forecast_raw is None:
        log.warning("All Agromonitoring endpoints failed — using climatological fallback")
        return _climatological_fallback(lat, lon, "All API calls failed")

    weather = _parse_weather(current_raw, forecast_raw, lat, lon)
    soil    = _parse_soil(soil_raw)

    return {**weather, "soil": soil}


async def _safe_get(client: httpx.AsyncClient, url: str, params: dict, label: str) -> dict | None:
    """GET with retry; returns parsed JSON or None on failure."""
    for attempt in range(1, HTTP_RETRIES + 2):
        try:
            r = await client.get(url, params=params)
            if r.status_code == 200:
                return r.json()
            elif r.status_code == 401:
                log.error("Agromonitoring 401 Unauthorized — check AGROMONITORING_API_KEY in config.py")
                return None
            elif r.status_code == 429:
                log.warning("Agromonitoring 429 rate-limit on %s (attempt %d)", label, attempt)
            else:
                log.warning("Agromonitoring %s returned HTTP %d (attempt %d)", label, r.status_code, attempt)
        except httpx.TimeoutException:
            log.warning("Timeout fetching %s (attempt %d)", label, attempt)
        except Exception as exc:
            log.warning("Error fetching %s: %s (attempt %d)", label, exc, attempt)

    log.error("All %d attempts failed for %s", HTTP_RETRIES + 1, label)
    return None


# ── Parse helpers ─────────────────────────────────────────────────────────────

def _parse_weather(current: dict | None, forecast: list | None, lat: float, lon: float) -> dict:
    """
    Merge Agromonitoring current + forecast into the normalised dict
    the PoP engine expects.

    Agromonitoring current weather shape:
      {
        "dt": 1712345678,
        "main": { "temp": 304.5, "feels_like": 307, "pressure": 1008,
                  "humidity": 72, "temp_min": 300, "temp_max": 308 },
        "wind": { "speed": 3.2, "deg": 230 },
        "clouds": { "all": 65 },
        "rain": { "1h": 0.5 },   # optional
        "weather": [{ "id": 501, "main": "Rain", "description": "moderate rain" }],
        "visibility": 8000,
        "name": "Lucknow"
      }

    Agromonitoring forecast is a list of 40 entries (5 days × 8 per day):
      [{ "dt": ..., "main": { ... }, "wind": { ... }, ... }, ...]
    """
    now_utc = datetime.now(timezone.utc)

    if current:
        main     = current.get("main", {})
        wind     = current.get("wind", {})
        clouds   = current.get("clouds", {})
        rain_obj = current.get("rain", {}) or {}
        weather  = (current.get("weather") or [{}])[0]

        # Agromonitoring returns temps in Kelvin
        t_now_k   = main.get("temp", 303)
        t_max_k   = main.get("temp_max", t_now_k)
        t_min_k   = main.get("temp_min", t_now_k - 8)
        t_now_c   = round(t_now_k  - 273.15, 1)
        t_max_c   = round(t_max_k  - 273.15, 1)
        t_min_c   = round(t_min_k  - 273.15, 1)

        rh        = main.get("humidity", 65)
        pressure  = main.get("pressure", 1013)
        wind_mps  = wind.get("speed", 3.0)     # m/s
        wind_kmh  = round(wind_mps * 3.6, 1)
        cloud_pct = clouds.get("all", 40)
        rain_1h   = rain_obj.get("1h", 0.0)
        wcode     = weather.get("id", 800)
        wdesc     = weather.get("description", "").title() or WMO_CODES.get(wcode, "Unknown")
        city_name = current.get("name", "")
        vis_m     = current.get("visibility", 10000)

        # Compute VPD from temperature + RH
        es  = 0.6108 * math.exp(17.27 * t_now_c / (t_now_c + 237.3))
        ea  = es * (rh / 100)
        vpd = round(max(0, es - ea), 2)
    else:
        # Current call failed — use defaults (forecast may still work below)
        t_now_c = t_max_c = t_min_c = 30.0
        rh = 65; pressure = 1013; wind_kmh = 10.0
        cloud_pct = 40; rain_1h = 0.0; wcode = 800; wdesc = "Unknown"
        vpd = 1.0; city_name = ""; vis_m = 10000

    # --- Build 3-day rainfall from forecast ---
    rain_3d = rain_1h  # start with current hour rain
    t_max_3d, t_min_3d = t_max_c, t_min_c
    rh_max_3d, rh_min_3d = rh, rh
    forecast_entries = []

    if forecast:
        cutoff = now_utc + timedelta(days=3)
        for entry in (forecast if isinstance(forecast, list) else []):
            try:
                dt_entry = datetime.fromtimestamp(entry.get("dt", 0), tz=timezone.utc)
                if dt_entry > cutoff:
                    break
                em = entry.get("main", {})
                ec = (entry.get("clouds") or {}).get("all", cloud_pct)
                er = (entry.get("rain") or {}).get("3h", 0.0)
                rain_3d += er
                etk = em.get("temp_max", t_max_c + 273.15)
                etk_min = em.get("temp_min", t_min_c + 273.15)
                t_max_3d = max(t_max_3d, round(etk - 273.15, 1))
                t_min_3d = min(t_min_3d, round(etk_min - 273.15, 1))
                eh = em.get("humidity", rh)
                rh_max_3d = max(rh_max_3d, eh)
                rh_min_3d = min(rh_min_3d, eh)
                forecast_entries.append({
                    "dt":          dt_entry.strftime("%Y-%m-%d %H:%M UTC"),
                    "temp_C":      round(em.get("temp", t_now_c + 273.15) - 273.15, 1),
                    "rh_pct":      eh,
                    "rain_3h_mm":  round(er, 1),
                    "cloud_pct":   ec,
                    "condition":   (entry.get("weather") or [{}])[0].get("description", "").title(),
                })
            except Exception:
                continue

    # RH convention for PoP engine: morning = higher, afternoon = lower
    rh_morning   = rh_max_3d
    rh_afternoon = rh_min_3d

    return {
        "source":           "Agromonitoring API (live)",
        "fetched_at":       now_utc.isoformat(),
        "fetched_at_ist":   datetime.now(IST).strftime("%Y-%m-%d %H:%M IST"),
        "latitude":         lat,
        "longitude":        lon,
        "city":             city_name,
        # Current snapshot
        "temp_current_C":   t_now_c,
        "feels_like_C":     round(t_now_c, 1),     # overridden below if available
        # 3-day aggregates for PoP engine
        "temp_max_C":       t_max_3d,
        "temp_min_C":       t_min_3d,
        "rh_morning_pct":   rh_morning,
        "rh_afternoon_pct": rh_afternoon,
        "rainfall_3day_mm": round(rain_3d, 1),
        "wind_speed_kmh":   wind_kmh,
        "wind_deg":         (current or {}).get("wind", {}).get("deg", 0) if current else 0,
        "cloud_cover_pct":  cloud_pct,
        "pressure_hPa":     pressure,
        "visibility_m":     vis_m,
        "vpd_kPa":          vpd,
        "condition":        wdesc,
        "weather_code":     wcode,
        "cloud_descriptor": _cloud_descriptor(cloud_pct),
        "wind_descriptor":  _wind_descriptor(wind_kmh),
        "rain_last_1h_mm":  round(rain_1h, 1),
        "forecast_3day":    forecast_entries[:24],   # 8 entries/day × 3 days
        "fallback":         False,
    }


def _parse_soil(soil_raw: dict | None) -> dict:
    """
    Parse Agromonitoring soil data.

    Agromonitoring /soil response shape:
      {
        "dt": 1712345678,
        "t0": 305.7,        # surface soil temp (Kelvin)
        "t10": 303.2,       # 10 cm depth soil temp (Kelvin)
        "moisture": 0.28,   # volumetric water content (m³/m³)
      }
    """
    if not soil_raw:
        return {
            "available":   False,
            "error":       "Soil data unavailable (API error or key not set)",
        }

    try:
        t0_k   = soil_raw.get("t0",   298.0)
        t10_k  = soil_raw.get("t10",  296.0)
        moist  = soil_raw.get("moisture", 0.25)
        dt_raw = soil_raw.get("dt", 0)
        obs_dt = (datetime.fromtimestamp(dt_raw, tz=timezone.utc).isoformat()
                  if dt_raw else None)

        t0_c  = round(t0_k  - 273.15, 1)
        t10_c = round(t10_k - 273.15, 1)

        # Soil moisture interpretation
        if moist < 0.10:
            moisture_status = "Very Dry — Irrigation critical"
        elif moist < 0.20:
            moisture_status = "Dry — Irrigation advisable"
        elif moist < 0.35:
            moisture_status = "Optimal"
        elif moist < 0.45:
            moisture_status = "Moist — Monitor waterlogging"
        else:
            moisture_status = "Saturated — Drainage needed"

        # Disease risk from soil moisture + temp
        soil_disease_risk = "Low"
        if moist > 0.30 and t10_c > 20:
            soil_disease_risk = "High — Conditions favour soil-borne pathogens"
        elif moist > 0.25 and t10_c > 18:
            soil_disease_risk = "Moderate — Monitor for root rots and damping-off"

        return {
            "available":                  True,
            "observed_at_utc":            obs_dt,
            "surface_temp_C":             t0_c,
            "depth_10cm_temp_C":          t10_c,
            "volumetric_moisture_m3_m3":  round(float(moist), 3),
            "moisture_pct":               round(float(moist) * 100, 1),
            "moisture_status":            moisture_status,
            "soil_disease_risk":          soil_disease_risk,
            "field_descriptions": {
                "surface_temp_C":    SOIL_FIELDS["t0"],
                "depth_10cm_temp_C": SOIL_FIELDS["t10"],
                "moisture":          SOIL_FIELDS["moisture"],
            },
        }

    except Exception as exc:
        log.error("Soil parse error: %s", exc)
        return {"available": False, "error": str(exc)}


# ── Climatological fallback ───────────────────────────────────────────────────

def _climatological_fallback(lat: float, lon: float, reason: str) -> dict:
    """
    Season + latitude based estimate when Agromonitoring is unreachable.
    Also synthesises plausible soil data.
    """
    month = datetime.now().month
    is_monsoon = 6 <= month <= 10
    is_summer  = 3 <= month <= 5
    is_winter  = month <= 2 or month == 12

    base_t = 38 - abs(lat - 15) * 0.5
    if is_winter:
        t_max, t_min, rh, rain_3d = base_t - 12, base_t - 22, 60, 2
        cloud = 30; moist = 0.18
    elif is_summer:
        t_max, t_min, rh, rain_3d = base_t + 3,  base_t - 8,  42, 3
        cloud = 20; moist = 0.12
    elif is_monsoon:
        t_max, t_min, rh, rain_3d = base_t - 4,  base_t - 12, 86, 28
        cloud = 82; moist = 0.38
    else:  # post-monsoon
        t_max, t_min, rh, rain_3d = base_t - 2,  base_t - 10, 72, 8
        cloud = 45; moist = 0.25

    t_now = round((t_max + t_min) / 2, 1)
    es    = 0.6108 * math.exp(17.27 * t_now / (t_now + 237.3))
    vpd   = round(max(0, es - es * (rh / 100)), 2)

    soil_risk = "High" if moist > 0.30 and t_now > 20 else "Low"

    return {
        "source":           "Climatological estimate (Agromonitoring unavailable)",
        "fallback_reason":  reason,
        "fetched_at":       datetime.now(timezone.utc).isoformat(),
        "fetched_at_ist":   datetime.now(IST).strftime("%Y-%m-%d %H:%M IST"),
        "latitude":  lat,  "longitude": lon,
        "city":      "",
        "temp_current_C":   t_now,
        "temp_max_C":       round(t_max, 1),
        "temp_min_C":       round(t_min, 1),
        "rh_morning_pct":   min(rh + 10, 100),
        "rh_afternoon_pct": max(rh - 15, 30),
        "rainfall_3day_mm": round(rain_3d, 1),
        "wind_speed_kmh":   12.0,
        "wind_deg":         0,
        "cloud_cover_pct":  float(cloud),
        "pressure_hPa":     1013.0,
        "visibility_m":     10000,
        "vpd_kPa":          vpd,
        "condition":        "Monsoon conditions" if is_monsoon else ("Hot & Dry" if is_summer else "Cool & Dry"),
        "weather_code":     500 if is_monsoon else 800,
        "cloud_descriptor": _cloud_descriptor(cloud),
        "wind_descriptor":  "Moderate",
        "rain_last_1h_mm":  0.0,
        "forecast_3day":    [],
        "fallback":         True,
        "soil": {
            "available":                  True,
            "observed_at_utc":            None,
            "surface_temp_C":             round(t_now + 2, 1),
            "depth_10cm_temp_C":          round(t_now, 1),
            "volumetric_moisture_m3_m3":  round(moist, 3),
            "moisture_pct":               round(moist * 100, 1),
            "moisture_status":            (
                "Saturated — Drainage needed" if moist > 0.38 else
                "Moist — Monitor waterlogging" if moist > 0.30 else
                "Optimal" if moist > 0.20 else "Dry — Irrigation advisable"
            ),
            "soil_disease_risk": soil_risk,
            "note": "Climatological estimate — actual soil sensor data unavailable",
        },
    }


# ── Descriptor helpers ────────────────────────────────────────────────────────

def _cloud_descriptor(pct: float) -> str:
    if pct >= 85: return "Overcast"
    if pct >= 60: return "Cloudy"
    if pct >= 30: return "Partly Cloudy"
    return "Clear"


def _wind_descriptor(kmh: float) -> str:
    if kmh < 10:  return "Calm"
    if kmh < 20:  return "Low"
    if kmh < 30:  return "Moderate"
    if kmh < 40:  return "Strong"
    return "Very Strong"


# ── Convenience alias (called by main.py) ─────────────────────────────────────
async def fetch_weather(lat: float, lon: float) -> dict:
    """Backwards-compatible alias used by main.py and the alert engine."""
    return await fetch_weather_and_soil(lat, lon)
