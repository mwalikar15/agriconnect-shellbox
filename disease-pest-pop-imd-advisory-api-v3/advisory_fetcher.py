"""
advisory_fetcher.py
-------------------
Downloads the IMD district agro-advisory PDF and extracts its text.
Works with both PDF and direct HTML responses from the IMD endpoint.
"""

from __future__ import annotations

import io
import httpx
import fitz          # PyMuPDF


# ── Language → locale display name ──────────────────────────────────────────
SUPPORTED_LANGUAGES = {
    "English":   "English",
    "Hindi":     "हिन्दी",
    "Kannada":   "ಕನ್ನಡ",
    "Telugu":    "తెలుగు",
    "Tamil":     "தமிழ்",
    "Malayalam": "മലയാളം",
    "Marathi":   "मराठी",
    "Gujarati":  "ગુજરાતી",
    "Bengali":   "বাংলা",
    "Odia":      "ଓଡ଼ିଆ",
    "Punjabi":   "ਪੰਜਾਬੀ",
    "Assamese":  "অসমীয়া",
}

IMD_ADVISORY_URL = (
    "https://imdagrimet.gov.in/Services/DistrictBulletin.php"
    "?state={state}&district={district}&language={language}"
)


async def fetch_advisory_text(
    state: str,
    district: str,
    language: str = "English",
    timeout: float = 30.0,
) -> str:
    """
    Download the IMD advisory PDF (or HTML) for the given state/district/language
    and return its plain-text content.

    Raises:
        httpx.HTTPStatusError  – non-2xx HTTP response
        RuntimeError           – empty or unreadable content
    """
    url = IMD_ADVISORY_URL.format(
        state=state,
        district=district,
        language=language,
    )

    headers = {
        "User-Agent": (
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
            "AppleWebKit/537.36 (KHTML, like Gecko) "
            "Chrome/123.0.0.0 Safari/537.36"
        ),
        "Accept": "application/pdf,text/html,*/*",
        "Referer": "https://imdagrimet.gov.in/",
    }

    async with httpx.AsyncClient(
        follow_redirects=True,
        timeout=timeout,
        verify=False,            # IMD sometimes has cert issues
    ) as client:
        response = await client.get(url, headers=headers)
        response.raise_for_status()

    content_type = response.headers.get("content-type", "")
    raw = response.content

    if not raw:
        raise RuntimeError("IMD returned an empty response.")

    # ── PDF response ──────────────────────────────────────────────────────────
    if "pdf" in content_type or raw[:4] == b"%PDF":
        return _extract_pdf_text(raw)

    # ── HTML/text response ────────────────────────────────────────────────────
    text = raw.decode("utf-8", errors="replace").strip()
    if len(text) < 100:
        raise RuntimeError(f"Advisory content too short ({len(text)} chars). "
                           "District may not have an advisory yet.")
    return text


def _extract_pdf_text(pdf_bytes: bytes) -> str:
    """Extract all text from a PDF byte-string using PyMuPDF."""
    doc = fitz.open(stream=io.BytesIO(pdf_bytes), filetype="pdf")
    pages = [page.get_text("text") for page in doc]
    doc.close()
    full_text = "\n\n".join(pages).strip()
    if not full_text:
        raise RuntimeError("PDF parsed successfully but contained no extractable text.")
    return full_text
