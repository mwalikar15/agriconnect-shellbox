from datetime import datetime, timezone, timedelta
import os
import json
import ee
from dotenv import load_dotenv
from google.oauth2 import service_account
import requests
from fastapi import APIRouter, HTTPException, Query
from fastapi.responses import HTMLResponse
from pydantic import BaseModel
from typing import List, Optional, Dict, Any
from shapely.geometry import shape, Point

router = APIRouter(tags=["System D — Satellite NDVI Engine"])

# Load environment variables
load_dotenv()

GEE_INITIALIZED = False

def init_gee():
    global GEE_INITIALIZED
    gee_project = os.getenv("GEE_PROJECT")
    gee_creds_raw = os.getenv("GEE_CREDENTIALS")

    if gee_project and gee_creds_raw:
        try:
            print("🔄 Authenticating Earth Engine using Google OAuth2 Service Account...")
            if os.path.exists(gee_creds_raw):
                credentials = service_account.Credentials.from_service_account_file(
                    gee_creds_raw,
                    scopes=["https://www.googleapis.com/auth/earthengine"]
                )
            else:
                key_dict = json.loads(gee_creds_raw)
                credentials = service_account.Credentials.from_service_account_info(
                    key_dict,
                    scopes=["https://www.googleapis.com/auth/earthengine"]
                )
            ee.Initialize(credentials=credentials, project=gee_project)
            print("✅ Successfully authenticated Earth Engine via Service Account!")
            GEE_INITIALIZED = True
            return True
        except Exception as e:
            print(f"⚠️ Service Account authentication failed: {e}. Attempting default ee.Initialize()...")

    try:
        ee.Initialize()
        print("✅ Successfully initialized Earth Engine via default ADC.")
        GEE_INITIALIZED = True
        return True
    except Exception as e:
        print(f"⚠️ EE Initialization failed: {e}. Satellite NDVI endpoints will be disabled until credentials are provided.")
        GEE_INITIALIZED = False
        return False

init_gee()

import redis
import hashlib

# Initialize Redis Cache
try:
    redis_client = redis.Redis(host='localhost', port=6379, db=0, decode_responses=True, socket_connect_timeout=2)
    redis_client.ping()
    CACHE_ENABLED = True
    print("Redis caching is ENABLED.")
except Exception as e:
    print(f"Redis cache not available (run redis-server if you want caching): {e}")
    CACHE_ENABLED = False
    redis_client = None

CACHE_TTL = 86400 * 2  # 48 hours in seconds

# State GeoJSON Boundary (e.g., Uttar Pradesh)
STATE_GEOJSON = {
    "type": "Polygon",
    "coordinates": [[
            [77.0899, 23.8687],
            [84.6398, 23.8687],
            [84.6398, 30.4079],
            [77.0899, 30.4079],
            [77.0899, 23.8687]
          ]]
 
 
 
}
STATE_SHAPE = shape(STATE_GEOJSON)
ee_boundary = None

def get_ee_boundary():
    global ee_boundary
    if ee_boundary is None:
        ee_boundary = ee.Geometry(STATE_GEOJSON)
    return ee_boundary


def mask_s2_clouds(image):
    """Masks clouds and shadows using the Sentinel-2 Scene Classification Layer (SCL)."""
    scl = image.select('SCL')
    # Keep clear land (4), vegetation (5), water (6), unclassified (7), snow (11)
    # Mask out cloud shadows (3), medium clouds (8), high clouds (9), cirrus (10)
    clear_mask = scl.neq(3).And(scl.neq(8)).And(scl.neq(9)).And(scl.neq(10))
    return image.updateMask(clear_mask)


def get_state_ndvi_composite():
    """Generates a 30-day cloud-free median composite clipped to the state boundary."""
    if not GEE_INITIALIZED and not init_gee():
        raise HTTPException(status_code=503, detail="Earth Engine is not initialized. Please configure GEE_PROJECT and GEE_CREDENTIALS.")

    # Use timezone-aware UTC datetime to prevent deprecation warnings
    now = datetime.now(timezone.utc)
    thirty_days_ago = now - timedelta(days=30)
    
    start_date = thirty_days_ago.strftime('%Y-%m-%d')
    end_date = now.strftime('%Y-%m-%d')

    boundary = get_ee_boundary()

    # Fetch Sentinel-2 Surface Reflectance collection
    s2_collection = (ee.ImageCollection('COPERNICUS/S2_SR_HARMONIZED')
        .filterBounds(boundary)
        .filterDate(start_date, end_date)
        .filter(ee.Filter.lt('CLOUDY_PIXEL_PERCENTAGE', 90))
        .map(mask_s2_clouds))

    # Calculate NDVI: (B8 - B4) / (B8 + B4)
    def add_ndvi(img):
        ndvi = img.normalizedDifference(['B8', 'B4']).rename('NDVI')
        return img.addBands(ndvi)

    # Median composite across time series to fill missing/cloudy pixels
    composite = s2_collection.map(add_ndvi).select('NDVI').mosaic()
    
    # Clip strictly to State Polygon
    return composite.clip(boundary)


@router.get("/api/ndvi-tile-url")
def get_ndvi_tile_url():
    """Generates colorized XYZ tile template URL for Leaflet rendering."""
    try:
        ndvi_clipped = get_state_ndvi_composite()

        # Color ramp palette similar to DiCRA (Red -> Yellow -> Green -> Dark Green)
        vis_params = {
            'min': 0.0,
            'max': 0.8,
            'palette': [
                '#d7191c',  # Bare soil / Water / Built-up (Red)
                '#fdae61',  # Low / Sparse Vegetation (Yellow/Orange)
                '#a6d96a',  # Moderate Vegetation (Light Green)
                '#1a9641'   # Dense / Healthy Crops (Dark Green)
            ]
        }

        try:
            map_id = ndvi_clipped.getMapId(vis_params)
        except Exception as map_err:
            print(f"⚠️ getMapId with Service Account credentials failed ({map_err}). Attempting default ADC fallback...")
            ee.Initialize()
            map_id = ndvi_clipped.getMapId(vis_params)

        return {
            "tile_url": map_id['tile_fetcher'].url_format,
            "status": "Success"
        }
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/api/ndvi-at-point")
def get_ndvi_at_point(
    lat: float = Query(...),
    lng: float = Query(...)
):
    """Fetches exact composite NDVI pixel value on click."""
    click_point = Point(lng, lat)
    if not STATE_SHAPE.contains(click_point):
        return {"status": "Out of Bounds", "message": "Location outside state boundary."}

    if not GEE_INITIALIZED and not init_gee():
        raise HTTPException(status_code=503, detail="Earth Engine is not initialized. Please configure GEE_PROJECT and GEE_CREDENTIALS.")

    try:
        point = ee.Geometry.Point([lng, lat])
        cache_key = f"ndvi_point_{round(lat, 6)}_{round(lng, 6)}"

        if CACHE_ENABLED:
            cached_val = redis_client.get(cache_key)
            if cached_val is not None:
                return {
                    "status": "Success",
                    "ndvi": float(cached_val),
                    "latitude": lat,
                    "longitude": lng,
                    "cached": True
                }

        ndvi_img = get_state_ndvi_composite()

        # Reduce region to sample pixel value at point
        val_dict = ndvi_img.reduceRegion(
            reducer=ee.Reducer.first(),
            geometry=point,
            scale=10
        ).getInfo()

        ndvi_val = val_dict.get('NDVI', None)

        if ndvi_val is None:
            return {"status": "No Data", "message": "Pixel value unavailable."}

        ndvi_result = round(float(ndvi_val), 4)

        if CACHE_ENABLED:
            redis_client.setex(cache_key, CACHE_TTL, str(ndvi_result))

        return {
            "status": "Success",
            "ndvi": ndvi_result,
            "latitude": lat,
            "longitude": lng,
            "cached": False
        }
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/satellite-dashboard", response_class=HTMLResponse)
def serve_dashboard():
    try:
        with open("index.html", "r") as f:
            return HTMLResponse(content=f.read())
    except FileNotFoundError:
        raise HTTPException(status_code=404, detail="index.html not found in project directory.")

class Farmer(BaseModel):
    id: str
    name: str
    lat: float
    lon: float
    boundary: Optional[Dict[str, Any]] = None

class FarmersRequest(BaseModel):
    farmers: List[Farmer]

@router.post("/api/farmers-ndvi")
def get_farmers_ndvi(req: FarmersRequest):
    """Fetches NDVI for a list of farmers based on their boundary or point location."""
    results = []
    try:
        ndvi_img = get_state_ndvi_composite()
        for farmer in req.farmers:
            ndvi_val = None
            calc_type = ""
            
            # Generate cache key
            geom_str = json.dumps(farmer.boundary, sort_keys=True) if farmer.boundary else f"{farmer.lat}_{farmer.lon}"
            geom_hash = hashlib.md5(geom_str.encode()).hexdigest()
            cache_key = f"ndvi_farmer_{geom_hash}"
            
            cached_val = None
            if CACHE_ENABLED:
                cached_val = redis_client.get(cache_key)

            if cached_val is not None:
                ndvi_val = float(cached_val)
                calc_type = "polygon_mean" if farmer.boundary else "point_exact"
            else:
                if farmer.boundary:
                    # Calculate mean NDVI over the polygon
                    geom = ee.Geometry(farmer.boundary)
                    val_dict = ndvi_img.reduceRegion(
                        reducer=ee.Reducer.mean(),
                        geometry=geom,
                        scale=10,
                        maxPixels=1e9
                    ).getInfo()
                    ndvi_val = val_dict.get('NDVI', None)
                    calc_type = "polygon_mean"
                else:
                    # Calculate NDVI at point
                    geom = ee.Geometry.Point([farmer.lon, farmer.lat])
                    val_dict = ndvi_img.reduceRegion(
                        reducer=ee.Reducer.first(),
                        geometry=geom,
                        scale=10
                    ).getInfo()
                    ndvi_val = val_dict.get('NDVI', None)
                    calc_type = "point_exact"

                if ndvi_val is not None:
                    ndvi_val = round(float(ndvi_val), 4)
                    if CACHE_ENABLED:
                        redis_client.setex(cache_key, CACHE_TTL, str(ndvi_val))

            results.append({
                "id": farmer.id,
                "name": farmer.name,
                "lat": farmer.lat,
                "lon": farmer.lon,
                "boundary": farmer.boundary,
                "ndvi": ndvi_val,
                "type": calc_type,
                "cached": cached_val is not None
            })
        return {"status": "Success", "farmers_ndvi": results}
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@router.post("/api/farmer-ndvi")
def get_farmer_ndvi(farmer: Farmer):
    """Fetches NDVI for a single farmer based on their boundary or point location."""
    try:
        ndvi_img = get_state_ndvi_composite()
        ndvi_val = None
        calc_type = ""
        
        geom_str = json.dumps(farmer.boundary, sort_keys=True) if farmer.boundary else f"{farmer.lat}_{farmer.lon}"
        geom_hash = hashlib.md5(geom_str.encode()).hexdigest()
        cache_key = f"ndvi_farmer_{geom_hash}"
        
        cached_val = None
        if CACHE_ENABLED:
            cached_val = redis_client.get(cache_key)

        if cached_val is not None:
            ndvi_val = float(cached_val)
            calc_type = "polygon_mean" if farmer.boundary else "point_exact"
        else:
            if farmer.boundary:
                geom = ee.Geometry(farmer.boundary)
                val_dict = ndvi_img.reduceRegion(
                    reducer=ee.Reducer.mean(),
                    geometry=geom,
                    scale=10,
                    maxPixels=1e9
                ).getInfo()
                ndvi_val = val_dict.get('NDVI', None)
                calc_type = "polygon_mean"
            else:
                geom = ee.Geometry.Point([farmer.lon, farmer.lat])
                val_dict = ndvi_img.reduceRegion(
                    reducer=ee.Reducer.first(),
                    geometry=geom,
                    scale=10
                ).getInfo()
                ndvi_val = val_dict.get('NDVI', None)
                calc_type = "point_exact"

            if ndvi_val is not None:
                ndvi_val = round(float(ndvi_val), 4)
                if CACHE_ENABLED:
                    redis_client.setex(cache_key, CACHE_TTL, str(ndvi_val))

        return {
            "status": "Success",
            "farmer_ndvi": {
                "id": farmer.id,
                "name": farmer.name,
                "lat": farmer.lat,
                "lon": farmer.lon,
                "boundary": farmer.boundary,
                "ndvi": ndvi_val,
                "type": calc_type,
                "cached": cached_val is not None
            }
        }
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@router.get("/api/state-boundary")
def get_state_boundary():
    """Returns the state boundary geojson."""
    return {"status": "Success", "boundary": STATE_GEOJSON}

@router.get("/farmer-example", response_class=HTMLResponse)
def serve_farmer_example():
    try:
        with open("farmer_example.html", "r") as f:
            return HTMLResponse(content=f.read())
    except FileNotFoundError:
        raise HTTPException(status_code=404, detail="farmer_example.html not found.")

if __name__ == "__main__":
    import uvicorn
    # Use standard application runner syntax
    uvicorn.run("main:app", host="0.0.0.0", port=8000, reload=True)