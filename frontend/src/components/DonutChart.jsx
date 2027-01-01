import { useState } from "react";
import { useTranslation } from "react-i18next";
import { formatPercent } from "../utils/formatKpi";

export default function DonutChart({
  totalConsumption,
  label,
  segments,
}) {
  const { t, i18n } = useTranslation();
  const [hoveredSegment, setHoveredSegment] = useState(null);
  const [mousePosition, setMousePosition] = useState({ x: 0, y: 0 });
  const radius = 42;
  const circumference = 2 * Math.PI * radius;
  const resolvedLabel = label || t("results.charts.totalKwh");

  let offset = 0;

  return (
    <div className="donut-chart-wrapper">
      <div className="donut-chart">
        <svg viewBox="0 0 100 100" role="img" aria-label={resolvedLabel}>
          {segments.map((segment, index) => {
            const safeValue = Number.isFinite(Number(segment.value))
              ? Math.max(0, Number(segment.value))
              : 0;
            const segmentLength = (safeValue / 100) * circumference;

            const currentOffset = offset;
            offset += segmentLength;

            return (
              <circle
                key={segment.label || index}
                cx="50"
                cy="50"
                r={radius}
                fill="none"
                stroke={segment.color}
                strokeWidth={hoveredSegment === index ? 13 : 11}
                strokeDasharray={`${segmentLength} ${circumference - segmentLength}`}
                strokeDashoffset={-currentOffset}
                transform="rotate(-90 50 50)"
                className="donut-segment"
                onMouseEnter={() => setHoveredSegment(index)}
                onMouseMove={(event) => {
                  const rect = event.currentTarget.ownerSVGElement.getBoundingClientRect();
                  setMousePosition({
                    x: event.clientX - rect.left,
                    y: event.clientY - rect.top,
                  });
                }}
                onMouseLeave={() => setHoveredSegment(null)}
              />
            );
          })}
        </svg>

        {hoveredSegment !== null && segments[hoveredSegment] && (
          <div
            className="donut-tooltip"
            style={{
              "--tooltip-color": segments[hoveredSegment].color,
              left: `${mousePosition.x}px`,
              top: `${mousePosition.y}px`,
            }}
          >
            <strong>{segments[hoveredSegment].label}</strong>
            <span>
              {formatPercent(segments[hoveredSegment].value ?? 0, i18n.language)} ·{" "}
              {segments[hoveredSegment].quantity} kWh
            </span>
          </div>
        )}

        <div className="donut-hole">
          <strong>{totalConsumption}</strong>
          <span>{resolvedLabel}</span>
        </div>
      </div>
    </div>
  );
}
