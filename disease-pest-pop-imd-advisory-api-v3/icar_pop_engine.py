"""
icar_pop_engine.py
──────────────────
Loads the ICAR PoP v3.0 CSV once at startup, indexes it for fast
geo-lookup, and matches weather conditions against trigger thresholds
to return ranked pest/disease alerts.
"""

import math
import re
from functools import lru_cache
from pathlib import Path

import numpy as np
import pandas as pd

from config import CSV_PATH
from district_centroids import DISTRICT_CENTROIDS
from imd_data import STATE_CODES

# ── Wind / cloud text → numeric helpers ─────────────────────────────────────

def parse_wind_kmh(wind_str: str) -> tuple[float, float]:
    """Return (min_kmh, max_kmh) from descriptive wind string."""
    s = str(wind_str).lower()
    if "calm" in s or s.startswith("low"):
        return 0, 15
    if "moderate" in s and "high" in s:
        return 15, 35
    if "moderate" in s:
        nums = re.findall(r"\d+", s)
        if len(nums) >= 2:
            return float(nums[0]), float(nums[1])
        return 10, 25
    if "strong" in s or "high" in s:
        nums = re.findall(r"\d+", s)
        return float(nums[0]) if nums else 25, 999
    return 0, 999


def cloud_pct_range(cloud_str: str) -> tuple[float, float]:
    """Return (min_pct, max_pct) for cloud cover descriptor."""
    s = str(cloud_str).lower()
    nums = re.findall(r"\d+", s)
    if "overcast" in s and "fog" in s:
        return 85, 100
    if "overcast" in s:
        mn = int(nums[0]) if nums else 75
        return mn, 100
    if "partly cloudy" in s and "clear" in s:
        return 10, 55
    if "partly cloudy" in s:
        return 35, 70
    if "cloudy" in s:
        return 60, 90
    if "clear" in s:
        return 0, 30
    return 0, 100


# ── Main engine class ─────────────────────────────────────────────────────────

class PopEngine:
    def __init__(self):
        self._df: pd.DataFrame | None = None
        self._districts: pd.DataFrame | None = None

    def load(self):
        """Load and preprocess the PoP CSV. Called once at startup."""
        df = pd.read_csv(CSV_PATH, low_memory=False)

        df = self._normalise_rules(df)

        # Pre-parse wind range into numeric columns
        wind_ranges = df["wind_condition"].apply(parse_wind_kmh)
        df["wind_min_kmh"] = wind_ranges.apply(lambda x: x[0])
        df["wind_max_kmh"] = wind_ranges.apply(lambda x: x[1])

        # Pre-parse cloud cover into numeric columns
        cloud_ranges = df["cloud_cover_trigger"].apply(cloud_pct_range)
        df["cloud_min_pct"] = cloud_ranges.apply(lambda x: x[0])
        df["cloud_max_pct"] = cloud_ranges.apply(lambda x: x[1])

        self._df = df

        # District centroid lookup table
        self._districts = self._build_districts()

    def _normalise_rules(self, df: pd.DataFrame) -> pd.DataFrame:
        """Make universal trigger rules compatible with the legacy API shape."""
        df = df.copy()

        defaults = {
            "season": "Universal",
            "crop_stage": "All growth stages",
            "stage_das_range": "All",
            "wind_condition": "Low–Moderate",
            "vpd_max_kPa": 1.5,
            "economic_threshold_ETL": "Refer local scouting threshold",
            "description": "",
            "ipm_strategy": "Monitor crop regularly and follow local ICAR/KVK guidance.",
            "icar_source": "ICAR Universal Trigger Rules",
            "pop_version": "ICAR Universal Trigger Rules",
        }
        for col, value in defaults.items():
            if col not in df.columns:
                df[col] = value

        if "risk_score_1_5" not in df.columns:
            df["risk_score_1_5"] = df["alert_level"].apply(self._risk_score_from_alert)

        if "zone" not in df.columns:
            df["zone"] = "ALL"
        df["zone"] = df["zone"].astype(str).str.upper().str.strip()

        if "rh_max_trigger_pct" not in df.columns:
            df["rh_max_trigger_pct"] = 100

        numeric_cols = [
            "temp_min_trigger_C",
            "temp_max_trigger_C",
            "rh_min_trigger_pct",
            "rh_max_trigger_pct",
            "rainfall_3day_trigger_mm",
            "vpd_max_kPa",
            "risk_score_1_5",
        ]
        for col in numeric_cols:
            df[col] = pd.to_numeric(df[col], errors="coerce")

        df["temp_min_trigger_C"] = df["temp_min_trigger_C"].fillna(0)
        df["temp_max_trigger_C"] = df["temp_max_trigger_C"].fillna(50)
        df["rh_min_trigger_pct"] = df["rh_min_trigger_pct"].fillna(0)
        df["rh_max_trigger_pct"] = df["rh_max_trigger_pct"].fillna(100)
        df["rainfall_3day_trigger_mm"] = df["rainfall_3day_trigger_mm"].fillna(0)
        df["vpd_max_kPa"] = df["vpd_max_kPa"].fillna(1.5)
        df["risk_score_1_5"] = df["risk_score_1_5"].fillna(3).clip(1, 5)

        text_cols = [
            "crop_family",
            "crop",
            "problem_type",
            "problem_name",
            "scientific_name",
            "cloud_cover_trigger",
            "alert_level",
            "recommendation",
            "fungicide_molecule",
            "insecticide_molecule",
        ]
        for col in text_cols:
            if col not in df.columns:
                df[col] = ""
            df[col] = df[col].fillna("").astype(str)

        return df

    @staticmethod
    def _risk_score_from_alert(alert_level: str) -> int:
        level = str(alert_level).upper()
        if "RED" in level:
            return 5
        if "ORANGE" in level:
            return 4
        if "YELLOW" in level:
            return 4
        if "ADVISORY" in level:
            return 3
        return 3

    def _build_districts(self) -> pd.DataFrame:
        state_by_code = {code: name for name, code in STATE_CODES.items()}
        rows = []
        for district, _district_code, lat, lon, state_code in DISTRICT_CENTROIDS:
            zone = self._zone_for_latlon(lat, lon)
            rows.append(
                {
                    "state": state_by_code.get(state_code, "Unknown"),
                    "district": district,
                    "zone": zone,
                    "agro_climatic_zone": f"{zone} universal trigger region",
                    "latitude": lat,
                    "longitude": lon,
                }
            )
        return pd.DataFrame(rows).drop_duplicates(subset=["state", "district"]).reset_index(drop=True)

    @staticmethod
    def _zone_for_latlon(lat: float, lon: float) -> str:
        if lat >= 26 and lon < 80:
            return "NW"
        if lon >= 88:
            return "E"
        if lat < 18:
            return "S"
        if lon < 78:
            return "W"
        return "CE"

    # ── Geo lookup ─────────────────────────────────────────────────────────

    def nearest_districts(self, lat: float, lon: float, n: int = 5) -> pd.DataFrame:
        """Return n nearest district rows sorted by haversine distance."""
        d = self._districts.copy()

        def haversine(lat2, lon2):
            R = 6371
            φ1, φ2 = math.radians(lat), math.radians(lat2)
            dφ = math.radians(lat2 - lat)
            dλ = math.radians(lon2 - lon)
            a = math.sin(dφ / 2) ** 2 + math.cos(φ1) * math.cos(φ2) * math.sin(dλ / 2) ** 2
            return R * 2 * math.atan2(math.sqrt(a), math.sqrt(1 - a))

        d["dist_km"] = d.apply(
            lambda r: haversine(r["latitude"], r["longitude"]), axis=1
        )
        return d.nsmallest(n, "dist_km")

    def get_zone_for_latlon(self, lat: float, lon: float) -> dict:
        """Return nearest district metadata."""
        top = self.nearest_districts(lat, lon, n=1).iloc[0]
        return {
            "state": top["state"],
            "district": top["district"],
            "zone": top["zone"],
            "agro_climatic_zone": top["agro_climatic_zone"],
            "district_lat": float(top["latitude"]),
            "district_lon": float(top["longitude"]),
            "distance_km": round(float(top["dist_km"]), 1),
        }

    # ── Weather matching ────────────────────────────────────────────────────

    def match_alerts(
        self,
        lat: float,
        lon: float,
        weather: dict,
        crops: list[str] | None = None,
        crop_families: list[str] | None = None,
        problem_type: str | None = None,
        min_risk: int = 3,
        limit: int = 50,
    ) -> dict:
        """
        Match weather conditions against PoP thresholds for the nearest
        district zone. Returns ranked alerts.

        weather dict keys:
          temp_max_C, temp_min_C, rh_morning_pct, rh_afternoon_pct,
          rainfall_3day_mm, wind_speed_kmh, cloud_cover_pct, vpd_kPa
        """
        # 1. Find nearest district → zone
        geo = self.get_zone_for_latlon(lat, lon)
        zone = geo["zone"]

        # 2. Universal rules are not district-expanded; use all rows unless
        # a future dataset explicitly carries zone-specific rules.
        if set(self._df["zone"].dropna().unique()) == {"ALL"}:
            zone_df = self._df.copy()
        else:
            zone_df = self._df[self._df["zone"].isin([zone, "ALL"])].copy()

        # Optional user filters
        if crops:
            zone_df = zone_df[zone_df["crop"].isin(crops)]
        if crop_families:
            zone_df = zone_df[zone_df["crop_family"].isin(crop_families)]
        if problem_type and problem_type.lower() in ("disease", "pest"):
            zone_df = zone_df[
                zone_df["problem_type"].str.lower() == problem_type.lower()
            ]

        zone_df = zone_df[zone_df["risk_score_1_5"] >= min_risk]

        if zone_df.empty:
            return {"geo": geo, "weather": weather, "alerts": [], "summary": _empty_summary()}

        # 3. Score each rule against weather
        wx = weather
        t_max = wx.get("temp_max_C", 30)
        t_min = wx.get("temp_min_C", 20)
        rh_max = max(wx.get("rh_morning_pct", 70), wx.get("rh_afternoon_pct", 50))
        rh_min = min(wx.get("rh_morning_pct", 70), wx.get("rh_afternoon_pct", 50))
        rain_3d = wx.get("rainfall_3day_mm", 0)
        wind_kmh = wx.get("wind_speed_kmh", 10)
        cloud_pct = wx.get("cloud_cover_pct", 40)
        vpd = wx.get("vpd_kPa", 1.0)

        scores = []
        for _, row in zone_df.iterrows():
            match_score = 0
            conditions_met = 0
            total_conditions = 5

            # Temperature match (2 pts)
            t_mid = (t_max + t_min) / 2
            if row["temp_min_trigger_C"] <= t_mid <= row["temp_max_trigger_C"]:
                match_score += 2
                conditions_met += 1
            elif (
                row["temp_min_trigger_C"] - 3 <= t_mid <= row["temp_max_trigger_C"] + 3
            ):
                match_score += 1
                conditions_met += 0.5

            # RH match (2 pts)
            if row["rh_min_trigger_pct"] <= rh_max:
                match_score += 2
                conditions_met += 1
            elif row["rh_min_trigger_pct"] - 10 <= rh_max:
                match_score += 1
                conditions_met += 0.5

            # Rainfall match (1 pt)
            if rain_3d >= row["rainfall_3day_trigger_mm"]:
                match_score += 1
                conditions_met += 1

            # VPD match (1 pt) — low VPD = high humidity = disease risk
            if vpd <= row["vpd_max_kPa"]:
                match_score += 1
                conditions_met += 1

            # Wind match (0.5 pt)
            if row["wind_min_kmh"] <= wind_kmh <= row["wind_max_kmh"]:
                match_score += 0.5
                conditions_met += 0.5

            # Cloud match (0.5 pt)
            if row["cloud_min_pct"] <= cloud_pct <= row["cloud_max_pct"]:
                match_score += 0.5
                conditions_met += 0.5

            # Only include if at least 2 conditions match
            if conditions_met >= 2:
                scores.append((match_score, row, conditions_met))

        if not scores:
            return {"geo": geo, "weather": weather, "alerts": [], "summary": _empty_summary()}

        # 4. Sort by (match_score × risk_score) desc
        scored = sorted(
            scores,
            key=lambda x: x[0] * x[1]["risk_score_1_5"],
            reverse=True,
        )

        # 5. Deduplicate by (crop, problem_name) — keep highest scored
        seen = set()
        alerts = []
        for match_score, row, conds_met in scored:
            key = (row["crop"], row["problem_name"])
            if key in seen:
                continue
            seen.add(key)

            # Compute match confidence %
            confidence = round(min(100, (match_score / 7.0) * 100))

            # Determine triggered alert level based on match + risk
            if row["risk_score_1_5"] == 5 and match_score >= 5:
                triggered_level = "RED ALERT"
            elif row["risk_score_1_5"] >= 4 and match_score >= 4:
                triggered_level = "RED ALERT"
            elif match_score >= 3:
                triggered_level = "YELLOW WATCH"
            else:
                triggered_level = "ADVISORY"

            alerts.append({
                "rank": len(alerts) + 1,
                "crop": row["crop"],
                "crop_family": row["crop_family"],
                "season": row["season"],
                "crop_stage": row["crop_stage"],
                "problem_type": row["problem_type"],
                "problem_name": row["problem_name"],
                "scientific_name": row["scientific_name"],
                "original_alert_level": row["alert_level"],
                "weather_triggered_level": triggered_level,
                "risk_score": int(row["risk_score_1_5"]),
                "match_score": round(match_score, 2),
                "conditions_matched": round(conds_met, 1),
                "confidence_pct": confidence,
                "weather_thresholds": {
                    "temp_range_C": f"{row['temp_min_trigger_C']}–{row['temp_max_trigger_C']}",
                    "rh_range_pct": f"{row['rh_min_trigger_pct']}–{row['rh_max_trigger_pct']}",
                    "rainfall_3day_min_mm": float(row["rainfall_3day_trigger_mm"]),
                    "wind_condition": row["wind_condition"],
                    "cloud_cover": row["cloud_cover_trigger"],
                    "vpd_max_kPa": float(row["vpd_max_kPa"]),
                },
                "economic_threshold": row["economic_threshold_ETL"],
                "description": row["description"],
                "recommendation": row["recommendation"],
                "ipm_strategy": row["ipm_strategy"],
                "fungicide": row["fungicide_molecule"] if row["fungicide_molecule"] != "—" else None,
                "insecticide": row["insecticide_molecule"] if row["insecticide_molecule"] != "—" else None,
                "icar_source": row["icar_source"],
            })

            if len(alerts) >= limit:
                break

        return {
            "geo": geo,
            "weather": weather,
            "alerts": alerts,
            "summary": _build_summary(alerts),
        }

    def get_all_crops(self) -> list[str]:
        return sorted(self._df["crop"].unique().tolist())

    def get_all_crop_families(self) -> list[str]:
        return sorted(self._df["crop_family"].unique().tolist())

    def get_crops_for_zone(self, zone: str) -> list[str]:
        zone = zone.upper()
        if set(self._df["zone"].dropna().unique()) == {"ALL"}:
            return self.get_all_crops()
        return sorted(self._df[self._df["zone"].isin([zone, "ALL"])]["crop"].unique().tolist())

    def get_districts(self) -> list[dict]:
        return self._districts[["state", "district", "zone", "latitude", "longitude"]].to_dict("records")


def _empty_summary():
    return {
        "total_alerts": 0,
        "red_alerts": 0,
        "yellow_watch": 0,
        "advisory": 0,
        "crops_at_risk": [],
        "top_threats": [],
    }


def _build_summary(alerts: list) -> dict:
    red = sum(1 for a in alerts if a["weather_triggered_level"] == "RED ALERT")
    yellow = sum(1 for a in alerts if a["weather_triggered_level"] == "YELLOW WATCH")
    adv = sum(1 for a in alerts if a["weather_triggered_level"] == "ADVISORY")
    crops = list(dict.fromkeys(a["crop"] for a in alerts))
    top3 = [
        {"problem": a["problem_name"], "crop": a["crop"], "level": a["weather_triggered_level"]}
        for a in alerts[:3]
    ]
    return {
        "total_alerts": len(alerts),
        "red_alerts": red,
        "yellow_watch": yellow,
        "advisory": adv,
        "crops_at_risk": crops[:10],
        "top_threats": top3,
    }


# Singleton
engine = PopEngine()
