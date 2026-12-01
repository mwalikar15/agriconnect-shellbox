"use client";

import { useEffect, useMemo, useState } from "react";
import MapView from "./MapView";
import { getUnixTimeRange } from "../../utils/unixTime";

const getPlotPolygonId = (plot) => plot?.polygonId || "";

const getPlotBoundary = (plot) => {
  let boundary = plot?.boundary;
  if (typeof boundary === "string") {
    try {
      boundary = JSON.parse(boundary);
    } catch {
      return null;
    }
  }

  if (!boundary) return null;

  if (boundary.type === "Feature") return boundary;
  if (boundary.type === "Polygon") {
    return { type: "Feature", properties: {}, geometry: boundary };
  }

  return null;
};

const formatDate = (unixSeconds) =>
  unixSeconds
    ? new Date(unixSeconds * 1000).toLocaleDateString("en-IN", {
        day: "2-digit",
        month: "short",
        year: "numeric",
      })
    : "-";

const formatNumber = (value) =>
  Number.isFinite(Number(value))
    ? Number.isInteger(Number(value))
      ? String(Number(value))
      : Number(value).toFixed(2)
    : "-";

const layerGuide = {
  TRUECOLOR: {
    label: "Natural view",
    help: "See the field like a photo from above.",
  },
  FALSECOLOR: {
    label: "Crop stress view",
    help: "Spot weak vegetation and bare patches faster.",
  },
  NDVI: {
    label: "Crop greenness",
    help: "Best quick check for crop vigor.",
  },
  EVI: {
    label: "Canopy growth",
    help: "Useful when crop cover is dense.",
  },
  EVI2: {
    label: "Crop growth",
    help: "Checks canopy strength with fewer bands.",
  },
  NRI: {
    label: "Nitrogen watch",
    help: "Helps flag possible nutrition stress.",
  },
  DSWI: {
    label: "Dryness watch",
    help: "Highlights possible water stress.",
  },
  NDWI: {
    label: "Moisture watch",
    help: "Checks crop and soil moisture signal.",
  },
};

const statGuide = {
  max: "Best patch",
  mean: "Field average",
  median: "Typical zone",
  min: "Weakest patch",
  deviation: "Unevenness",
  num: "Pixels checked",
};

const severityCopy = {
  danger: "Visit today",
  warning: "Needs attention",
  success: "Looks good",
  info: "Check field",
  secondary: "Waiting data",
};

const getLayerLabel = (key) => layerGuide[key]?.label || key;

const getLayerHelp = (key) =>
  layerGuide[key]?.help || "Use this satellite layer with field observations.";

const formatImageType = (type) => {
  const normalized = String(type || "Satellite").toLowerCase();
  if (normalized.includes("sentinel")) return "Sentinel-2";
  if (normalized.includes("landsat")) return "Landsat 8";
  return type || "Satellite";
};

const appendApiKey = (url, apiKey) => {
  if (!url) return url;
  const secureUrl = url.replace(/^http:\/\//i, "https://");
  if (secureUrl.includes("appid=")) return secureUrl;
  const separator = secureUrl.includes("?") ? "&" : "?";
  return `${secureUrl}${separator}appid=${encodeURIComponent(apiKey)}`;
};

const clamp = (value, min, max) => Math.min(Math.max(value, min), max);

const normalize = (value, min, max) => {
  if (value == null || max === min) return null;
  return clamp(((value - min) / (max - min)) * 100, 0, 100);
};

const toNumber = (value) => {
  const nextValue = Number(value);
  return Number.isFinite(nextValue) ? nextValue : null;
};

const getBiomassScore = (layer, mean) => {
  if (mean == null) return null;

  switch (layer) {
    case "NDVI":
      return normalize(mean, 0.2, 0.8);
    case "EVI":
    case "EVI2":
      return normalize(mean, 0.1, 0.7);
    case "NDWI":
      return normalize(mean, -0.1, 0.5);
    case "DSWI":
      return normalize(0.75 - mean, 0, 0.75);
    case "NRI":
      return normalize(mean, 0, 1);
    default:
      return normalize(mean, 0, 1);
  }
};

const estimateBiomass = ({ NDVI, EVI, EVI2 }) => {
  let biomass = null;
  let method = "";
  let confidence = "";

  if (EVI2 != null) {
    biomass = 25 * Math.pow(EVI2, 2) + 5 * EVI2;
    method = "EVI2 regression";
    confidence = "Moderate";
  } else if (EVI != null) {
    biomass = 25 * Math.pow(EVI, 2) + 5 * EVI;
    method = "EVI regression";
    confidence = "Moderate";
  } else if (NDVI != null) {
    biomass = 20 * NDVI - 2;
    method = "NDVI linear proxy";
    confidence = "Low";
  }

  return biomass != null
    ? {
        value: Math.max(0, Number(biomass.toFixed(2))),
        method,
        confidence,
      }
    : null;
};

const getIndexInsight = (layer, stats) => {
  const mean = toNumber(stats?.mean);
  const min = toNumber(stats?.min);
  const deviation = toNumber(stats?.std ?? stats?.deviation);
  const biomassScore = getBiomassScore(layer, mean);

  if (mean == null) {
    return {
      severity: "secondary",
      title: "Stats unavailable",
      message: "Select an image with stats metadata to generate advisories.",
      advisory: "No satellite advisory can be generated yet.",
      biomassScore,
      biomassLabel: "Unavailable",
    };
  }

  const variabilityWarning =
    deviation != null && deviation > 0.12
      ? " Field variability is high; inspect weaker zones before applying inputs."
      : "";
  const weakPatchWarning =
    min != null && min < 0.15
      ? " Some pixels are very weak and may need ground verification."
      : "";

  if (layer === "NDVI") {
    if (mean < 0.2) {
      return {
        severity: "danger",
        title: "Low crop vigor warning",
        message: "NDVI indicates sparse vegetation or stressed crop cover.",
        advisory:
          "Check irrigation, pest pressure, nutrient deficiency, and crop establishment in the plot.",
        biomassScore,
        biomassLabel: "Low",
      };
    }
    if (mean < 0.35) {
      return {
        severity: "warning",
        title: "Moderate vegetation stress",
        message: `NDVI is below the healthy growth range.${weakPatchWarning}${variabilityWarning}`,
        advisory:
          "Prioritize field scouting and schedule corrective irrigation or nutrition if symptoms match.",
        biomassScore,
        biomassLabel: "Moderate",
      };
    }
    return {
      severity: "success",
      title: "Healthy vegetation signal",
      message: `NDVI suggests acceptable canopy vigor.${variabilityWarning}`,
      advisory:
        "Maintain current crop management and continue periodic monitoring.",
      biomassScore,
      biomassLabel: biomassScore >= 55 ? "Good" : "Moderate",
    };
  }

  if (["EVI", "EVI2"].includes(layer)) {
    if (mean < 0.18) {
      return {
        severity: "danger",
        title: "Low canopy vigor warning",
        message: `${layer} indicates weak canopy activity or early crop stress.`,
        advisory:
          "Verify plant population, leaf color, irrigation status, and recent pest or disease symptoms.",
        biomassScore,
        biomassLabel: "Low",
      };
    }
    if (mean < 0.32) {
      return {
        severity: "warning",
        title: "Canopy growth needs attention",
        message: `${layer} is moderate and may indicate uneven growth.${variabilityWarning}`,
        advisory:
          "Scout representative zones and consider nutrition or irrigation correction after field validation.",
        biomassScore,
        biomassLabel: "Moderate",
      };
    }
    return {
      severity: "success",
      title: "Good canopy development",
      message: `${layer} indicates active vegetation growth.${variabilityWarning}`,
      advisory:
        "Continue the current management plan and monitor trend changes.",
      biomassScore,
      biomassLabel: "Good",
    };
  }

  if (layer === "NDWI") {
    if (mean < 0.05) {
      return {
        severity: "warning",
        title: "Moisture stress warning",
        message: "NDWI indicates low vegetation or soil moisture signal.",
        advisory:
          "Check soil moisture and irrigation coverage, especially in lighter soils and plot edges.",
        biomassScore,
        biomassLabel: "Moisture limited",
      };
    }
    if (mean > 0.45) {
      return {
        severity: "warning",
        title: "Excess moisture signal",
        message:
          "NDWI is high and may indicate waterlogging or saturated zones.",
        advisory:
          "Inspect drainage and avoid irrigation until field moisture conditions are confirmed.",
        biomassScore,
        biomassLabel: "Moist",
      };
    }
    return {
      severity: "success",
      title: "Moisture signal acceptable",
      message: `NDWI is within a balanced range.${variabilityWarning}`,
      advisory:
        "Maintain irrigation scheduling and keep monitoring after rainfall.",
      biomassScore,
      biomassLabel: "Balanced",
    };
  }

  if (layer === "DSWI") {
    if (mean > 0.45) {
      return {
        severity: "warning",
        title: "Dryness stress warning",
        message: "DSWI indicates possible water stress in the plot.",
        advisory:
          "Review irrigation timing and inspect crop leaves for wilting or rolling symptoms.",
        biomassScore,
        biomassLabel: "Stress risk",
      };
    }
    return {
      severity: "success",
      title: "Dryness stress is limited",
      message: `DSWI does not show a strong dry-stress signal.${variabilityWarning}`,
      advisory:
        "Continue moisture monitoring and adjust irrigation to weather conditions.",
      biomassScore,
      biomassLabel: "Stable",
    };
  }

  if (layer === "NRI") {
    if (mean < 0.25) {
      return {
        severity: "warning",
        title: "Nutrient stress warning",
        message:
          "NRI is low and may indicate nitrogen or canopy nutrition stress.",
        advisory:
          "Compare with crop stage and leaf symptoms before planning fertilizer correction.",
        biomassScore,
        biomassLabel: "Low",
      };
    }
    return {
      severity: "success",
      title: "Nutrient reflectance acceptable",
      message: `NRI is in an acceptable range.${variabilityWarning}`,
      advisory:
        "Keep nutrient management aligned with crop stage and soil test guidance.",
      biomassScore,
      biomassLabel: "Acceptable",
    };
  }

  return {
    severity: "info",
    title: "Index advisory",
    message: `${layer} mean is ${formatNumber(mean)}.${variabilityWarning}`,
    advisory:
      "Use this signal with field observations before taking corrective action.",
    biomassScore,
    biomassLabel: biomassScore >= 50 ? "Moderate" : "Low",
  };
};

export default function LayerPanel({
  plot,
  imageSearchUrl,
  apiKey,
  days = 30,
}) {
  const [layer, setLayer] = useState("NDVI");
  const [images, setImages] = useState([]);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [stats, setStats] = useState(null);
  const [vegetationStats, setVegetationStats] = useState({});
  const [loadingImages, setLoadingImages] = useState(false);
  const [loadingStats, setLoadingStats] = useState(false);
  const [error, setError] = useState("");

  const availableLayers = useMemo(() => {
    if (!images || images.length === 0) {
      return [
        "TRUECOLOR",
        "FALSECOLOR",
        "NDVI",
        "EVI",
        "EVI2",
        "NRI",
        "DSWI",
        "NDWI",
      ];
    }
    const keys = new Set();
    images.forEach((img) => {
      if (img.tile) {
        Object.keys(img.tile).forEach((k) => keys.add(k.toUpperCase()));
      }
    });
    return Array.from(keys);
  }, [images]);

  useEffect(() => {
    if (availableLayers.length > 0 && !availableLayers.includes(layer)) {
      setLayer(availableLayers.includes("NDVI") ? "NDVI" : availableLayers[0]);
    }
  }, [availableLayers, layer]);

  const polygonId = getPlotPolygonId(plot);
  const geojson = useMemo(() => getPlotBoundary(plot), [plot]);
  const selectedImage = images[selectedIndex] || null;
  const layerKey = layer.toLowerCase();
  const tileUrl = appendApiKey(selectedImage?.tile?.[layerKey], apiKey);
  const statsUrl = appendApiKey(selectedImage?.stats?.[layerKey], apiKey);

  useEffect(() => {
    let ignore = false;

    const loadImages = async () => {
      setImages([]);
      setStats(null);
      setVegetationStats({});
      setSelectedIndex(0);
      setError("");

      if (!polygonId) {
        setError("AgroMonitoring polygon ID is missing for this plot.");
        return;
      }

      if (!imageSearchUrl || !apiKey) {
        setError("AgroMonitoring satellite API config is missing.");
        return;
      }

      const { start, end } = getUnixTimeRange(days);
      const params = new URLSearchParams({
        start: String(start),
        end: String(end),
        polyid: polygonId,
        appid: apiKey,
      });

      setLoadingImages(true);
      try {
        const res = await fetch(`${imageSearchUrl}?${params.toString()}`);
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data?.message || "Failed to load satellite images");
        }

        if (!ignore) {
          const nextImages = Array.isArray(data)
            ? data.sort((a, b) => Number(b.dt || 0) - Number(a.dt || 0))
            : [];
          setImages(nextImages);
          if (nextImages.length === 0) {
            setError("No satellite images found for this plot period.");
          }
        }
      } catch (err) {
        if (!ignore) {
          setError(err?.message || "Failed to load satellite images");
        }
      } finally {
        if (!ignore) setLoadingImages(false);
      }
    };

    loadImages();
    return () => {
      ignore = true;
    };
  }, [apiKey, days, imageSearchUrl, polygonId]);

  useEffect(() => {
    let ignore = false;

    const loadStats = async () => {
      setStats(null);
      if (!statsUrl) return;

      setLoadingStats(true);
      try {
        const res = await fetch(statsUrl);
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data?.message || "Failed to load satellite stats");
        }
        if (!ignore) setStats(data);
      } catch (err) {
        if (!ignore) {
          setError(err?.message || "Failed to load satellite stats");
        }
      } finally {
        if (!ignore) setLoadingStats(false);
      }
    };

    loadStats();
    return () => {
      ignore = true;
    };
  }, [statsUrl]);

  useEffect(() => {
    let ignore = false;

    const loadVegetationStats = async () => {
      setVegetationStats({});

      const entries = ["ndvi", "evi", "evi2"]
        .map((key) => [
          key.toUpperCase(),
          appendApiKey(selectedImage?.stats?.[key], apiKey),
        ])
        .filter(([, url]) => Boolean(url));

      if (entries.length === 0) return;

      const results = await Promise.all(
        entries.map(async ([key, url]) => {
          try {
            const res = await fetch(url);
            const data = await res.json();
            if (!res.ok) return null;
            return [key, data];
          } catch {
            return null;
          }
        }),
      );

      if (!ignore) {
        setVegetationStats(
          Object.fromEntries(results.filter((result) => Boolean(result))),
        );
      }
    };

    loadVegetationStats();
    return () => {
      ignore = true;
    };
  }, [apiKey, selectedImage]);

  const statRows = [
    ["max", stats?.max],
    ["mean", stats?.mean],
    ["median", stats?.median],
    ["min", stats?.min],
    ["deviation", stats?.std ?? stats?.deviation],
    ["num", stats?.num],
  ];
  const insight = useMemo(() => getIndexInsight(layer, stats), [layer, stats]);
  const estimatedBiomass = useMemo(
    () =>
      estimateBiomass({
        NDVI: toNumber(vegetationStats.NDVI?.mean),
        EVI: toNumber(vegetationStats.EVI?.mean),
        EVI2: toNumber(vegetationStats.EVI2?.mean),
      }),
    [vegetationStats],
  );
  const selectedLayerLabel = getLayerLabel(layer);
  const selectedLayerHelp = getLayerHelp(layer);
  const biomassScore = insight.biomassScore ?? 0;

  return (
    <div className="satellite-layer-panel row g-3 w-100 p-3 bg-white m-0 align-items-stretch">
      <div className="col-12 col-xl-7">
        <div className="satellite-map-shell w-100 rounded overflow-hidden border bg-light position-relative">
          {geojson ? (
            <MapView
              geojson={geojson}
              value={stats?.mean ?? 0}
              tileUrl={tileUrl}
              layer={layer}
            />
          ) : (
            <div className="d-flex align-items-center justify-content-center h-100 p-4 text-center text-muted">
              <div>
                <i className="bi bi-map fs-1 d-block mb-2 text-success"></i>
                <span>Plot boundary is missing.</span>
              </div>
            </div>
          )}
        </div>

        <div className="satellite-date-strip mt-2 border rounded bg-light">
          <div className="d-flex align-items-stretch overflow-auto">
            {loadingImages && (
              <div className="p-3 small text-muted d-flex align-items-center gap-2">
                <span className="spinner-border spinner-border-sm"></span>
                <span>Loading satellite images...</span>
              </div>
            )}

            {!loadingImages && images.length === 0 && (
              <div className="p-3 small text-muted">No images</div>
            )}

            {!loadingImages &&
              images.map((image, index) => (
                <button
                  key={`${image.dt}-${index}`}
                  type="button"
                  className={`satellite-date-card btn text-start rounded-0 border-0 border-end ${
                    selectedIndex === index
                      ? "bg-success-subtle"
                      : "bg-white text-body"
                  }`}
                  aria-pressed={selectedIndex === index}
                  onClick={() => setSelectedIndex(index)}
                >
                  <div className="fw-semibold small mb-2">
                    {formatDate(image.dt)}
                  </div>
                  <div className="d-flex flex-wrap gap-2 small mb-2">
                    <span>
                      <i className="bi bi-bounding-box me-1"></i>
                      {image.dc ?? "-"}%
                    </span>
                    <span>
                      <i className="bi bi-cloud me-1"></i>
                      {image.cl ?? "-"}%
                    </span>
                  </div>
                  <div className="small text-nowrap">
                    <i className="bi bi-broadcast-pin me-1"></i>
                    {formatImageType(image.type)}
                  </div>
                </button>
              ))}
          </div>
        </div>
      </div>

      <aside className="col-12 col-xl-5">
        <div className="satellite-insight-card h-100 border rounded bg-white shadow-sm">
          <div className="d-flex flex-column gap-3">
            <div>
              <label className="form-label small fw-semibold text-muted mb-1">
                <i className="bi bi-layers me-1"></i>
                Layer
              </label>
              <select
                className="form-select"
                value={layer}
                onChange={(e) => setLayer(e.target.value)}
              >
                {availableLayers.map((key) => (
                  <option key={key} value={key}>
                    {getLayerLabel(key)} ({key})
                  </option>
                ))}
              </select>
            </div>

            <div className="d-flex align-items-start justify-content-between gap-3">
              <div>
                <div className="text-uppercase text-success fw-semibold small">
                  Satellite field check
                </div>
                <h6 className="mb-1 mt-1 fw-bold">{selectedLayerLabel}</h6>
                <p className="small text-muted mb-0">{selectedLayerHelp}</p>
              </div>
              <span
                className={`badge rounded-pill text-bg-${insight.severity} px-3 py-2`}
              >
                {severityCopy[insight.severity] || insight.severity}
              </span>
            </div>

            {(loadingStats || error) && (
              <div className="d-grid gap-2">
                {loadingStats && (
                  <div className="alert alert-info py-2 mb-0 small d-flex align-items-center gap-2">
                    <span className="spinner-border spinner-border-sm"></span>
                    <span>Loading stats...</span>
                  </div>
                )}
                {error && (
                  <div className="alert alert-warning py-2 mb-0 small">
                    <i className="bi bi-exclamation-triangle me-2"></i>
                    {error}
                  </div>
                )}
              </div>
            )}

            {selectedImage && (
              <div className="d-flex align-items-center justify-content-between gap-2 border-bottom pb-2">
                <span className="small fw-semibold text-uppercase text-muted">
                  {formatDate(selectedImage.dt)}
                </span>
                <span className="badge text-bg-light border">
                  {formatImageType(selectedImage.type)}
                </span>
              </div>
            )}

            <div className={`alert alert-${insight.severity} mb-0`}>
              <div className="d-flex align-items-start gap-2">
                <i className="bi bi-clipboard2-pulse fs-5"></i>
                <div>
                  <div className="fw-bold">{insight.title}</div>
                  <div className="small">{insight.message}</div>
                </div>
              </div>
            </div>

            <div className="border rounded p-3">
              <div className="d-flex align-items-center justify-content-between gap-2 mb-2">
                <span className="fw-semibold">
                  <i className="bi bi-activity me-1 text-success"></i>
                  Crop strength
                </span>
                <span className="small fw-semibold text-muted">
                  {insight.biomassLabel}
                </span>
              </div>
              <div className="progress mb-3" style={{ height: 10 }}>
                <div
                  className={`progress-bar bg-${insight.severity}`}
                  style={{ width: `${biomassScore}%` }}
                  role="progressbar"
                  aria-valuenow={Math.round(biomassScore)}
                  aria-valuemin="0"
                  aria-valuemax="100"
                ></div>
              </div>
              <div className="d-flex align-items-end gap-2">
                <span className="satellite-biomass-value">
                  {estimatedBiomass?.value ?? "-"}
                </span>
                <span className="small text-muted mb-1">tons/ha</span>
              </div>
              <div className="row g-2 mt-2 small">
                <div className="col-6">
                  <div className="text-muted">Confidence</div>
                  <div className="fw-semibold">
                    {estimatedBiomass?.confidence || "Unavailable"}
                  </div>
                </div>
                <div className="col-6">
                  <div className="text-muted">Method</div>
                  <div className="fw-semibold">
                    {estimatedBiomass?.method || "No vegetation stats"}
                  </div>
                </div>
              </div>
            </div>

            <div>
              <div className="d-flex align-items-center justify-content-between mb-2">
                <span className="fw-semibold">
                  <i className="bi bi-grid-3x3-gap me-1 text-success"></i>
                  Field readings
                </span>
                <span className="small text-muted">
                  {selectedImage ? formatDate(selectedImage.dt) : "-"}
                </span>
              </div>
              <div className="row g-2">
                {statRows.map(([label, value]) => (
                  <div key={label} className="col-6 col-md-4">
                    <div className="border rounded px-2 py-2 h-100">
                      <div className="small text-muted text-truncate">
                        {statGuide[label] || label}
                      </div>
                      <div className="fw-bold">{formatNumber(value)}</div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className={`alert alert-${insight.severity} py-2 mb-0`}>
              <div className="fw-semibold small mb-1">
                <i className="bi bi-person-walking me-1"></i>
                Farmer action
              </div>
              <div className="small">{insight.advisory}</div>
            </div>
          </div>
        </div>
      </aside>
    </div>
  );
}
