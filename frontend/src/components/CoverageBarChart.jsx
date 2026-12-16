import { useState } from "react";
import IndicatorCard from "./IndicatorCard";
import { ENERGY_BREAKDOWN_COLORS } from "../utils/sectionTheme";

function getNiceStep(value) {
  if (value <= 0) return 1;
  const magnitude = 10 ** Math.floor(Math.log10(value));
  const fraction = value / magnitude;
  const niceFraction = [1, 2, 2.5, 5, 10].find((step) => step >= fraction) ?? 10;
  return niceFraction * magnitude;
}

export default function CoverageBarChart({
  title,
  description,
  info,
  data,
  periodType,
  selectedPeriodId,
  onSelectPeriod,
  ariaLabel = "Consumption coverage by period",
}) {
  const [hovered, setHovered] = useState(null);
  const [mousePos, setMousePos] = useState({ x: 0, y: 0 });

  const maxTotalLoad = Math.max(0, ...data.map((item) => item.totalLoad ?? 0));
  const hasTotalLoad = data.some((item) => item.totalLoad != null);
  const tickSize = getNiceStep(maxTotalLoad / 5);
  const tickIntervals = maxTotalLoad > 0 ? Math.ceil(maxTotalLoad / tickSize) : 5;
  const chartScale = tickSize * tickIntervals;
  const fractionDigits = tickSize < 0.1 ? 3 : tickSize < 1 ? 2 : 1;

  const ticks = Array.from({ length: tickIntervals + 1 }, (_, index) => ({
    value: tickSize * index,
    position: 100 - (index / tickIntervals) * 100,
  }));

  const selectedItem = data.find((item) => item.id === selectedPeriodId) ?? null;

  const handleSegmentHover = (event, item, segment) => {
    const column = event.currentTarget.closest(".stack-column");
    if (!column) return;
    const rect = column.getBoundingClientRect();
    setHovered({
      periodId: item.id,
      label: segment.label,
      value: segment.value,
      quantity: segment.quantity,
      color: segment.color,
    });
    setMousePos({
      x: event.clientX - rect.left,
      y: event.clientY - rect.top,
    });
  };

  return (
    <IndicatorCard
      section="energy"
      title={title}
      description={description}
      className="chart-card"
      info={info}
    >
      <div className="chart-heading">
        <div className="chart-legend">
          <div>
            <i style={{ background: ENERGY_BREAKDOWN_COLORS.own }} />
            <span>Own resources</span>
          </div>
          <div>
            <i style={{ background: ENERGY_BREAKDOWN_COLORS.p2p }} />
            <span>P2P exchange</span>
          </div>
          <div>
            <i style={{ background: ENERGY_BREAKDOWN_COLORS.grid }} />
            <span>Grid</span>
          </div>
        </div>
      </div>

      <div className="coverage-chart-layout" role="group" aria-label={ariaLabel}>
        <div className="coverage-y-axis-title">Total demand (kWh)</div>
        <div className="coverage-y-axis" aria-label="Total load in kilowatt-hours">
          {ticks.map((tick) => (
            <span
              className="coverage-y-tick"
              key={tick.position}
              style={{ top: `${tick.position}%` }}
            >
              {hasTotalLoad
                ? tick.value.toLocaleString("en-GB", {
                    maximumFractionDigits: fractionDigits,
                  })
                : "—"}{" "}
              kWh
            </span>
          ))}
        </div>

        <div className="coverage-chart-main">
          <div className="coverage-plot">
            <div className="coverage-gridlines" aria-hidden="true">
              {ticks.map((tick) => (
                <span
                  className="coverage-gridline"
                  key={tick.position}
                  style={{ top: `${tick.position}%` }}
                />
              ))}
            </div>

            {data.map((item, idx) => {
              const segments = [
                {
                  label: "Own resources",
                  value: item.own,
                  quantity: item.ownKwh,
                  color: ENERGY_BREAKDOWN_COLORS.own,
                },
                {
                  label: "P2P exchange",
                  value: item.p2p,
                  quantity: item.p2pKwh,
                  color: ENERGY_BREAKDOWN_COLORS.p2p,
                },
                {
                  label: "Grid",
                  value: item.grid,
                  quantity: item.gridKwh,
                  color: ENERGY_BREAKDOWN_COLORS.grid,
                },
              ];

              const isRightAligned = idx >= data.length / 2;
              const barHeight =
                item.totalLoad != null
                  ? Math.max(0, (item.totalLoad / chartScale) * 100)
                  : 0;

              return (
                <div
                  className={`stack-column${
                    hovered?.periodId === item.id ? " is-hovered" : ""
                  }${selectedPeriodId === item.id ? " is-selected" : ""}`}
                  key={item.id}
                  role="button"
                  tabIndex={0}
                  aria-pressed={selectedPeriodId === item.id}
                  aria-label={`Select ${item.label}; total consumption ${
                    item.totalLoad != null ? item.totalLoad.toFixed(1) : "unavailable"
                  } kWh`}
                  onClick={() => onSelectPeriod(item.id)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" || event.key === " ") {
                      event.preventDefault();
                      onSelectPeriod(item.id);
                    }
                  }}
                >
                  <div className="stack-bars" style={{ height: `${barHeight}%` }}>
                    {segments.map((segment) => (
                      <i
                        key={segment.label}
                        style={{
                          height: `${segment.value}%`,
                          background: segment.color,
                        }}
                        onMouseEnter={(event) => handleSegmentHover(event, item, segment)}
                        onMouseMove={(event) => handleSegmentHover(event, item, segment)}
                        onMouseLeave={() => setHovered(null)}
                      />
                    ))}
                  </div>

                  {hovered?.periodId === item.id && (
                    <div
                      className={`donut-tooltip coverage-tooltip${
                        isRightAligned ? " is-right-aligned" : ""
                      }`}
                      style={{
                        "--tooltip-color": hovered.color,
                        left: isRightAligned ? "auto" : `${mousePos.x}px`,
                        right: isRightAligned ? ".75rem" : "auto",
                        top: `${mousePos.y}px`,
                      }}
                    >
                      <strong>{hovered.label}</strong>
                      <span>
                        {hovered.value.toFixed(1)}% ·{" "}
                        {hovered.quantity != null
                          ? `${hovered.quantity.toFixed(1)} kWh`
                          : "—"}
                      </span>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          <div
            className="coverage-period-labels"
            style={{
              gridTemplateColumns: `repeat(${Math.max(data.length, 1)}, minmax(0, 1fr))`,
            }}
          >
            {data.map((item) => (
              <span
                className={selectedPeriodId === item.id ? "is-selected" : ""}
                key={item.id}
                title={item.label}
              >
                {periodType === "month" ? item.label.slice(0, 3) : item.label}
              </span>
            ))}
          </div>
          <div className="coverage-x-axis-title">Period</div>
        </div>
      </div>

      {selectedItem && (
        <p className="coverage-selected-total" role="status">
          Total energy consumed in {selectedItem.label}:{" "}
          <strong>
            {selectedItem.totalLoad != null
              ? selectedItem.totalLoad.toLocaleString("en-GB", {
                  maximumFractionDigits: 1,
                })
              : "—"}{" "}
            kWh
          </strong>
        </p>
      )}
    </IndicatorCard>
  );
}