"""
imd_geo.py
----------
Point-in-polygon engine backed by india_districts.geojson.
Fully offline — zero external API calls.

Usage:
    from imd_geo import lookup_imd_codes
    result = lookup_imd_codes(12.9716, 77.5946)
"""

from __future__ import annotations

import json
import time
from functools import lru_cache
from pathlib import Path
from typing import Optional

from shapely.geometry import Point, shape

# ── GeoJSON path (generated once by build_geojson.py) ────────────────────────
_GEOJSON_PATH = Path(__file__).parent / "india_districts.geojson"

# ── IMD State name table (code → name) ───────────────────────────────────────
_STATE_NAMES: dict[str, str] = {
    "01": "Andhra Pradesh",     "02": "Assam",
    "03": "Bihar",              "04": "Gujarat",
    "05": "Haryana",            "06": "Himachal Pradesh",
    "07": "Jammu And Kashmir",  "08": "Karnataka",
    "09": "Kerala",             "10": "Madhya Pradesh",
    "11": "Maharashtra",        "12": "Manipur",
    "13": "Meghalaya",          "14": "Nagaland",
    "15": "Odisha",             "16": "Punjab",
    "17": "Rajasthan",          "18": "Tamil Nadu",
    "19": "Tripura",            "20": "Uttar Pradesh",
    "21": "West Bengal",        "22": "Sikkim",
    "23": "Chhattisgarh",       "24": "Jharkand",
    "25": "Uttarakhand",        "26": "Telangana",
    "30": "Ladakh",             "31": "A And N Islands",
    "32": "Arunachal Pradesh",  "33": "Chandigarh",
    "34": "Dadra And Nagar Haveli", "35": "Delhi",
    "36": "Daman And Diu",      "37": "Lakshadweep",
    "38": "Mizoram",            "39": "Puducherry",
    "40": "Goa",
}


# ── Feature index: loaded once at startup ────────────────────────────────────
class _DistrictIndex:
    """Spatial index of district polygons for fast point-in-polygon queries."""

    def __init__(self, geojson_path: Path) -> None:
        t0 = time.perf_counter()
        raw = json.loads(geojson_path.read_text())
        self.features: list[dict] = []
        self.shapes: list = []           # shapely geometries
        self._bbox_index: dict[str, list[int]] = {}  # state_code → feature indices

        for i, feat in enumerate(raw["features"]):
            try:
                geom = shape(feat["geometry"])
            except Exception:
                continue
            props = feat["properties"]
            self.features.append(props)
            self.shapes.append(geom)
            sc = props.get("state_code", "")
            self._bbox_index.setdefault(sc, []).append(i)

        elapsed = time.perf_counter() - t0
        print(
            f"[imd_geo] Loaded {len(self.shapes)} district polygons "
            f"from {geojson_path.name} in {elapsed:.2f}s"
        )

    def query(self, lat: float, lon: float) -> Optional[dict]:
        """
        Return the matching feature properties dict, or None if outside India.
        Strategy: full linear scan (fast enough for ~700 polygons).
        """
        pt = Point(lon, lat)
        for i, geom in enumerate(self.shapes):
            if geom.contains(pt):
                return self.features[i]
        # Fallback: nearest centroid (handles boundary edge cases)
        return self._nearest_centroid(lat, lon)

    def _nearest_centroid(self, lat: float, lon: float) -> Optional[dict]:
        """Return the feature whose centroid is closest to (lat, lon)."""
        best_dist = float("inf")
        best_feat = None
        for feat in self.features:
            clat = feat.get("centroid_lat", 0.0)
            clon = feat.get("centroid_lon", 0.0)
            dist = (lat - clat) ** 2 + (lon - clon) ** 2
            if dist < best_dist:
                best_dist = dist
                best_feat = feat
        return best_feat


@lru_cache(maxsize=1)
def _get_index() -> _DistrictIndex:
    """Singleton — loaded once per process lifetime."""
    if not _GEOJSON_PATH.exists():
        raise RuntimeError(
            f"GeoJSON file not found: {_GEOJSON_PATH}\n"
            "Run `python build_geojson.py` first to generate it."
        )
    return _DistrictIndex(_GEOJSON_PATH)


# ── Public API ────────────────────────────────────────────────────────────────
def lookup_imd_codes(latitude: float, longitude: float) -> dict:
    """
    Given (latitude, longitude), return IMD state and district codes
    using point-in-polygon matching against the local GeoJSON.

    Returns a dict with keys:
        latitude, longitude,
        state_code, state_name,
        district_code, district_name,
        match_type  ("polygon" | "nearest_centroid" | "not_found")
    """
    idx = _get_index()
    pt = Point(longitude, latitude)

    # Try polygon containment — collect ALL matches, pick closest centroid
    match_type = "polygon"
    feat = None
    matches = []
    for i, geom in enumerate(idx.shapes):
        if geom.contains(pt):
            matches.append(idx.features[i])

    if len(matches) == 1:
        feat = matches[0]
    elif len(matches) > 1:
        feat = min(
            matches,
            key=lambda f: (latitude - f["centroid_lat"]) ** 2
                        + (longitude - f["centroid_lon"]) ** 2,
        )

    # Fallback: nearest centroid
    if feat is None:
        feat = idx._nearest_centroid(latitude, longitude)
        match_type = "nearest_centroid" if feat else "not_found"

    if not feat:
        return {
            "latitude": latitude,
            "longitude": longitude,
            "state_code": None,
            "state_name": None,
            "district_code": None,
            "district_name": None,
            "match_type": "not_found",
        }

    sc = feat.get("state_code")
    return {
        "latitude": latitude,
        "longitude": longitude,
        "state_code": sc,
        "state_name": _STATE_NAMES.get(sc),
        "district_code": feat.get("district_code"),
        "district_name": feat.get("district_name"),
        "match_type": match_type,
    }


