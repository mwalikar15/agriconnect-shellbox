'use client';

export default function WeatherWidget({ weatherData, compact = false }) {
  if (!weatherData) {
    return (
      <div className="weather-card">
        <div className="d-flex align-items-center gap-2">
          <i className="bi bi-cloud-slash" style={{ fontSize: '1.5rem' }}></i>
          <div>
            <div style={{ fontWeight: 600 }}>Weather data unavailable</div>
            <div style={{ fontSize: '0.82rem', opacity: 0.7 }}>Check back later</div>
          </div>
        </div>
      </div>
    );
  }

  const { current, forecast, fetched_at } = weatherData;
  const weatherIcons = {
    'Clear': 'bi-sun-fill',
    'Clouds': 'bi-cloud-fill',
    'Rain': 'bi-cloud-rain-fill',
    'Drizzle': 'bi-cloud-drizzle-fill',
    'Thunderstorm': 'bi-cloud-lightning-rain-fill',
    'Snow': 'bi-cloud-snow-fill',
  };

  const getDayName = (dateStr) => {
    const d = new Date(dateStr);
    return d.toLocaleDateString('en-US', { weekday: 'short' });
  };

  const icon = weatherIcons[current.weather[0]?.main] || 'bi-cloud';

  return (
    <div className="weather-card">
      <div className="d-flex justify-content-between align-items-start mb-3">
        <div>
          <div className="weather-temp">{current.temp}°C</div>
          <div className="weather-desc">{current.weather[0]?.description}</div>
        </div>
        <i className={`bi ${icon}`} style={{ fontSize: compact ? '2rem' : '2.8rem', opacity: 0.8 }}></i>
      </div>

      <div className="d-flex gap-3 flex-wrap mb-2">
        <div className="weather-detail">
          <i className="bi bi-droplet-fill"></i> {current.humidity}%
        </div>
        <div className="weather-detail">
          <i className="bi bi-wind"></i> {current.wind_speed} km/h
        </div>
        <div className="weather-detail">
          <i className="bi bi-thermometer-half"></i> Feels {current.feels_like}°C
        </div>
        {!compact && (
          <div className="weather-detail">
            <i className="bi bi-brightness-high-fill"></i> UV {current.uvi}
          </div>
        )}
      </div>

      {forecast && forecast.length > 0 && (
        <div className="weather-forecast-strip">
          {forecast.map((day, idx) => (
            <div key={idx} className="weather-forecast-day">
              <div className="day-name">{getDayName(day.dt)}</div>
              <i className={`bi ${weatherIcons[day.weather[0]?.main] || 'bi-cloud'}`} style={{ fontSize: '1.1rem' }}></i>
              <div className="day-temp">{day.temp_max}°</div>
              <div className="day-rain">
                {day.pop > 0 ? `${Math.round(day.pop * 100)}% 🌧` : '—'}
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="mt-3" style={{ fontSize: '0.72rem', opacity: 0.5 }}>
        Last updated: {new Date(fetched_at).toLocaleString()}
      </div>
    </div>
  );
}
