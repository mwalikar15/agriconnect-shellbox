"use client";

const LEGENDS = {
  NDVI: {
    label: "NDVI Scale",
    stops: ["-1", "0", "0.5", "1"],
    gradient:
      "linear-gradient(to right, #0c2c84, #8c510a, #d8b365, #a6d96a, #1a9641, #00441b)",
  },
  EVI: {
    label: "EVI Scale",
    stops: ["-1", "0", "0.5", "1"],
    gradient:
      "linear-gradient(to right, #542788, #b35806, #f1a340, #a6dba0, #1b7837)",
  },
  EVI2: {
    label: "EVI2 Scale",
    stops: ["-1", "0", "0.5", "1"],
    gradient:
      "linear-gradient(to right, #762a83, #af8dc3, #e7d4e8, #7fbf7b, #1b7837)",
  },
  NDWI: {
    label: "NDWI Scale",
    stops: ["-1", "0", "0.5", "1"],
    gradient:
      "linear-gradient(to right, #8c510a, #d8b365, #f6e8c3, #67a9cf, #01665e)",
  },
};

export default function Legend({ layer = "NDVI" }) {
  const config = LEGENDS[layer] || LEGENDS.NDVI;

  return (
    <div
      style={{
        position: "absolute",
        bottom: "20px",
        left: "20px",
        background: "white",
        padding: "10px",
        borderRadius: "8px",
        fontSize: "12px",
      }}
    >
      <strong>{config.label}</strong>

      <div
        style={{
          width: "200px",
          height: "10px",
          background: config.gradient,
        }}
      />

      <div className="d-flex justify-content-between mt-1">
        {config.stops.map((stop) => (
          <span key={stop}>{stop}</span>
        ))}
      </div>
    </div>
  );
}
