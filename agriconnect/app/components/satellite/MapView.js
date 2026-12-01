"use client";

import { MapContainer, TileLayer, GeoJSON, useMap } from "react-leaflet";
import { useEffect, useRef } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { getNDVIColor } from "../../utils/colorScale";
import Legend from "./Legend";

// Fix resize issue
function ResizeMap() {
  const map = useMap();
  const containerRef = useRef(null);

  useEffect(() => {
    const handleResize = () => map.invalidateSize();
    const frame = requestAnimationFrame(handleResize);
    const timers = [150, 350, 700].map((delay) =>
      setTimeout(handleResize, delay),
    );
    containerRef.current = map.getContainer();

    const observer =
      typeof ResizeObserver !== "undefined"
        ? new ResizeObserver(handleResize)
        : null;
    if (observer && containerRef.current) {
      observer.observe(containerRef.current);
    }

    window.addEventListener("resize", handleResize);
    return () => {
      cancelAnimationFrame(frame);
      timers.forEach(clearTimeout);
      observer?.disconnect();
      window.removeEventListener("resize", handleResize);
    };
  }, [map]);

  return null;
}

// Fit polygon
function FitBounds({ coords }) {
  const map = useMap();

  useEffect(() => {
    const bounds = L.latLngBounds(coords);
    map.fitBounds(bounds, { padding: [20, 20] });
  }, [coords, map]);

  return null;
}

export default function MapView({ geojson, value, tileUrl, layer }) {
  const geometry = geojson?.type === "Feature" ? geojson.geometry : geojson;
  if (!geometry?.coordinates?.[0]) {
    return null;
  }

  const ring = Array.isArray(geometry.coordinates[0]?.[0])
    ? geometry.coordinates[0]
    : geometry.coordinates;
  if (!Array.isArray(ring?.[0])) {
    return null;
  }

  const feature = {
    type: "Feature",
    properties: geojson?.properties || {},
    geometry: { ...geometry, coordinates: [ring] },
  };
  const coords = ring.map(([lng, lat]) => [lat, lng]);

  return (
    <div className="satellite-map-view h-100 w-100 position-relative">
      <MapContainer
        center={[coords[0][0], coords[0][1]]}
        zoom={25}
        className="h-100 w-100"
      >
        <ResizeMap />

        <TileLayer
          url="https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}"
          opacity={0.85}
        />

        {tileUrl && <TileLayer key={tileUrl} url={tileUrl} opacity={1} />}

        <GeoJSON
          key={`${layer}-${tileUrl || "boundary"}`}
          data={feature}
          style={() => ({
            color: "#6a1b9a",
            weight: 2,
            fillColor: tileUrl ? "transparent" : getNDVIColor(value),
            fillOpacity: tileUrl ? 0 : 0.55,
          })}
        />

        <FitBounds coords={coords} />
      </MapContainer>

      <Legend layer={layer} />
    </div>
  );
}
