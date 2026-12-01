// app/api/agro/today/[crop]/route.js
// Server-side proxy → Python backend /agronomy/today/:crop
// Usage: GET /api/agro/today/paddy?sowing_date=2025-06-15

export const runtime = 'nodejs';

const AGRO_API_URL = process.env.AGRO_API_URL || process.env.ADVISORY_API_URL || 'http://127.0.0.1:8000';

export async function GET(request, { params }) {
  if (!AGRO_API_URL) {
    return Response.json(
      { error: 'AGRO_API_URL is not configured' },
      { status: 503 }
    );
  }

  const { crop } = await params;
  const { searchParams } = new URL(request.url);
  const upstream = `${AGRO_API_URL}/agronomy/today/${encodeURIComponent(crop)}?${searchParams.toString()}`;

  try {
    const upstream_res = await fetch(upstream, {
      headers: { 'Accept': 'application/json' },
      signal: request.signal,
    });

    const data = await upstream_res.json();
    return Response.json(data, { status: upstream_res.status });
  } catch (err) {
    console.error('[agro/today proxy] error:', err);
    return Response.json(
      { error: 'Failed to reach agronomy service', detail: err.message },
      { status: 502 }
    );
  }
}
