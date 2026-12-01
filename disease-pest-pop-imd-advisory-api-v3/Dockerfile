FROM python:3.12-slim

WORKDIR /app

RUN apt-get update && apt-get install -y --no-install-recommends \
    libgomp1 && rm -rf /var/lib/apt/lists/*

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

# Source files
COPY main.py icar_pop_engine.py pop_agronomy_engine.py \
     weather_service.py config.py cache.py scheduler.py \
     advisory_ai.py advisory_fetcher.py advisory_cache.py \
     imd_geo.py imd_data.py district_centroids.py build_geojson.py ./

# Data files
COPY ICAR_Universal_Trigger_Rules.csv \
     Indian_Crops_PoP.csv \
     india_districts.geojson ./

EXPOSE 8000
CMD ["uvicorn", "main:app", "--host", "0.0.0.0", "--port", "8000", "--workers", "1"]
