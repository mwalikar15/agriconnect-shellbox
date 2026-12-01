import { NextResponse } from 'next/server';

export async function GET(request) {
  const { searchParams } = new URL(request.url);
  const lat = searchParams.get('lat');
  const lon = searchParams.get('lon');
  const date = searchParams.get('date');

  if (!lat || !lon || !date) {
    return NextResponse.json({ error: 'Missing lat, lon, or date' }, { status: 400 });
  }

  try {
    // 1. Fetch location name (Nominatim)
    const locPromise = fetch(`https://nominatim.openstreetmap.org/reverse?lat=${lat}&lon=${lon}&format=json`, {
      headers: {
        'User-Agent': 'AgriConnect-App (Contact: info@agriconnect.com)'
      }
    }).then(res => res.json()).catch(() => ({ address: { city: 'Unknown' } }));

    // Snap coordinates to 0.125 degree grid for GFS models
    const latGfs = (Math.floor(parseFloat(lat) / 0.125) * 0.125).toFixed(3);
    const lonGfs = (Math.floor(parseFloat(lon) / 0.125) * 0.125).toFixed(3);

    // 2. Fetch MME forecast data
    const mmeUrl = `https://mausamgram.imd.gov.in/test4_mme.php?lat_gfs=${latGfs}&lon_gfs=${lonGfs}&date=${date}00_3hr_0p125`;
    const mmePromise = fetch(mmeUrl).then(res => res.json()).catch(() => null);

    // 3. Fetch RTBC realtime bias-corrected data
    const rtbcUrl = `https://mausamgram.imd.gov.in/rtbc_proxy.php?lat=${latGfs}&lon=${lonGfs}&date=${date}&fcst_ic_utc=00`;
    const rtbcPromise = fetch(rtbcUrl).then(res => res.json()).catch(() => null);

    // 4. Fetch 5-day warning colors concurrently
    const warningsPromises = [1, 2, 3, 4, 5].map(day =>
      fetch(`https://mausamgram.imd.gov.in/get_warning_color_working.php?lat=${lat}&lon=${lon}&day=${day}`)
        .then(res => res.json())
        .then(data => data.content_color || 'green')
        .catch(() => 'green')
    );

    // Wait for all requests to finish
    const [locData, mmeData, rtbcData, ...warnings] = await Promise.all([
      locPromise,
      mmePromise,
      rtbcPromise,
      ...warningsPromises
    ]);

    // Extract location name gracefully
    let locationName = 'Unknown Location';
    if (locData && locData.address) {
      locationName = locData.address.city || locData.address.town || locData.address.village || locData.address.state_district || locData.display_name;
    }

    return NextResponse.json({
      locationName,
      warnings,
      mme: mmeData,
      rtbc: rtbcData
    });
  } catch (error) {
    console.error('Error fetching weather data:', error);
    return NextResponse.json({ error: 'Failed to fetch weather data' }, { status: 500 });
  }
}
