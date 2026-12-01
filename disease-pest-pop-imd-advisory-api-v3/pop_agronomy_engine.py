"""
pop_agronomy_engine.py
──────────────────────
Loads Indian_Crops_PoP.csv once at startup and exposes fast
query methods that back all /agronomy/* API endpoints.

CSV schema (8 columns):
  crop | language | stage | day | direction | activity | season | description

Key concepts:
  - day       = DAS (Days After Sowing / transplanting)
  - direction = "DAS" (after sowing) or "DBS" (before sowing)
  - activity  = category label (Insect Management, Disease Management, etc.)
  - stage     = growth stage name (Vegetative, Flowering, Fruiting, …)
"""

import math
from datetime import date, timedelta
from pathlib import Path
from typing import Optional

import pandas as pd

CSV_PATH = Path(__file__).parent / "Indian_Crops_PoP.csv"

# ── Stage icons (mirrors the dashboard ICONS map) ─────────────────────────────
STAGE_ICONS: dict[str, str] = {
    "Pre-Sowing": "🚜", "Land Preparation": "🚜",
    "Sowing": "🌱", "Transplanting": "🌿", "Germination": "🌱",
    "Vegetative": "🌿", "Tillering": "🌾", "Branching": "🌿",
    "Shoot growth": "🌿", "Flowering": "🌸",
    "Fruit-Bud differentiation": "🌼", "Fruit-Bud development": "🌼",
    "Pod Formation": "🫛", "Fruiting": "🍅", "Grain Filling": "🌾",
    "Maturity": "🌕", "Ripening": "🍂", "Harvesting": "🧺", "Harvest": "🧺",
    "Squaring": "🌼", "Boll Development": "🟢", "Pod Filling": "🫛",
    "Maturation": "🌕", "Bulb Development": "🧅", "Nursery": "🌱",
    "Tuber Initiation": "🥔", "Tuber Bulking": "🥔", "Grand Growth": "🎋",
    "Tasseling": "🌽", "Booting": "🌾", "Heading": "🌾",
    "Reproductive": "🌸",
}

# ── Crop icons ────────────────────────────────────────────────────────────────
CROP_ICONS: dict[str, str] = {
    "PADDY": "🌾", "RICE": "🌾", "WHEAT": "🌾", "MAIZE": "🌽",
    "COTTON": "☁️", "SUGARCANE": "🎋", "SOYBEAN": "🫘",
    "GROUNDNUT": "🥜", "REDGRAM": "🫘", "MUSTARD": "🌼",
    "TOMATO": "🍅", "ONION": "🧅", "POTATO": "🥔",
    "BANANA": "🍌", "MANGO": "🥭", "GRAPES": "🍇",
    "BRINJAL": "🫆", "CAPSICUM": "🫑", "CHILLI": "🌶️",
    "OKRA": "🥦", "CUCUMBER": "🥒", "RAGI": "🌾",
    "SUNFLOWER": "🌻", "SORGHUM": "🌾",
}

# ── Activity → display category ───────────────────────────────────────────────
ACTIVITY_LABELS = [
    "Insect Management", "Disease Management", "Fertigation",
    "Water Management", "Cultural Management", "Growth Regulator",
    "Weed Management", "Nutrient Management",
]


class AgronomyEngine:
    def __init__(self):
        self._df: Optional[pd.DataFrame] = None

    def load(self) -> None:
        """Load and preprocess the PoP CSV. Called once at startup."""
        df = pd.read_csv(CSV_PATH, dtype=str)

        # Normalise column names (drop the long direction column name)
        df.columns = [
            "crop", "language", "stage", "day",
            "direction", "activity", "season", "description",
        ]

        df["crop"]     = df["crop"].str.strip().str.upper()
        df["language"] = df["language"].str.strip().str.upper()
        df["stage"]    = df["stage"].str.strip()
        df["activity"] = df["activity"].str.strip()
        df["direction"]= df["direction"].str.strip().str.upper()
        df["season"]   = df["season"].str.strip().str.lower()
        df["description"] = df["description"].str.strip()
        df["day"]      = pd.to_numeric(df["day"], errors="coerce").fillna(0).astype(int)

        # Drop rows missing essentials
        df = df[df["crop"].notna() & df["stage"].notna() & df["description"].notna()]
        df = df.reset_index(drop=True)
        df["id"] = df.index

        self._df = df

    # ── Meta queries ──────────────────────────────────────────────────────────

    def crops(self) -> list[dict]:
        """All crops with icon and language list."""
        result = []
        for crop, grp in self._df.groupby("crop"):
            langs = sorted(grp["language"].unique().tolist())
            max_das = int(grp["day"].max())
            result.append({
                "crop": crop,
                "icon": CROP_ICONS.get(crop, "🌾"),
                "languages": langs,
                "max_das": max_das,
                "stages": self._stages_for(crop, langs[0] if langs else "ENGLISH"),
            })
        return sorted(result, key=lambda x: x["crop"])

    def languages(self, crop: Optional[str] = None) -> list[str]:
        df = self._df if crop is None else self._df[self._df["crop"] == crop.upper()]
        return sorted(df["language"].unique().tolist())

    def stages(self, crop: str, language: str = "ENGLISH") -> list[dict]:
        return self._stages_for(crop.upper(), language.upper())

    def _stages_for(self, crop: str, language: str) -> list[dict]:
        sub = self._df[(self._df["crop"] == crop) & (self._df["language"] == language)]
        result = []
        for stage, grp in sub.groupby("stage"):
            result.append({
                "name":    stage,
                "icon":    STAGE_ICONS.get(stage, "🌱"),
                "min_das": int(grp["day"].min()),
                "max_das": int(grp["day"].max()),
                "activity_count": len(grp),
            })
        return sorted(result, key=lambda x: x["min_das"])

    def activities(self) -> list[str]:
        return sorted(self._df["activity"].unique().tolist())

    # ── Core schedule query ───────────────────────────────────────────────────

    def schedule(
        self,
        crop: str,
        language: str = "ENGLISH",
        stage: Optional[str] = None,
        activity: Optional[str] = None,
        das_min: Optional[int] = None,
        das_max: Optional[int] = None,
        sowing_date: Optional[date] = None,
        limit: int = 200,
        offset: int = 0,
    ) -> dict:
        """
        Return filtered schedule rows for a crop.

        If sowing_date is provided, each row gets:
          - calendar_date (ISO string)
          - days_from_today (int, negative = past, 0 = today, positive = future)
          - status ("past" | "today" | "upcoming")
        """
        crop = crop.upper()
        language = language.upper()

        sub = self._df[
            (self._df["crop"] == crop) &
            (self._df["language"] == language)
        ].copy()

        if sub.empty:
            return {"crop": crop, "language": language,
                    "total": 0, "items": [], "stages": []}

        if stage:
            sub = sub[sub["stage"].str.lower() == stage.lower()]
        if activity:
            sub = sub[sub["activity"].str.lower() == activity.lower()]
        if das_min is not None:
            sub = sub[sub["day"] >= das_min]
        if das_max is not None:
            sub = sub[sub["day"] <= das_max]

        sub = sub.sort_values(["day", "stage"])
        total = len(sub)

        page = sub.iloc[offset: offset + limit]
        today = date.today()

        items = []
        for _, row in page.iterrows():
            das = int(row["day"])
            item = {
                "id":          int(row["id"]),
                "das":         das,
                "stage":       row["stage"],
                "stage_icon":  STAGE_ICONS.get(row["stage"], "🌱"),
                "activity":    row["activity"],
                "direction":   row["direction"],
                "season":      row["season"],
                "description": row["description"],
            }
            if sowing_date:
                cal_date = sowing_date + timedelta(days=das)
                days_from = (cal_date - today).days
                item["calendar_date"]    = cal_date.isoformat()
                item["days_from_today"]  = days_from
                item["status"] = (
                    "today"    if days_from == 0 else
                    "past"     if days_from < 0 else
                    "upcoming"
                )
            items.append(item)

        return {
            "crop":     crop,
            "language": language,
            "icon":     CROP_ICONS.get(crop, "🌾"),
            "total":    total,
            "offset":   offset,
            "limit":    limit,
            "items":    items,
            "stages":   self._stages_for(crop, language),
        }

    # ── Today's tasks ─────────────────────────────────────────────────────────

    def today_tasks(
        self, crop: str, sowing_date: date,
        language: str = "ENGLISH",
    ) -> dict:
        """Return all tasks for today (exact DAS match)."""
        das = (date.today() - sowing_date).days
        if das < 0:
            return {"das": das, "sowing_date": sowing_date.isoformat(),
                    "message": "Sowing date is in the future.", "items": []}

        crop = crop.upper()
        language = language.upper()
        sub = self._df[
            (self._df["crop"] == crop) &
            (self._df["language"] == language) &
            (self._df["day"] == das)
        ]

        items = [
            {
                "id":          int(r["id"]),
                "das":         int(r["day"]),
                "stage":       r["stage"],
                "stage_icon":  STAGE_ICONS.get(r["stage"], "🌱"),
                "activity":    r["activity"],
                "description": r["description"],
            }
            for _, r in sub.iterrows()
        ]
        return {
            "crop":         crop,
            "language":     language,
            "sowing_date":  sowing_date.isoformat(),
            "today":        date.today().isoformat(),
            "das":          das,
            "tasks_count":  len(items),
            "current_stage": self._current_stage(crop, language, das),
            "items":        items,
        }

    # ── Current stage ─────────────────────────────────────────────────────────

    def current_stage(self, crop: str, das: int, language: str = "ENGLISH") -> dict:
        stage = self._current_stage(crop.upper(), language.upper(), das)
        return {
            "crop": crop.upper(), "das": das,
            "current_stage": stage,
            "icon": STAGE_ICONS.get(stage, "🌱") if stage else None,
        }

    def _current_stage(self, crop: str, language: str, das: int) -> Optional[str]:
        stages = self._stages_for(crop, language)
        if not stages:
            return None
        for s in stages:
            if s["min_das"] <= das <= s["max_das"]:
                return s["name"]
        return stages[-1]["name"]

    # ── Progress / summary ────────────────────────────────────────────────────

    def progress(self, crop: str, sowing_date: date, language: str = "ENGLISH") -> dict:
        """Crop progress dashboard summary given a sowing date."""
        crop = crop.upper()
        language = language.upper()
        today = date.today()
        das = max(0, (today - sowing_date).days)

        sub = self._df[(self._df["crop"] == crop) & (self._df["language"] == language)]
        max_das = int(sub["day"].max()) if not sub.empty else 0
        pct     = min(100, round(das / max_das * 100, 1)) if max_das else 0

        stages = self._stages_for(crop, language)
        current = self._current_stage(crop, language, das)

        today_count = int((sub["day"] == das).sum())
        past_count  = int((sub["day"] < das).sum())
        future_count= int((sub["day"] > das).sum())

        return {
            "crop":           crop,
            "language":       language,
            "icon":           CROP_ICONS.get(crop, "🌾"),
            "sowing_date":    sowing_date.isoformat(),
            "today":          today.isoformat(),
            "das":            das,
            "max_das":        max_das,
            "progress_pct":   pct,
            "days_remaining": max(0, max_das - das),
            "current_stage":  current,
            "stage_icon":     STAGE_ICONS.get(current, "🌱") if current else None,
            "today_tasks":    today_count,
            "completed_tasks":past_count,
            "upcoming_tasks": future_count,
            "stages":         stages,
        }

    # ── Week-grouped activities (mirrors dashboard groupedActivities) ─────────

    def weekly_groups(
        self, crop: str, stage: str,
        language: str = "ENGLISH",
        sowing_date: Optional[date] = None,
    ) -> list[dict]:
        """Return activities grouped by week number, matching the dashboard layout."""
        crop = crop.upper()
        language = language.upper()
        sub = self._df[
            (self._df["crop"] == crop) &
            (self._df["language"] == language) &
            (self._df["stage"].str.lower() == stage.lower())
        ].sort_values("day")

        today = date.today()
        groups: dict[int, dict] = {}

        for _, row in sub.iterrows():
            das = int(row["day"])
            week = das // 7 + 1
            key  = f"w{week}"
            if key not in groups:
                w_start = (week - 1) * 7
                w_end   = week * 7 - 1
                groups[key] = {
                    "week":  week,
                    "label": f"Week {week}  ·  DAS {w_start}–{w_end}",
                    "items": [],
                }
            item = {
                "id":          int(row["id"]),
                "das":         das,
                "stage":       row["stage"],
                "stage_icon":  STAGE_ICONS.get(row["stage"], "🌱"),
                "activity":    row["activity"],
                "description": row["description"],
            }
            if sowing_date:
                cal = sowing_date + timedelta(days=das)
                diff = (cal - today).days
                item["calendar_date"]   = cal.isoformat()
                item["days_from_today"] = diff
                item["status"] = ("today" if diff == 0 else "past" if diff < 0 else "upcoming")
            groups[key]["items"].append(item)

        return sorted(groups.values(), key=lambda x: x["week"])

    # ── Search ────────────────────────────────────────────────────────────────

    def search(
        self, q: str,
        crop: Optional[str] = None,
        activity: Optional[str] = None,
        limit: int = 50,
    ) -> list[dict]:
        """Full-text search across descriptions."""
        q_lower = q.lower()
        sub = self._df[self._df["description"].str.lower().str.contains(q_lower, na=False)]
        if crop:
            sub = sub[sub["crop"] == crop.upper()]
        if activity:
            sub = sub[sub["activity"].str.lower() == activity.lower()]
        return [
            {
                "id":          int(r["id"]),
                "crop":        r["crop"],
                "language":    r["language"],
                "stage":       r["stage"],
                "das":         int(r["day"]),
                "activity":    r["activity"],
                "description": r["description"],
            }
            for _, r in sub.head(limit).iterrows()
        ]


# Singleton
agronomy_engine = AgronomyEngine()
