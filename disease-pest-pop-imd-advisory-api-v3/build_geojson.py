"""
build_geojson.py
----------------
Generates india_districts.geojson from district centroids using Voronoi
tessellation clipped to per-state bounding boxes.

Run once:
    python build_geojson.py

Output:
    india_districts.geojson   (~2 MB, loaded at API startup)
"""

from __future__ import annotations
import json, os
from pathlib import Path

import numpy as np
from scipy.spatial import Voronoi
from shapely.geometry import (
    Point, Polygon, MultiPolygon, mapping, box
)
from shapely.ops import unary_union

from district_centroids import DISTRICT_CENTROIDS

# ── State bounding boxes  [min_lon, min_lat, max_lon, max_lat] ───────────────
# Slightly generous so clipped Voronoi cells cover border districts fully.
STATE_BBOX: dict[str, tuple[float,float,float,float]] = {
    "31": (92.10,  6.75,  93.95, 13.70),   # A And N Islands
    "01": (76.75, 12.60,  84.75, 19.10),   # Andhra Pradesh
    "32": (91.50, 26.65,  97.40, 29.45),   # Arunachal Pradesh
    "02": (89.70, 24.10,  96.02, 27.98),   # Assam
    "03": (83.30, 24.30,  88.30, 27.52),   # Bihar
    "33": (76.67, 30.60,  77.00, 30.82),   # Chandigarh
    "23": (80.25, 17.75,  84.40, 24.10),   # Chhattisgarh
    "34": (72.90, 20.05,  73.35, 20.62),   # Dadra & Nagar Haveli
    "36": (72.60, 20.05,  73.00, 20.42),   # Daman & Diu
    "35": (76.83, 28.40,  77.35, 28.88),   # Delhi
    "40": (73.65, 14.89,  74.35, 15.80),   # Goa
    "04": (68.10, 20.11,  74.48, 24.70),   # Gujarat
    "05": (74.45, 27.65,  77.60, 30.92),   # Haryana
    "06": (75.57, 30.38,  78.93, 33.20),   # Himachal Pradesh
    "07": (73.75, 32.27,  75.55, 34.65),   # Jammu & Kashmir
    "24": (83.30, 21.97,  87.00, 25.37),   # Jharkhand
    "08": (74.05, 11.60,  78.58, 18.45),   # Karnataka
    "09": (74.85,  8.07,  77.62, 12.82),   # Kerala
    "30": (76.75, 32.28,  79.52, 35.50),   # Ladakh
    "37": (71.75,  8.00,  74.05, 12.00),   # Lakshadweep
    "10": (74.03, 21.10,  82.90, 26.87),   # Madhya Pradesh
    "11": (72.62, 15.60,  80.85, 22.05),   # Maharashtra
    "12": (93.00, 23.80,  94.78, 25.70),   # Manipur
    "13": (89.80, 25.00,  92.80, 26.10),   # Meghalaya
    "38": (92.25, 21.95,  93.45, 24.53),   # Mizoram
    "14": (93.33, 25.17,  95.25, 27.02),   # Nagaland
    "15": (81.38, 17.82,  87.50, 22.57),   # Odisha
    "39": (79.65, 10.55,  80.25, 12.05),   # Puducherry
    "16": (73.88, 29.55,  76.97, 32.55),   # Punjab
    "17": (69.47, 23.07,  78.27, 30.20),   # Rajasthan
    "22": (88.00, 27.07,  88.92, 27.67),   # Sikkim
    "18": (76.22,  8.07,  80.35, 13.55),   # Tamil Nadu
    "26": (77.20, 15.80,  81.35, 19.93),   # Telangana
    "19": (91.15, 22.92,  92.35, 24.72),   # Tripura
    "25": (77.57, 28.72,  81.03, 31.45),   # Uttarakhand
    "20": (77.09, 23.87,  84.65, 30.42),   # Uttar Pradesh
    "21": (85.82, 21.45,  89.90, 27.22),   # West Bengal
}

OUT_PATH = Path(__file__).parent / "india_districts.geojson"


def _voronoi_finite_polygons(vor: Voronoi, clip: Polygon) -> list[Polygon]:
    """Return one finite, clipped Voronoi polygon per input point."""
    center = np.array(clip.centroid.coords[0])
    ptp = max(clip.bounds[2] - clip.bounds[0], clip.bounds[3] - clip.bounds[1]) * 2

    ridge_dict: dict[int, list[int]] = {i: [] for i in range(len(vor.points))}
    for (p1, p2), (v1, v2) in zip(vor.ridge_points, vor.ridge_vertices):
        ridge_dict[p1].append((p2, v1, v2))
        ridge_dict[p2].append((p1, v1, v2))

    polygons: list[Polygon] = []
    for idx in range(len(vor.points)):
        ridges = ridge_dict[idx]
        verts: list[np.ndarray] = []
        for _, v1, v2 in ridges:
            if v2 < 0:
                v1, v2 = v2, v1
            if v1 >= 0:
                verts.append(vor.vertices[v1])
            if v2 >= 0:
                verts.append(vor.vertices[v2])
            if v1 < 0:
                # Infinite ridge — project far point
                tang = vor.points[_] - vor.points[idx]
                tang /= np.linalg.norm(tang)
                normal = np.array([-tang[1], tang[0]])
                mid = vor.points[[idx, _]].mean(axis=0)
                far = vor.vertices[v2] + np.sign(np.dot(mid - center, normal)) * normal * ptp
                verts.append(far)

        if len(verts) < 3:
            polygons.append(Polygon())
            continue
        try:
            poly = Polygon(verts).convex_hull.intersection(clip)
        except Exception:
            poly = Polygon()
        polygons.append(poly)

    return polygons


def build_geojson() -> None:
    print("Building India district GeoJSON via Voronoi tessellation …")

    # Group centroids by state
    by_state: dict[str, list[tuple]] = {}
    for row in DISTRICT_CENTROIDS:
        name, code, lat, lon, sc = row
        by_state.setdefault(sc, []).append((name, code, lat, lon))

    features = []

    for state_code, districts in by_state.items():
        bbox = STATE_BBOX.get(state_code)
        if not bbox:
            print(f"  [SKIP] No bbox for state {state_code}")
            continue

        clip = box(*bbox)   # (min_lon, min_lat, max_lon, max_lat)

        # Deduplicate: keep only one entry per district code
        seen: dict[str, tuple] = {}
        for name, code, lat, lon in districts:
            if code not in seen:
                seen[code] = (name, code, lat, lon)
        uniq = list(seen.values())

        if len(uniq) == 1:
            # Single district — use the full bbox
            name, code, lat, lon = uniq[0]
            features.append({
                "type": "Feature",
                "properties": {
                    "district_name": name,
                    "district_code": code,
                    "state_code": state_code,
                    "centroid_lat": lat,
                    "centroid_lon": lon,
                },
                "geometry": mapping(clip),
            })
            continue

        # Build Voronoi from (lon, lat) points
        pts = np.array([[lon, lat] for _, _, lat, lon in uniq])

        # Add mirror points outside bbox to get finite cells for border districts
        mn_lon, mn_lat, mx_lon, mx_lat = bbox
        extras = []
        for lon_, lat_ in pts:
            extras.append([2 * mn_lon - lon_, lat_])
            extras.append([2 * mx_lon - lon_, lat_])
            extras.append([lon_, 2 * mn_lat - lat_])
            extras.append([lon_, 2 * mx_lat - lat_])
        all_pts = np.vstack([pts, extras])

        try:
            vor = Voronoi(all_pts)
            polys = _voronoi_finite_polygons(vor, clip)
        except Exception as e:
            print(f"  [WARN] Voronoi failed for state {state_code}: {e}")
            # Fall back to point buffers
            polys = [Point(lon, lat).buffer(0.3) for _, _, lat, lon in uniq]

        for i, (name, code, lat, lon) in enumerate(uniq):
            geom = polys[i] if i < len(polys) else Polygon()
            if geom.is_empty:
                geom = Point(lon, lat).buffer(0.15)
            features.append({
                "type": "Feature",
                "properties": {
                    "district_name": name,
                    "district_code": code,
                    "state_code": state_code,
                    "centroid_lat": lat,
                    "centroid_lon": lon,
                },
                "geometry": mapping(geom),
            })

        print(f"  State {state_code}: {len(uniq)} districts ✓")

    geojson = {"type": "FeatureCollection", "features": features}
    OUT_PATH.write_text(json.dumps(geojson))
    print(f"\nSaved → {OUT_PATH}  ({OUT_PATH.stat().st_size // 1024} KB, {len(features)} features)")


if __name__ == "__main__":
    build_geojson()
