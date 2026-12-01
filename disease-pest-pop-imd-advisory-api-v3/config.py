"""
config.py — ICAR PoP API Configuration
─────────────────────────────────────────
All runtime settings in one place.
Copy .env.example to .env and fill in your keys.

Free API keys:
  Agromonitoring : https://agromonitoring.com/dashboard/register
  Groq           : https://console.groq.com
"""

import os
from pathlib import Path
from dotenv import load_dotenv

load_dotenv()  # 👈 This loads .env file

# ── Agromonitoring API ────────────────────────────────────────────────────────
# Get free key at: https://agromonitoring.com/dashboard/register
AGROMONITORING_API_KEY: str = os.getenv("AGROMONITORING_API_KEY", "YOUR_AGRO_KEY_HERE")

if AGROMONITORING_API_KEY == "YOUR_API_KEY_HERE":
    print("❌ .env NOT loaded")
else:
    print("✅ .env loaded successfully")
    print("API KEY:", AGROMONITORING_API_KEY)

# Agromonitoring endpoints
AGRO_BASE_URL         = "http://api.agromonitoring.com/agro/1.0"
AGRO_WEATHER_CURRENT  = f"{AGRO_BASE_URL}/weather"
AGRO_WEATHER_FORECAST = f"{AGRO_BASE_URL}/weather/forecast"
AGRO_SOIL_CURRENT     = f"{AGRO_BASE_URL}/soil"

# ── Groq API (LLM — Llama-3.3-70B) ──────────────────────────────────────────
# Get free key at: https://console.groq.com
GROQ_API_KEY: str = os.getenv("GROQ_API_KEY", "YOUR_GROQ_KEY_HERE")

# ── Cache settings ────────────────────────────────────────────────────────────
# Weather cache refreshes at 06:00 IST (= 00:30 UTC) daily
CACHE_REFRESH_HOUR_IST: int = 6
CACHE_REFRESH_MINUTE:   int = 0
CACHE_TTL_SECONDS:      int = 24 * 60 * 60   # 24h hard max

# Advisory cache TTL: IMD bulletins are issued every 5 days; 6h is safe
ADVISORY_CACHE_TTL_SECONDS: int = 6 * 3600

# ── HTTP settings ─────────────────────────────────────────────────────────────
HTTP_TIMEOUT_SECONDS: float = 12.0
HTTP_RETRIES:         int   = 2

# ── Data files ────────────────────────────────────────────────────────────────
CSV_PATH       = Path(__file__).parent / "ICAR_Universal_Trigger_Rules.csv"
GEOJSON_PATH   = Path(__file__).parent / "india_districts.geojson"

# ── App metadata ──────────────────────────────────────────────────────────────
APP_VERSION  = "3.0.0"
APP_TITLE    = "ICAR PoP — Pest & Disease Intelligence API"
DATA_VERSION = "ICAR Universal Trigger Rules Complete"


def validate_config() -> list[str]:
    """Return list of configuration warnings."""
    warnings = []
    if AGROMONITORING_API_KEY in ("YOUR_AGRO_KEY_HERE", "", None):
        warnings.append(
            "AGROMONITORING_API_KEY not set — weather will use climatological fallback. "
            "Get free key: https://agromonitoring.com/dashboard/register"
        )
    if GROQ_API_KEY in ("YOUR_GROQ_KEY_HERE", "", None):
        warnings.append(
            "GROQ_API_KEY not set — /advisory endpoint will not work. "
            "Get free key: https://console.groq.com"
        )
    return warnings
