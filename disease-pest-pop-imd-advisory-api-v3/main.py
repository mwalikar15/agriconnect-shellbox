"""
main.py — ICAR PoP + IMD Advisory Intelligence API v3.0.0
──────────────────────────────────────────────────────────
Two independent sub-systems, one FastAPI app:

  ┌─ SYSTEM A: ICAR PoP Pest & Disease Alerts ──────────────────────────┐
  │  Weather + Soil: Agromonitoring API (cached daily at 06:00 IST)      │
  │  Rules:          ICAR universal trigger rules                         │
  │  GET  /api/v1/alerts          weather-matched pest/disease alerts     │
  │  GET  /api/v1/weather         live weather + soil for lat/lon         │
  │  GET  /api/v1/zone            nearest district + trigger region       │
  │  GET  /api/v1/crops           all crops & families                    │
  │  GET  /api/v1/crops/zone      crops for a trigger region              │
  │  GET  /api/v1/districts       district centroids                      │
  │  GET  /api/v1/cache/stats     cache status & next 06:00 IST refresh   │
  │  DEL  /api/v1/cache           manual cache wipe                       │
  │  POST /api/v1/alerts/batch    batch alerts (up to 10 locations)       │
  └─────────────────────────────────────────────────────────────────────┘

  ┌─ SYSTEM B: IMD Advisory Pipeline ───────────────────────────────────┐
  │  Geo:        Nominatim reverse geocoding for advisory requests      │
  │  Fetch:      imdagrimet.gov.in PDF bulletins                        │
  │  Extract:    Groq Llama-3.3-70B → structured JSON (English only)    │
  │  GET  /lookup                  lat/lon → IMD state + district        │
  │  POST /lookup/batch            batch lookup (up to 50 points)        │
  │  GET  /advisory                Nominatim→PDF→Groq→JSON              │
  │  DEL  /advisory/cache          clear advisory cache                  │
  │  GET  /states                  all 37 IMD states                     │
  │  GET  /states/{code}           districts for a state                 │
  └─────────────────────────────────────────────────────────────────────┘

Free APIs used:
  Agromonitoring : https://agromonitoring.com  (weather + soil)
  Groq           : https://console.groq.com     (Llama-3.3-70B)
  IMD            : imdagrimet.gov.in            (advisory PDFs, public)
  Nominatim      : nominatim.openstreetmap.org  (reverse geocoding)
"""

import sys
import os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import asyncio
import logging
import time as _time
from contextlib import asynccontextmanager
from datetime import datetime, timezone
from typing import Optional

from fastapi import FastAPI, Query, HTTPException, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import HTMLResponse
from pydantic import BaseModel, Field

# ── System A imports ──────────────────────────────────────────────────────────
from cache           import weather_cache
from config          import APP_VERSION, APP_TITLE, DATA_VERSION, validate_config
from icar_pop_engine import engine as pop_engine
from scheduler       import create_scheduler
from weather_service import fetch_weather

# ── System B imports ──────────────────────────────────────────────────────────
from imd_geo        import lookup_imd_codes, _get_index
from imd_data       import (
    STATE_CODES,
    DISTRICT_CODES,
    lookup_imd_codes as lookup_nominatim_imd_codes,
)
from advisory_fetcher import fetch_advisory_text
from advisory_ai    import extract_advisory
from advisory_cache import get_cached, set_cached, invalidate as adv_invalidate, clear_all as adv_clear_all

# ── System D imports ──────────────────────────────────────────────────────────
from satellite_api import router as satellite_router

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s  %(levelname)-8s  %(name)s — %(message)s",
    datefmt="%Y-%m-%d %H:%M:%S",
)
log = logging.getLogger(__name__)


# ── Lifespan ──────────────────────────────────────────────────────────────────
@asynccontextmanager
async def lifespan(app: FastAPI):
    log.info("Starting %s v%s", APP_TITLE, APP_VERSION)

    for w in validate_config():
        log.warning("CONFIG: %s", w)

    # System A: load PoP dataset
    log.info("Loading ICAR PoP dataset …")
    pop_engine.load()
    log.info("✓ PoP engine ready — %d rules", len(pop_engine._df))

    # System A: start morning cache refresh scheduler
    scheduler = create_scheduler()
    scheduler.start()
    log.info("✓ Weather cache scheduler started (06:00 IST daily)")

    # System B: warm up spatial index (offline, ~50ms)
    log.info("Loading IMD district GeoJSON spatial index …")
    _get_index()
    log.info("✓ IMD geo index ready")

    yield

    scheduler.shutdown(wait=False)
    log.info("Shutdown complete.")


# ── App ───────────────────────────────────────────────────────────────────────
app = FastAPI(
    title=APP_TITLE,
    description=(
        "**Two integrated sub-systems:**\n\n"
        "**System A — ICAR PoP Pest & Disease Alerts**\n"
        "Provide lat/lon → live weather + soil (Agromonitoring, cached daily at 06:00 IST) "
        "→ ICAR universal trigger rules matched → ranked RED ALERT / YELLOW WATCH / ADVISORY "
        "with ETL, recommendation, IPM strategy and molecules.\n\n"
        "**System B — IMD Advisory Pipeline**\n"
        "Provide lat/lon → Nominatim state/district lookup → download IMD bulletin PDF "
        "→ Groq Llama-3.3-70B extracts structured JSON (weather forecast + crop advisories).\n\n"
        "**Free APIs:** Agromonitoring · Nominatim · Groq · IMD public endpoint"
    ),
    version=APP_VERSION,
    lifespan=lifespan,
    docs_url="/docs",
    redoc_url="/redoc",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(satellite_router)


# ══════════════════════════════════════════════════════════════════════════════
# PYDANTIC MODELS
# ══════════════════════════════════════════════════════════════════════════════

# ── System A models ───────────────────────────────────────────────────────────
class BatchLocation(BaseModel):
    lat:   float         = Field(..., ge=6.0, le=37.0)
    lon:   float         = Field(..., ge=68.0, le=97.0)
    label: Optional[str] = None

class BatchRequest(BaseModel):
    locations:     list[BatchLocation] = Field(..., max_length=10)
    crops:         Optional[list[str]] = None
    crop_families: Optional[list[str]] = None
    problem_type:  Optional[str]       = None
    min_risk:      int                  = Field(3, ge=1, le=5)
    limit:         int                  = Field(20, ge=1, le=100)

# ── System B models ───────────────────────────────────────────────────────────
class LocationResponse(BaseModel):
    latitude:      float
    longitude:     float
    state_code:    Optional[str] = None
    state_name:    Optional[str] = None
    district_code: Optional[str] = None
    district_name: Optional[str] = None
    match_type:    str           = "not_found"
    warning:       Optional[str] = None

class WeatherDay(BaseModel):
    day:               str
    rainfall_mm:       Optional[float] = None
    max_temp_c:        Optional[float] = None
    min_temp_c:        Optional[float] = None
    max_rh_pct:        Optional[float] = None
    min_rh_pct:        Optional[float] = None
    wind_speed_kmph:   Optional[float] = None
    cloud_cover_octa:  Optional[float] = None

class CropAdvisory(BaseModel):
    crop:           str
    stage:          Optional[str] = None
    pests_diseases: list[str]     = []
    advisories:     list[str]     = []

class AdvisoryResponse(BaseModel):
    latitude:            float
    longitude:           float
    state_name:          str
    district_name:       str
    bulletin_period:     Optional[str]      = None
    issued_date:         Optional[str]      = None
    issuing_authority:   Optional[str]      = None
    weather_summary:     Optional[str]      = None
    weather_forecast:    list[WeatherDay]   = []
    general_advisories:  list[str]          = []
    crop_advisories:     list[CropAdvisory] = []
    livestock_advisories: list[str]         = []
    extended_forecast:   Optional[str]      = None
    special_notes:       list[str]          = []
    advisory_url:        str                = ""
    match_type:          str                = "polygon"
    pipeline_ms:         Optional[float]    = None

class LocationItem(BaseModel):
    latitude:  float
    longitude: float

class BatchLookupRequest(BaseModel):
    locations: list[LocationItem] = Field(..., min_length=1, max_length=50)

class StateInfo(BaseModel):
    state_name:     str
    state_code:     str
    district_count: int
    districts:      dict[str, str]


# ══════════════════════════════════════════════════════════════════════════════
# SHARED HELPERS
# ══════════════════════════════════════════════════════════════════════════════

def _advisory_url(state: str, district: str) -> str:
    return (
        "https://imdagrimet.gov.in/Services/DistrictBulletin.php"
        f"?state={state}&district={district}&language=English"
    )

def _enrich_location(result: dict) -> LocationResponse:
    warning = None
    if result["match_type"] == "not_found":
        warning = "Coordinates appear to be outside India."
    elif result["match_type"] == "nearest_centroid":
        warning = "Matched to nearest district centroid (border/coastal point)."
    return LocationResponse(**result, warning=warning)

async def _resolve_nominatim_location(lat: float, lon: float) -> dict:
    try:
        result = await asyncio.to_thread(lookup_nominatim_imd_codes, lat, lon)
    except RuntimeError as exc:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"Failed to reverse-geocode coordinates: {exc}",
        ) from exc

    state_name = result.get("imd_state_name")
    district_name = result.get("imd_district_name")
    if not state_name or not district_name:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=(
                "Nominatim could not resolve these coordinates to a supported "
                "IMD state and district."
            ),
        )

    return {
        "latitude": lat,
        "longitude": lon,
        "state_code": result.get("state_code"),
        "state_name": state_name,
        "district_code": result.get("district_code"),
        "district_name": district_name,
        "match_type": "nominatim",
    }

def _coerce_advisory(raw: dict) -> dict:
    """Ensure list fields are actually lists."""
    for f in ("general_advisories", "livestock_advisories", "special_notes", "weather_forecast"):
        if f in raw and not isinstance(raw[f], list):
            raw[f] = [raw[f]] if raw[f] else []
    for ca in raw.get("crop_advisories", []):
        for k in ("pests_diseases", "advisories"):
            if k in ca and not isinstance(ca[k], list):
                ca[k] = [ca[k]] if ca[k] else []
    return raw


# ══════════════════════════════════════════════════════════════════════════════
# ROOT / HEALTH
# ══════════════════════════════════════════════════════════════════════════════

@app.get("/", response_class=HTMLResponse, include_in_schema=False)
async def root():
    rules = len(pop_engine._df) if pop_engine._df is not None else 45035
    idx   = _get_index()
    stats = weather_cache.stats()
    return f"""<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1">
  <title>ICAR PoP + IMD Advisory API v{APP_VERSION}</title>
  <link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@400;600&family=Outfit:wght@400;600;700&display=swap" rel="stylesheet">
  <style>
    :root{{--bg:#07100a;--s:#0e1a10;--s2:#132018;--green:#34a853;--gdim:#1d6b32;
           --gglow:rgba(52,168,83,.12);--amber:#fbbc04;--red:#ea4335;--blue:#4fc3f7;
           --text:#c6dbc6;--text2:#6b956b;--text3:#3d5a3d;--border:rgba(52,168,83,.18)}}
    *{{box-sizing:border-box;margin:0;padding:0}}
    body{{background:var(--bg);color:var(--text);font-family:'Outfit',sans-serif;padding:36px 22px}}
    .wrap{{max-width:960px;margin:0 auto}}
    h1{{font-size:22px;font-weight:700;color:var(--green);margin-bottom:3px}}
    .sub{{font-size:12px;color:var(--text2);margin-bottom:24px}}
    .grid4{{display:grid;grid-template-columns:repeat(4,1fr);gap:10px;margin-bottom:20px}}
    .stat{{background:var(--s);border:1px solid var(--border);border-radius:10px;padding:14px;text-align:center}}
    .sn{{font-family:'IBM Plex Mono',monospace;font-size:20px;font-weight:600;color:var(--green)}}
    .sl{{font-size:9px;color:var(--text3);text-transform:uppercase;letter-spacing:.8px;margin-top:4px}}
    .systems{{display:grid;grid-template-columns:1fr 1fr;gap:14px;margin-bottom:14px}}
    .card{{background:var(--s);border:1px solid var(--border);border-radius:12px;padding:20px 22px}}
    .card h2{{font-size:11px;color:var(--green);font-family:'IBM Plex Mono',monospace;letter-spacing:.8px;text-transform:uppercase;margin-bottom:12px}}
    .card.blue h2{{color:var(--blue)}}
    .ep{{display:flex;align-items:flex-start;gap:9px;padding:8px 10px;background:var(--s2);border-radius:6px;margin-bottom:6px;border-left:3px solid var(--gdim)}}
    .card.blue .ep{{border-left-color:#1565c0}}
    .m{{font-family:'IBM Plex Mono',monospace;font-size:10px;font-weight:600;color:var(--amber);background:rgba(251,188,4,.1);padding:2px 6px;border-radius:3px;flex-shrink:0;margin-top:1px}}
    .mD{{color:#64b5f6;background:rgba(100,181,246,.08)}}
    .path{{font-family:'IBM Plex Mono',monospace;font-size:11px;color:var(--text)}}
    .desc{{font-size:10px;color:var(--text2);margin-top:2px}}
    a{{color:var(--amber);text-decoration:none}} a:hover{{text-decoration:underline}}
    .btns{{display:flex;gap:8px;flex-wrap:wrap;margin-top:12px}}
    .btn{{padding:7px 14px;border-radius:7px;font-size:11px;font-family:'IBM Plex Mono',monospace;font-weight:600;
          border:1px solid var(--gdim);background:var(--gglow);color:var(--green);
          transition:all .15s;text-decoration:none;display:inline-block}}
    .btn:hover{{background:var(--gdim);color:#fff}}
    .btn-a{{border-color:var(--amber);background:rgba(251,188,4,.08);color:var(--amber)}}
    .btn-a:hover{{background:var(--amber);color:#000}}
    .pill{{display:inline-flex;align-items:center;gap:5px;padding:3px 9px;border-radius:10px;
           font-family:'IBM Plex Mono',monospace;font-size:10px;
           background:rgba(52,168,83,.1);border:1px solid rgba(52,168,83,.22);color:var(--green);margin-bottom:14px}}
    .dot{{width:6px;height:6px;border-radius:50%;background:var(--green);animation:blink 2s ease-in-out infinite}}
    @keyframes blink{{0%,100%{{opacity:1}}50%{{opacity:.3}}}}
    @media(max-width:700px){{.systems{{grid-template-columns:1fr}}.grid4{{grid-template-columns:1fr 1fr}}}}
  </style>
</head>
<body><div class="wrap">
  <h1>🌾 ICAR PoP + IMD Advisory Intelligence API</h1>
  <div class="sub">v{APP_VERSION} · Agromonitoring (weather+soil) · Groq Llama-3.3-70B · IMD Agrimet</div>

  <div class="pill"><span class="dot"></span>
    {stats['total_entries']} weather locations cached · {idx.shapes.__len__()} IMD districts · next refresh {stats['next_refresh_ist']}
  </div>

  <div class="grid4">
    <div class="stat"><div class="sn">{rules:,}</div><div class="sl">PoP Rules</div></div>
    <div class="stat"><div class="sn">27</div><div class="sl">Crops</div></div>
    <div class="stat"><div class="sn">{len(idx.shapes)}</div><div class="sl">IMD Districts</div></div>
    <div class="stat"><div class="sn">25</div><div class="sl">States</div></div>
    <div class="stat"><div class="sn">4,293</div><div class="sl">Agro. Rules</div></div>
  </div>

  <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:14px;margin-bottom:14px">
    <div class="card">
      <h2>System A — ICAR PoP Pest & Disease Alerts</h2>
      <div class="ep"><span class="m">GET</span><div>
        <div class="path"><a href="/api/v1/alerts?lat=26.85&lon=80.95">/api/v1/alerts</a></div>
        <div class="desc">Weather-matched alerts · lat, lon, crops, min_risk, limit</div>
      </div></div>
      <div class="ep"><span class="m">GET</span><div>
        <div class="path"><a href="/api/v1/weather?lat=26.85&lon=80.95">/api/v1/weather</a></div>
        <div class="desc">Live weather + soil (Agromonitoring, cached 06:00 IST)</div>
      </div></div>
      <div class="ep"><span class="m">GET</span><div>
        <div class="path"><a href="/api/v1/zone?lat=26.85&lon=80.95">/api/v1/zone</a></div>
        <div class="desc">Nearest district + universal trigger region</div>
      </div></div>
      <div class="ep"><span class="m">GET</span><div>
        <div class="path"><a href="/api/v1/crops">/api/v1/crops</a></div>
        <div class="desc">All crops + crop families</div>
      </div></div>
      <div class="ep"><span class="m">GET</span><div>
        <div class="path"><a href="/api/v1/districts">/api/v1/districts</a></div>
        <div class="desc">District centroids with coordinates</div>
      </div></div>
      <div class="ep"><span class="m">GET</span><div>
        <div class="path"><a href="/api/v1/cache/stats">/api/v1/cache/stats</a></div>
        <div class="desc">Cache status + next morning refresh</div>
      </div></div>
      <div class="ep"><span class="m mD">DEL</span><div>
        <div class="path">/api/v1/cache</div>
        <div class="desc">Manual cache wipe (all or single location)</div>
      </div></div>
      <div class="ep"><span class="m mD">POST</span><div>
        <div class="path">/api/v1/alerts/batch</div>
        <div class="desc">Batch alerts — up to 10 locations per request</div>
      </div></div>
    </div>

    <div class="card blue">
      <h2>System B — IMD Advisory Pipeline</h2>
      <div class="ep"><span class="m">GET</span><div>
        <div class="path"><a href="/lookup?lat=15.3466&lon=76.1464">/lookup</a></div>
        <div class="desc">Offline PIP — lat/lon → IMD state + district (714 districts)</div>
      </div></div>
      <div class="ep"><span class="m mD">POST</span><div>
        <div class="path">/lookup/batch</div>
        <div class="desc">Batch lookup — up to 50 points</div>
      </div></div>
      <div class="ep"><span class="m">GET</span><div>
        <div class="path"><a href="/advisory?lat=15.3466&lon=76.1464">/advisory</a></div>
        <div class="desc">3-step: PIP → IMD PDF → Groq Llama-3.3-70B → structured JSON</div>
      </div></div>
      <div class="ep"><span class="m mD">DEL</span><div>
        <div class="path">/advisory/cache</div>
        <div class="desc">Clear advisory cache</div>
      </div></div>
      <div class="ep"><span class="m">GET</span><div>
        <div class="path"><a href="/states">/states</a></div>
        <div class="desc">All 37 IMD states</div>
      </div></div>
      <div class="ep"><span class="m">GET</span><div>
        <div class="path">/states/{{code}}</div>
        <div class="desc">Districts for a state by code (e.g. /states/08)</div>
      </div></div>
    </div>
  </div>

    <div class="card" style="border-color:rgba(52,168,83,.25); margin-bottom:14px">
      <h2 style="color:var(--green)">System D — Satellite NDVI Engine</h2>
      <div class="ep"><span class="m">GET</span><div>
        <div class="path"><a href="/api/ndvi-tile-url">/api/ndvi-tile-url</a></div>
        <div class="desc">Generates XYZ tile URL for Leaflet NDVI rendering</div>
      </div></div>
      <div class="ep"><span class="m">GET</span><div>
        <div class="path"><a href="/api/ndvi-at-point?lat=26.85&lng=80.95">/api/ndvi-at-point</a></div>
        <div class="desc">Fetches exact Sentinel-2 composite NDVI value on click</div>
      </div></div>
      <div class="ep"><span class="m mD">POST</span><div>
        <div class="path">/api/farmers-ndvi</div>
        <div class="desc">Fetches NDVI for a list of farmers based on their boundary or point location</div>
      </div></div>
      <div class="ep"><span class="m mD">POST</span><div>
        <div class="path">/api/farmer-ndvi</div>
        <div class="desc">Fetches NDVI for a single farmer based on their boundary or point location</div>
      </div></div>
    </div>

    <div class="card" style="border-color:rgba(251,188,4,.25)">
      <h2 style="color:var(--amber)">System C — Agronomy PoP Schedule</h2>
      <div class="ep"><span class="m">GET</span><div>
        <div class="path"><a href="/agronomy/crops">/agronomy/crops</a></div>
        <div class="desc">20 crops with icon, languages, max DAS, stage summary</div>
      </div></div>
      <div class="ep"><span class="m">GET</span><div>
        <div class="path">/agronomy/crops/{{crop}}/stages</div>
        <div class="desc">Growth stages with DAS ranges &amp; activity counts</div>
      </div></div>
      <div class="ep"><span class="m">GET</span><div>
        <div class="path"><a href="/agronomy/schedule/PADDY?das_min=0&das_max=28">/agronomy/schedule/{{crop}}</a></div>
        <div class="desc">Full schedule — filter by stage, activity, DAS range, sowing date</div>
      </div></div>
      <div class="ep"><span class="m">GET</span><div>
        <div class="path">/agronomy/today/{{crop}}?sowing_date=YYYY-MM-DD</div>
        <div class="desc">Today's tasks — mirrors dashboard TODAY panel</div>
      </div></div>
      <div class="ep"><span class="m">GET</span><div>
        <div class="path">/agronomy/progress/{{crop}}?sowing_date=YYYY-MM-DD</div>
        <div class="desc">Crop progress: DAS, stage, %, completed/upcoming tasks</div>
      </div></div>
      <div class="ep"><span class="m">GET</span><div>
        <div class="path">/agronomy/schedule/{{crop}}/weekly?stage=Tillering</div>
        <div class="desc">Activities grouped by week — mirrors dashboard weekly view</div>
      </div></div>
      <div class="ep"><span class="m">GET</span><div>
        <div class="path">/agronomy/stage/{{crop}}?das=35</div>
        <div class="desc">Which growth stage at a given DAS or sowing date?</div>
      </div></div>
      <div class="ep"><span class="m">GET</span><div>
        <div class="path"><a href="/agronomy/search?q=blast&crop=PADDY">/agronomy/search?q=blast</a></div>
        <div class="desc">Full-text search across 4,293 activity descriptions</div>
      </div></div>
    </div>

  </div>

  <div class="btns">
    <a class="btn btn-a" href="/docs">📖 Swagger UI</a>
    <a class="btn btn-a" href="/redoc">📘 ReDoc</a>
    <a class="btn" href="/api/v1/alerts?lat=26.85&lon=80.95&limit=5">PoP Alerts →</a>
    <a class="btn" href="/api/v1/weather?lat=26.85&lon=80.95">Weather+Soil →</a>
    <a class="btn" href="/lookup?lat=15.3466&lon=76.1464">IMD Lookup →</a>
    <a class="btn" href="/health">Health →</a>
  </div>
</div></body></html>"""


@app.get("/health", tags=["Info"])
async def health():
    """Server health, loaded rules, cache summary."""
    stats = weather_cache.stats()
    idx   = _get_index()
    return {
        "status":     "ok",
        "version":    APP_VERSION,
        "systems": {
            "icar_pop": {
                "rules_loaded": len(pop_engine._df) if pop_engine._df is not None else 0,
                "data_version": DATA_VERSION,
            },
            "imd_advisory": {
                "districts_loaded": len(idx.shapes),
                "geo_source": "india_districts.geojson (offline)",
            },
        },
        "weather_cache": {
            "entries":          stats["total_entries"],
            "next_refresh_ist": stats["next_refresh_ist"],
            "schedule":         stats["refresh_schedule"],
        },
        "timestamp": datetime.now(timezone.utc).isoformat(),
    }


# ══════════════════════════════════════════════════════════════════════════════
# SYSTEM A — ICAR PoP ENDPOINTS
# ══════════════════════════════════════════════════════════════════════════════

@app.get("/api/v1/alerts", tags=["System A — ICAR PoP"])
async def get_alerts(
    lat: float = Query(..., ge=6.0, le=37.0,   description="Latitude  (India 6–37°N)"),
    lon: float = Query(..., ge=68.0, le=97.0,  description="Longitude (India 68–97°E)"),
    crops: Optional[str]        = Query(None,  description="Comma-separated crops, e.g. `Rice,Wheat`"),
    crop_families: Optional[str] = Query(None, description="Cereal, Pulse, Vegetable, Cash Crop, Fruit, Spice, Plantation"),
    problem_type: Optional[str] = Query(None,  description="`Disease` or `Pest`"),
    min_risk: int  = Query(3, ge=1, le=5,      description="Min ICAR risk score 1–5 (default 3)"),
    limit:    int  = Query(50, ge=1, le=200,   description="Max alerts returned (default 50)"),
):
    """
    ## ICAR PoP — weather-triggered pest & disease alerts

    1. `lat/lon` → nearest district + trigger region
    2. Weather + soil fetched from Agromonitoring (cached until 06:00 IST)
    3. Matched against ICAR universal trigger rules → ranked RED ALERT / YELLOW WATCH / ADVISORY
    """
    crops_list    = [c.strip() for c in crops.split(",")]          if crops          else None
    families_list = [f.strip() for f in crop_families.split(",")]  if crop_families  else None

    weather = await fetch_weather(lat, lon)
    result  = pop_engine.match_alerts(
        lat=lat, lon=lon, weather=weather,
        crops=crops_list, crop_families=families_list,
        problem_type=problem_type, min_risk=min_risk, limit=limit,
    )
    return {
        "request": {
            "lat": lat, "lon": lon,
            "filters": {"crops": crops_list, "crop_families": families_list,
                        "problem_type": problem_type, "min_risk": min_risk, "limit": limit},
        },
        **result,
        "meta": {
            "pop_version":      DATA_VERSION,
            "weather_source":   weather.get("source"),
            "weather_fallback": weather.get("fallback", False),
            "cache_hit":        weather.get("cache_hit", False),
            "fetched_at_ist":   weather.get("fetched_at_ist", ""),
            "generated_at":     datetime.now(timezone.utc).isoformat(),
            "docs": "/docs",
        },
    }


@app.get("/api/v1/weather", tags=["System A — ICAR PoP"])
async def get_weather(
    lat: float = Query(..., ge=6.0, le=37.0,  description="Latitude"),
    lon: float = Query(..., ge=68.0, le=97.0, description="Longitude"),
    refresh: bool = Query(False, description="Force re-fetch (bypass cache)"),
):
    """
    ## Live weather + soil data (Agromonitoring)

    Returns current weather AND soil temperature/moisture for any India lat/lon.
    Data is cached from 06:00 IST and refreshed each morning.
    Pass `?refresh=true` to force an immediate re-fetch.
    """
    if refresh:
        weather_cache.invalidate(lat, lon)
    weather = await fetch_weather(lat, lon)
    geo     = pop_engine.get_zone_for_latlon(lat, lon)
    return {
        "request": {"lat": lat, "lon": lon, "force_refresh": refresh},
        "geo":     geo,
        "weather": {k: v for k, v in weather.items() if k != "soil"},
        "soil":    weather.get("soil", {"available": False}),
        "cache": {
            "hit":              weather.get("cache_hit", False),
            "fetched_at_ist":   weather.get("fetched_at_ist", ""),
            "next_refresh_ist": weather_cache.stats()["next_refresh_ist"],
        },
        "meta": {
            "weather_source": weather.get("source"),
            "fallback":       weather.get("fallback", False),
            "generated_at":   datetime.now(timezone.utc).isoformat(),
        },
    }


@app.get("/api/v1/zone", tags=["System A — ICAR PoP"])
async def get_zone(
    lat: float = Query(..., ge=6.0, le=37.0),
    lon: float = Query(..., ge=68.0, le=97.0),
    n:   int   = Query(3, ge=1, le=10, description="Nearest districts to return"),
):
    """Map lat/lon → nearest district + broad trigger region (NW/CE/E/S/W)."""
    nearest = pop_engine.nearest_districts(lat, lon, n=n)
    zone    = nearest.iloc[0]["zone"]
    return {
        "request":            {"lat": lat, "lon": lon},
        "matched_zone":       zone,
        "agro_climatic_zone": nearest.iloc[0]["agro_climatic_zone"],
        "nearest_districts":  nearest[
            ["state", "district", "zone", "agro_climatic_zone", "latitude", "longitude", "dist_km"]
        ].to_dict("records"),
        "crops_in_zone": pop_engine.get_crops_for_zone(zone),
        "meta": {"generated_at": datetime.now(timezone.utc).isoformat()},
    }


@app.get("/api/v1/crops", tags=["System A — ICAR PoP"])
async def list_crops():
    """All crops and crop families in the ICAR universal trigger rules."""
    return {
        "crops":         pop_engine.get_all_crops(),
        "crop_families": pop_engine.get_all_crop_families(),
        "count":         len(pop_engine.get_all_crops()),
    }


@app.get("/api/v1/crops/zone", tags=["System A — ICAR PoP"])
async def crops_by_zone(zone: str = Query(..., description="Zone: NW, CE, E, S, W")):
    """Crops monitored in a broad trigger region."""
    zone = zone.upper().strip()
    if zone not in ("NW", "CE", "E", "S", "W"):
        raise HTTPException(400, detail="zone must be one of: NW, CE, E, S, W")
    crops = pop_engine.get_crops_for_zone(zone)
    return {"zone": zone, "crops": crops, "count": len(crops)}


@app.get("/api/v1/districts", tags=["System A — ICAR PoP"])
async def list_pop_districts(
    state: Optional[str] = Query(None, description="Filter by state"),
    zone:  Optional[str] = Query(None, description="Filter by zone: NW, CE, E, S, W"),
):
    """District centroids with coordinates and broad trigger region."""
    districts = pop_engine.get_districts()
    if state:
        districts = [d for d in districts if d["state"].lower() == state.lower()]
    if zone:
        districts = [d for d in districts if d["zone"].upper() == zone.upper()]
    return {"districts": districts, "count": len(districts)}


@app.get("/api/v1/cache/stats", tags=["System A — ICAR PoP"])
async def cache_stats():
    """Weather/soil cache status: entries, ages, next 06:00 IST refresh."""
    return weather_cache.stats()


@app.delete("/api/v1/cache", tags=["System A — ICAR PoP"])
async def clear_weather_cache(
    lat: Optional[float] = Query(None, description="Wipe only this lat (pair with lon)"),
    lon: Optional[float] = Query(None, description="Wipe only this lon (pair with lat)"),
):
    """Manually wipe the weather/soil cache (all entries or a single location)."""
    if lat is not None and lon is not None:
        removed = weather_cache.invalidate(lat, lon)
        return {"cleared": removed, "message": f"Location {lat},{lon} removed" if removed else "Not in cache"}
    count = weather_cache.clear()
    return {"cleared": True, "entries_removed": count,
            "message": f"All {count} cache entries wiped."}


@app.post("/api/v1/alerts/batch", tags=["System A — ICAR PoP"])
async def batch_alerts(body: BatchRequest):
    """
    Get weather-matched alerts for **up to 10 farm locations** in one call.

    ```json
    {"locations":[{"lat":26.85,"lon":80.95,"label":"Lucknow"},
                  {"lat":13.08,"lon":77.59,"label":"Bengaluru"}],
     "crops":["Rice","Tomato"],"min_risk":4}
    ```
    """
    results = []
    for loc in body.locations:
        weather = await fetch_weather(loc.lat, loc.lon)
        result  = pop_engine.match_alerts(
            lat=loc.lat, lon=loc.lon, weather=weather,
            crops=body.crops, crop_families=body.crop_families,
            problem_type=body.problem_type,
            min_risk=body.min_risk, limit=body.limit,
        )
        results.append({
            "label":     loc.label or f"{loc.lat},{loc.lon}",
            "lat":       loc.lat,
            "lon":       loc.lon,
            "cache_hit": weather.get("cache_hit", False),
            **result,
        })
    return {
        "batch_count": len(results),
        "results":     results,
        "meta": {"pop_version": DATA_VERSION, "generated_at": datetime.now(timezone.utc).isoformat()},
    }


# ══════════════════════════════════════════════════════════════════════════════
# SYSTEM B — IMD ADVISORY ENDPOINTS
# ══════════════════════════════════════════════════════════════════════════════

@app.get("/lookup", response_model=LocationResponse,
         summary="Lat/lon → IMD state & district (offline PIP)",
         tags=["System B — IMD Advisory"])
def lookup(
    lat: float = Query(..., ge=-90,  le=90,  description="Latitude"),
    lon: float = Query(..., ge=-180, le=180, description="Longitude"),
):
    """
    Offline GeoJSON point-in-polygon — resolves any lat/lon to its IMD
    state + district in under 1ms with zero network calls.
    Covers all 714 IMD districts across 37 states.
    """
    return _enrich_location(lookup_imd_codes(lat, lon))


@app.post("/lookup/batch", response_model=list[LocationResponse],
          summary="Batch lat/lon lookup (up to 50 points)",
          tags=["System B — IMD Advisory"])
def lookup_batch(body: BatchLookupRequest):
    """Resolve up to 50 lat/lon points to IMD districts in one call."""
    return [_enrich_location(lookup_imd_codes(i.latitude, i.longitude))
            for i in body.locations]


@app.get("/advisory", response_model=AdvisoryResponse,
         summary="IMD advisory: lat/lon → PDF → Groq JSON (3 steps)",
         tags=["System B — IMD Advisory"])
async def get_advisory(
    lat: float = Query(..., ge=-90,  le=90,  description="Latitude  (e.g. 15.3466)"),
    lon: float = Query(..., ge=-180, le=180, description="Longitude (e.g. 76.1464)"),
):
    """
    ## IMD Advisory — 3-step pipeline

    **Step 1** — Nominatim reverse geocoding: lat/lon → IMD state + district

    **Step 2** — Download advisory PDF from `imdagrimet.gov.in` (~2–5s)

    **Step 3** — Groq Llama-3.3-70B extracts structured JSON (~2–4s):
    - `weather_forecast` — 5-day daily forecast (temp, RH, rain, wind, cloud)
    - `crop_advisories` — per-crop stage, pest/disease, recommended actions
    - `general_advisories` — blanket farm advisories
    - `livestock_advisories`

    **Output is always English JSON.** Advisory responses are cached for 6 hours.
    """
    t0 = _time.perf_counter()

    # ── Step 1: Nominatim reverse geocoding ─────────────────────────────────
    loc           = await _resolve_nominatim_location(lat, lon)
    state_name    = loc["state_name"]
    district_name = loc["district_name"]
    log.info("[advisory] Step 1 Nominatim → %s / %s", state_name, district_name)

    # ── Cache check ───────────────────────────────────────────────────────────
    cached = get_cached(state_name, district_name, "English")
    if cached:
        log.info("[advisory] Cache HIT: %s/%s", state_name, district_name)
        return AdvisoryResponse(**cached)

    # ── Step 2: Fetch IMD advisory PDF ───────────────────────────────────────
    try:
        raw_text = await fetch_advisory_text(state_name, district_name, "English")
        log.info("[advisory] Step 2 Fetched %d chars from IMD in %.2fs",
                 len(raw_text), _time.perf_counter() - t0)
    except Exception as exc:
        raise HTTPException(
            status_code=502,
            detail=f"Failed to fetch advisory from IMD: {exc}"
        )

    # ── Step 3: Groq Llama extraction ────────────────────────────────────────
    t1 = _time.perf_counter()
    try:
        structured = await asyncio.to_thread(extract_advisory, raw_text)
        log.info("[advisory] Step 3 Groq extraction in %.2fs", _time.perf_counter() - t1)
    except Exception as exc:
        raise HTTPException(
            status_code=500,
            detail=f"LLM extraction failed: {exc}"
        )

    structured = _coerce_advisory(structured)

    # ── Build response ────────────────────────────────────────────────────────
    crop_advisories = [
        CropAdvisory(
            crop=ca.get("crop", ""),
            stage=ca.get("stage"),
            pests_diseases=ca.get("pests_diseases", []),
            advisories=ca.get("advisories", []),
        )
        for ca in structured.get("crop_advisories", [])
    ]

    weather_forecast = [
        WeatherDay(**{k: v for k, v in day.items() if k in WeatherDay.model_fields})
        for day in structured.get("weather_forecast", [])
        if isinstance(day, dict)
    ]

    pipeline_ms = round((_time.perf_counter() - t0) * 1000, 1)

    response = AdvisoryResponse(
        latitude=lat, longitude=lon,
        state_name=state_name, district_name=district_name,
        bulletin_period=structured.get("bulletin_period"),
        issued_date=structured.get("issued_date"),
        issuing_authority=structured.get("issuing_authority"),
        weather_summary=structured.get("weather_summary"),
        weather_forecast=weather_forecast,
        general_advisories=structured.get("general_advisories", []),
        crop_advisories=crop_advisories,
        livestock_advisories=structured.get("livestock_advisories", []),
        extended_forecast=structured.get("extended_forecast"),
        special_notes=structured.get("special_notes", []),
        advisory_url=_advisory_url(state_name, district_name),
        match_type=loc["match_type"],
        pipeline_ms=pipeline_ms,
    )

    set_cached(state_name, district_name, "English", response.model_dump())
    log.info("[advisory] Done in %.2fs [%s/%s]", _time.perf_counter() - t0,
             state_name, district_name)
    return response


@app.delete("/advisory/cache",
            summary="Clear advisory response cache",
            tags=["System B — IMD Advisory"])
def clear_advisory_cache(
    state:    Optional[str] = Query(None),
    district: Optional[str] = Query(None),
):
    """Clear cached advisory JSON. No params = clear all."""
    if state and district:
        adv_invalidate(state, district, "English")
        return {"cleared": f"{state}/{district}"}
    adv_clear_all()
    return {"cleared": "all"}


@app.get("/states", tags=["System B — IMD Advisory"],
         summary="All IMD states with district counts")
def list_states():
    return [
        {"state_name": n, "state_code": c,
         "district_count": len(DISTRICT_CODES.get(c, {}))}
        for n, c in sorted(STATE_CODES.items(), key=lambda x: x[1])
    ]


@app.get("/states/{state_code}", response_model=StateInfo,
         tags=["System B — IMD Advisory"],
         summary="Districts for a state by IMD code")
def get_state(state_code: str):
    """Returns all districts for the given IMD state code (e.g. `08` for Karnataka)."""
    state_code = state_code.zfill(2)
    state_name = next((n for n, c in STATE_CODES.items() if c == state_code), None)
    if not state_name:
        raise HTTPException(404, detail=f"State code '{state_code}' not found.")
    districts = DISTRICT_CODES.get(state_code, {})
    return StateInfo(state_name=state_name, state_code=state_code,
                     district_count=len(districts), districts=districts)


# ══════════════════════════════════════════════════════════════════════════════
# SYSTEM C — AGRONOMY PoP SCHEDULE ENDPOINTS
# ══════════════════════════════════════════════════════════════════════════════
# Data: Indian_Crops_PoP.csv (4,293 rows, 20 crops, 8 activity types)
# Features mirror the POP Agronomy Management Dashboard:
#   - crop + sowing date → DAS-aware schedule
#   - stage navigation (Vegetative → Flowering → Fruiting → Harvesting …)
#   - today's tasks with calendar dates
#   - weekly grouped activities
#   - full-text search across descriptions
# ──────────────────────────────────────────────────────────────────────────────

from datetime import date as _date
from pop_agronomy_engine import agronomy_engine, STAGE_ICONS as _STAGE_ICONS, CROP_ICONS as _CROP_ICONS


# ── Models ────────────────────────────────────────────────────────────────────

class SowingDateRequest(BaseModel):
    crop:         str        = Field(..., description="Crop name e.g. PADDY, WHEAT, TOMATO")
    sowing_date:  _date      = Field(..., description="Sowing / transplanting date (YYYY-MM-DD)")
    language:     str        = Field("ENGLISH", description="Language (currently ENGLISH)")


# ── Startup: load agronomy engine ────────────────────────────────────────────
# We patch the existing lifespan by loading during app startup via a route
# side-effect.  Clean approach: call load() in a @app.on_event but since we
# already have the lifespan context manager, we add the load call there via
# monkey-patching the existing module-level singleton instead.
# Actually: engine is loaded lazily on first request via the _ensure_loaded()
# guard below, so startup time is not impacted.

def _agro_ensure() -> None:
    if agronomy_engine._df is None:
        agronomy_engine.load()
        log.info("✓ Agronomy PoP engine ready — %d rows", len(agronomy_engine._df))


# ── Reference endpoints ───────────────────────────────────────────────────────

@app.get(
    "/agronomy/crops",
    tags=["System C — Agronomy PoP"],
    summary="All 20 crops with icon, languages, max DAS, and stage summary",
)
async def agro_crops():
    """
    Returns all crops available in the Agronomy PoP dataset.

    Each entry includes:
    - `crop` name, `icon` emoji
    - `languages` available
    - `max_das` (maximum Days After Sowing in the schedule)
    - `stages` list with DAS range and activity count per stage
    """
    _agro_ensure()
    return {
        "crops": agronomy_engine.crops(),
        "count": len(agronomy_engine.crops()),
        "activity_types": agronomy_engine.activities(),
    }


@app.get(
    "/agronomy/crops/{crop}/stages",
    tags=["System C — Agronomy PoP"],
    summary="Growth stages for a crop with DAS ranges",
)
async def agro_stages(
    crop:     str = "PADDY",
    language: str = Query("ENGLISH", description="Language"),
):
    """
    Returns all growth stages for a crop sorted by DAS (Days After Sowing).

    Each stage includes `min_das`, `max_das`, `icon`, and `activity_count`.
    """
    _agro_ensure()
    crop = crop.upper()
    stages = agronomy_engine.stages(crop, language)
    if not stages:
        raise HTTPException(404, detail=f"Crop '{crop}' not found in PoP dataset.")
    return {
        "crop":     crop,
        "language": language,
        "icon":     _CROP_ICONS.get(crop, "🌾"),
        "stages":   stages,
    }


@app.get(
    "/agronomy/activities",
    tags=["System C — Agronomy PoP"],
    summary="All activity / category types in the PoP dataset",
)
async def agro_activities():
    """Returns the 8 activity category types used across all crops."""
    _agro_ensure()
    return {"activities": agronomy_engine.activities()}


# ── Core schedule endpoint ────────────────────────────────────────────────────

@app.get(
    "/agronomy/schedule/{crop}",
    tags=["System C — Agronomy PoP"],
    summary="Full or filtered PoP schedule for a crop",
)
async def agro_schedule(
    crop:         str            = "PADDY",
    language:     str            = Query("ENGLISH", description="Language"),
    stage:        Optional[str]  = Query(None, description="Filter by stage name, e.g. Vegetative"),
    activity:     Optional[str]  = Query(None, description="Filter by activity type, e.g. 'Insect Management'"),
    das_min:      Optional[int]  = Query(None, ge=0, description="Minimum DAS"),
    das_max:      Optional[int]  = Query(None, ge=0, description="Maximum DAS"),
    sowing_date:  Optional[_date]= Query(None, description="Sowing date (YYYY-MM-DD) — adds calendar_date & status to each row"),
    limit:        int            = Query(200, ge=1, le=1000, description="Max rows returned"),
    offset:       int            = Query(0,   ge=0,           description="Pagination offset"),
):
    """
    ## Agronomy PoP schedule — the core endpoint

    Returns DAS-ordered agronomic activities for a crop.
    Mirrors the **stage activities panel** of the POP Dashboard.

    **With `sowing_date`**, each activity row gains:
    - `calendar_date` — actual calendar date for that DAS
    - `days_from_today` — days until/since (negative = past)
    - `status` — `"past"` | `"today"` | `"upcoming"`

    **Filter examples:**
    ```
    /agronomy/schedule/PADDY?stage=Tillering
    /agronomy/schedule/WHEAT?activity=Disease+Management&das_min=30&das_max=60
    /agronomy/schedule/TOMATO?sowing_date=2026-01-15&stage=Flowering
    ```
    """
    _agro_ensure()
    result = agronomy_engine.schedule(
        crop=crop, language=language,
        stage=stage, activity=activity,
        das_min=das_min, das_max=das_max,
        sowing_date=sowing_date,
        limit=limit, offset=offset,
    )
    if result["total"] == 0 and not stage and not activity:
        raise HTTPException(404, detail=f"Crop '{crop.upper()}' not found in PoP dataset.")
    return result


# ── Today's tasks ─────────────────────────────────────────────────────────────

@app.get(
    "/agronomy/today/{crop}",
    tags=["System C — Agronomy PoP"],
    summary="Today's agronomic tasks for a crop given a sowing date",
)
async def agro_today(
    crop:        str   = "PADDY",
    sowing_date: _date = Query(..., description="Sowing / transplanting date (YYYY-MM-DD)"),
    language:    str   = Query("ENGLISH", description="Language"),
):
    """
    ## Today's tasks — mirrors the **TODAY'S TASKS PANEL** in the dashboard

    Calculates DAS = today − sowing_date and returns all activities
    scheduled for exactly that DAS.

    Returns:
    - `das` — current Days After Sowing
    - `current_stage` — which growth stage today falls in
    - `tasks_count` — number of tasks due today
    - `items` — list of today's activities
    """
    _agro_ensure()
    return agronomy_engine.today_tasks(crop, sowing_date, language)


# ── Progress / summary ────────────────────────────────────────────────────────

@app.get(
    "/agronomy/progress/{crop}",
    tags=["System C — Agronomy PoP"],
    summary="Crop progress dashboard: DAS, stage, % complete, task counts",
)
async def agro_progress(
    crop:        str   = "PADDY",
    sowing_date: _date = Query(..., description="Sowing / transplanting date (YYYY-MM-DD)"),
    language:    str   = Query("ENGLISH", description="Language"),
):
    """
    ## Crop progress summary — mirrors the **stat boxes** in the dashboard

    Returns:
    - `das` — Days After Sowing (today)
    - `max_das` — total crop duration
    - `progress_pct` — percentage through the crop cycle
    - `days_remaining`
    - `current_stage` + `stage_icon`
    - `today_tasks` / `completed_tasks` / `upcoming_tasks`
    - `stages` — full stage list with DAS ranges
    """
    _agro_ensure()
    return agronomy_engine.progress(crop, sowing_date, language)


# ── Weekly grouped activities ─────────────────────────────────────────────────

@app.get(
    "/agronomy/schedule/{crop}/weekly",
    tags=["System C — Agronomy PoP"],
    summary="Stage activities grouped by week (mirrors dashboard groupedActivities)",
)
async def agro_weekly(
    crop:        str            = "PADDY",
    stage:       str            = Query(..., description="Stage name e.g. Tillering"),
    language:    str            = Query("ENGLISH", description="Language"),
    sowing_date: Optional[_date]= Query(None, description="Sowing date — adds calendar dates"),
):
    """
    ## Weekly grouped activities — mirrors the **Week N · DAS X–Y** sections

    Returns activities for the selected stage grouped by week number,
    exactly matching the dashboard's `groupedActivities` computed property.

    Each group has:
    - `week` — week number
    - `label` — e.g. `"Week 2  ·  DAS 7–13"`
    - `items` — activity rows (with calendar dates if `sowing_date` provided)
    """
    _agro_ensure()
    groups = agronomy_engine.weekly_groups(crop, stage, language, sowing_date)
    if not groups:
        raise HTTPException(
            404,
            detail=f"No activities found for crop='{crop.upper()}' stage='{stage}'."
        )
    return {
        "crop":     crop.upper(),
        "stage":    stage,
        "language": language,
        "icon":     _CROP_ICONS.get(crop.upper(), "🌾"),
        "stage_icon": _STAGE_ICONS.get(stage, "🌱"),
        "groups":   groups,
        "total_activities": sum(len(g["items"]) for g in groups),
    }


# ── Current stage lookup ──────────────────────────────────────────────────────

@app.get(
    "/agronomy/stage/{crop}",
    tags=["System C — Agronomy PoP"],
    summary="Which growth stage is the crop in at a given DAS or sowing date?",
)
async def agro_current_stage(
    crop:        str            = "PADDY",
    sowing_date: Optional[_date]= Query(None, description="Sowing date — auto-computes DAS from today"),
    das:         Optional[int]  = Query(None, ge=0, description="Explicit DAS (overrides sowing_date)"),
    language:    str            = Query("ENGLISH"),
):
    """
    Determine which growth stage a crop is currently in.

    Pass either `sowing_date` (auto-computes DAS = today − sowing_date)
    or explicit `das`. Returns `current_stage`, `icon`, and all stages.
    """
    _agro_ensure()
    if das is None and sowing_date is None:
        raise HTTPException(400, detail="Provide either 'sowing_date' or 'das'.")
    effective_das = das if das is not None else max(0, (_date.today() - sowing_date).days)
    result = agronomy_engine.current_stage(crop, effective_das, language)
    result["stages"] = agronomy_engine.stages(crop, language)
    return result


# ── Search ────────────────────────────────────────────────────────────────────

@app.get(
    "/agronomy/search",
    tags=["System C — Agronomy PoP"],
    summary="Full-text search across all PoP activity descriptions",
)
async def agro_search(
    q:        str           = Query(..., min_length=2, description="Search term, e.g. 'blast' or 'irrigation'"),
    crop:     Optional[str] = Query(None, description="Restrict to a specific crop"),
    activity: Optional[str] = Query(None, description="Restrict to an activity type"),
    limit:    int           = Query(50, ge=1, le=200),
):
    """
    Full-text search across 4,293 agronomy activity descriptions.

    Returns matching rows with crop, stage, DAS, activity type, and description.

    **Examples:**
    - `?q=blast` — all blast disease management entries
    - `?q=irrigation&crop=PADDY` — irrigation activities for Paddy
    - `?q=NPK&activity=Nutrient+Management` — nutrient management with NPK
    """
    _agro_ensure()
    results = agronomy_engine.search(q, crop=crop, activity=activity, limit=limit)
    return {
        "query":   q,
        "filters": {"crop": crop, "activity": activity},
        "total":   len(results),
        "results": results,
    }
