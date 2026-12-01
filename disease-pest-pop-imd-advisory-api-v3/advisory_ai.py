"""
advisory_ai.py
--------------
Uses Groq (Llama-3.3-70B / Llama-3.1-8B) for:
  extract_advisory(raw_text) -> structured JSON from raw IMD bulletin

Translation is NOT done here (removed per requirements).
Only English structured JSON output.
"""

import os
import sys
import json
import re
from typing import Any

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from groq import Groq
from config import GROQ_API_KEY

PRIMARY_MODEL  = "llama-3.3-70b-versatile"
FALLBACK_MODEL = "llama-3.1-8b-instant"


def _get_client() -> Groq:
    key = GROQ_API_KEY or os.environ.get("GROQ_API_KEY", "")
    if not key or key == "YOUR_GROQ_KEY_HERE":
        raise RuntimeError(
            "GROQ_API_KEY not set.\n"
            "Free key at https://console.groq.com\n"
            "Set via: export GROQ_API_KEY=gsk_..."
        )
    return Groq(api_key=key)


_EXTRACT_SYSTEM = """\
You are an expert agricultural data analyst.
Extract information from an IMD Agro-advisory bulletin.
Return ONLY a valid JSON object with this exact structure (no markdown, no explanation):

{
  "bulletin_period": "string",
  "issued_date": "DD-MM-YYYY",
  "district": "string",
  "state": "string",
  "issuing_authority": "string",
  "weather_summary": "string (2-4 sentences)",
  "weather_forecast": [
    {
      "day": "DAY-1 (DD.MM.YYYY)",
      "rainfall_mm": 0,
      "max_temp_c": 35,
      "min_temp_c": 21,
      "max_rh_pct": 62,
      "min_rh_pct": 33,
      "wind_speed_kmph": 4,
      "cloud_cover_octa": 3
    }
  ],
  "general_advisories": ["string"],
  "crop_advisories": [
    {
      "crop": "string",
      "stage": "string",
      "pests_diseases": ["string"],
      "advisories": ["string"]
    }
  ],
  "livestock_advisories": ["string"],
  "extended_forecast": "string",
  "special_notes": ["string"]
}
Use null for missing numbers. Use [] for missing lists.
All text must be in English."""


def _clean_json(raw: str) -> str:
    raw = raw.strip()
    raw = re.sub(r"^```(?:json)?\s*", "", raw)
    raw = re.sub(r"\s*```$", "", raw)
    return raw.strip()


def _chat(system: str, user: str, max_tokens: int = 4096,
          model: str = PRIMARY_MODEL) -> str:
    client = _get_client()
    for m in (model, FALLBACK_MODEL):
        try:
            resp = client.chat.completions.create(
                model=m,
                messages=[
                    {"role": "system", "content": system},
                    {"role": "user",   "content": user},
                ],
                max_tokens=max_tokens,
                temperature=0.1,
            )
            return resp.choices[0].message.content or ""
        except Exception as exc:
            if "rate" in str(exc).lower() and m == model:
                continue
            raise
    raise RuntimeError("Both Groq models failed.")


def extract_advisory(raw_text: str) -> dict[str, Any]:
    """
    Send raw IMD bulletin text to Groq/Llama and return structured JSON dict.
    Output is always in English.
    Raises RuntimeError if the model returns invalid JSON.
    """
    raw_json = _clean_json(_chat(
        _EXTRACT_SYSTEM,
        "Extract the crop advisory from this IMD bulletin:\n\n" + raw_text[:10_000]
    ))
    try:
        return json.loads(raw_json)
    except json.JSONDecodeError as exc:
        # Try to salvage partial JSON
        b, e = raw_json.find("{"), raw_json.rfind("}")
        if b != -1 and e != -1:
            try:
                return json.loads(raw_json[b:e + 1])
            except Exception:
                pass
        raise RuntimeError(
            f"Groq returned invalid JSON: {exc}\n{raw_json[:400]}"
        )
