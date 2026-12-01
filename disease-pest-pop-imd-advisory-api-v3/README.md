# 🌾 ICAR PoP — Pest & Disease Intelligence API

Real-time pest and disease risk alerts for Indian agriculture, powered by **ICAR PoP v3.0** and **Open-Meteo** live weather.

## How it works

```
User provides lat/lon
       ↓
Open-Meteo API (free) → live weather (temp, RH, rain, wind, cloud, VPD)
       ↓
Nearest district → broad trigger region (NW/CE/E/S/W)
       ↓
Match weather vs ICAR universal trigger thresholds
       ↓
Ranked alerts: RED ALERT / YELLOW WATCH / ADVISORY
```

## Quick Start

```bash
pip install -r requirements.txt
uvicorn main:app --reload
```

Open: http://localhost:8000

## Key Endpoints

| Method | Path | Description |
|---|---|---|
| GET | `/api/v1/alerts?lat=26.85&lon=80.95` | **Main endpoint** — get alerts for location |
| GET | `/api/v1/alerts?lat=...&crops=Rice,Wheat` | Filter by specific crops |
| GET | `/api/v1/alerts?lat=...&problem_type=Disease&min_risk=4` | Filter by type + min risk |
| GET | `/api/v1/weather?lat=26.85&lon=80.95` | Live weather for location |
| GET | `/api/v1/zone?lat=26.85&lon=80.95` | Zone/district lookup |
| GET | `/api/v1/crops` | All crops in dataset |
| GET | `/api/v1/districts` | District centroids |
| POST | `/api/v1/alerts/batch` | Batch (up to 10 locations) |
| GET | `/api/ndvi-tile-url` | Generate XYZ tile URL for Leaflet NDVI rendering |
| GET | `/api/ndvi-at-point?lat=26.85&lng=80.95` | Fetch exact Sentinel-2 composite NDVI value |

## Example Response

```json
GET /api/v1/alerts?lat=26.85&lon=80.95&crops=Rice,Wheat&min_risk=4
```

```json
{
  "geo": {
    "state": "Uttar Pradesh",
    "district": "Lucknow",
    "zone": "NW",
    "agro_climatic_zone": "Upper Gangetic Plains",
    "distance_km": 0.0
  },
  "weather": {
    "source": "Open-Meteo (live)",
    "temp_max_C": 32.4,
    "temp_min_C": 21.8,
    "rh_morning_pct": 88.0,
    "rainfall_3day_mm": 18.2,
    "wind_speed_kmh": 12.5,
    "cloud_cover_pct": 72.0,
    "vpd_kPa": 0.82,
    "condition": "Moderate rain"
  },
  "summary": {
    "total_alerts": 12,
    "red_alerts": 4,
    "yellow_watch": 6,
    "advisory": 2,
    "crops_at_risk": ["Rice", "Wheat"],
    "top_threats": [
      {"problem": "Blast", "crop": "Rice", "level": "RED ALERT"},
      {"problem": "Brown Planthopper (BPH)", "crop": "Rice", "level": "RED ALERT"},
      {"problem": "Yellow Rust (Stripe Rust)", "crop": "Wheat", "level": "YELLOW WATCH"}
    ]
  },
  "alerts": [
    {
      "rank": 1,
      "crop": "Rice",
      "problem_name": "Blast",
      "scientific_name": "Pyricularia oryzae Cavara",
      "weather_triggered_level": "RED ALERT",
      "risk_score": 5,
      "confidence_pct": 91,
      "weather_thresholds": {
        "temp_range_C": "22–28",
        "rh_range_pct": "85–100",
        "rainfall_3day_min_mm": 5.0,
        "vpd_max_kPa": 0.5
      },
      "economic_threshold": "1–2 lesions/hill at tillering; 1 lesion on flag leaf",
      "recommendation": "Apply Tricyclazole 75 WP @ 0.6 g/L or Isoprothiolane 40 EC @ 1.5 mL/L at booting.",
      "ipm_strategy": "Monitor lesions daily from tillering. Remove infected nursery. Use resistant varieties.",
      "fungicide": "Tricyclazole 75 WP / Isoprothiolane 40 EC / Azoxystrobin 23 SC",
      "icar_source": "ICAR-NRRI Cuttack"
    }
  ]
}
```

## Batch Request

```bash
curl -X POST http://localhost:8000/api/v1/alerts/batch \
  -H "Content-Type: application/json" \
  -d '{
    "locations": [
      {"lat": 26.85, "lon": 80.95, "label": "Lucknow Farm"},
      {"lat": 13.08, "lon": 77.59, "label": "Bengaluru Plot"},
      {"lat": 20.46, "lon": 85.88, "label": "Cuttack Field"}
    ],
    "crops": ["Rice", "Tomato"],
    "min_risk": 4
  }'
```

## Weather Matching Logic

Each ICAR PoP rule has 6 weather trigger thresholds. The engine scores each rule:

| Condition | Points |
|---|---|
| Temperature match (mid in range) | 2 pts |
| RH match (morning RH ≥ trigger) | 2 pts |
| Rainfall 3-day ≥ trigger | 1 pt |
| VPD ≤ threshold | 1 pt |
| Wind speed in range | 0.5 pt |
| Cloud cover in range | 0.5 pt |

**Alert level** is derived from `match_score × risk_score`. Rules with `conditions_matched < 2` are excluded.

## Agro-Climatic Zones

| Zone | States |
|---|---|
| NW | Punjab, Haryana, UP, Rajasthan, Himachal Pradesh, J&K, Uttarakhand |
| CE | MP, Chhattisgarh, Jharkhand |
| E | West Bengal, Odisha, Bihar, Assam, NE states |
| S | AP, Telangana, Karnataka, Tamil Nadu, Kerala |
| W | Maharashtra, Gujarat, Goa |

## Deploy

**Railway (free tier):**
```bash
railway login
railway init
railway up
```

**Render (free tier):**
- Connect GitHub repo → select "Web Service" → Start command: `uvicorn main:app --host 0.0.0.0 --port $PORT`

**Docker:**
```bash
docker build -t icar-pop-api .
docker run -p 8000:8000 icar-pop-api
```

## Data Sources

| Institute | Coverage |
|---|---|
| ICAR-NRRI Cuttack | Rice diseases & pests |
| ICAR-IIWBR Karnal | Wheat rusts, Karnal Bunt |
| ICAR-CICR Nagpur | Cotton pests, CLCuV |
| ICAR-NRCG Junagadh | Groundnut, Aflatoxin |
| ICAR-CPRI Shimla | Potato late blight |
| ICAR-IIHR Bengaluru | Tomato, Brinjal, Chilli |
| ICAR-NHRDF Nashik | Onion diseases |
| ICAR-NCIPM Delhi | ETL / IPM norms |
| Open-Meteo | Live weather (free) |
