'use client';

export default function CompletenessRing({ value, size = 60 }) {
  const radius = (size - 12) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (value / 100) * circumference;

  const getColor = (val) => {
    if (val >= 80) return 'var(--agri-success)';
    if (val >= 50) return 'var(--agri-accent)';
    return 'var(--agri-danger)';
  };

  return (
    <div className="completeness-ring" style={{ width: size, height: size }}>
      <svg width={size} height={size}>
        <circle className="ring-bg" cx={size / 2} cy={size / 2} r={radius} />
        <circle
          className="ring-fill"
          cx={size / 2}
          cy={size / 2}
          r={radius}
          stroke={getColor(value)}
          strokeDasharray={circumference}
          strokeDashoffset={offset}
        />
      </svg>
      <span className="ring-text">{value}%</span>
    </div>
  );
}
