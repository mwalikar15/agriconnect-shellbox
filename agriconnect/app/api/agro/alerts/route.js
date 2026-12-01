// app/api/agro/alerts/route.js
// Server-side proxy → Python backend /api/v1/alerts
// Fixes CORS: browser calls /api/agro/alerts (same origin),
// Next.js server forwards to AGRO_API_URL server-to-server.

export const runtime = 'nodejs';

const AGRO_API_URL = process.env.AGRO_API_URL || process.env.ADVISORY_API_URL || 'http://127.0.0.1:8000';

export async function GET(request) {
  if (!AGRO_API_URL) {
    return Response.json(
      { error: 'AGRO_API_URL is not configured' },
      { status: 503 }
    );
  }

  // Forward all query params (lat, lon, crops, …) as-is
  const { searchParams } = new URL(request.url);
  const upstream = `${AGRO_API_URL}/api/v1/alerts?${searchParams.toString()}`;

  try {
    const upstream_res = await fetch(upstream, {
      headers: { 'Accept': 'application/json' },
      // Pass AbortSignal so cancellation propagates
      signal: request.signal,
    });

    const data = await upstream_res.json();
    return Response.json(data, { status: upstream_res.status });
  } catch (err) {
    console.error('[agro/alerts proxy] error:', err);
    return Response.json(
      { error: 'Failed to reach agronomy service', detail: err.message },
      { status: 502 }
    );
  }
}
