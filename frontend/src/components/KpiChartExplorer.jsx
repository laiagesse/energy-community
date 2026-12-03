import { getKpiMeta } from "../utils/prosumerKpiMeta";

const COVERAGE_KEYS = ["selfSufficiency", "gridDependency"];
const DIVERGING_KEYS = ["netP2p", "sharedEnergy"];
const PAYBACK_KEYS = new Set(["payback", "paybackPv", "paybackWt", "paybackBattery"]);
const CARBON_PAYBACK_KEYS = new Set(["carbonPayback", "pvPayback", "wtPayback", "batteryPayback"]);

const COVERAGE_SEGMENTS = [
  { key: "own", label: "Self-Sufficiency", color: "#3e7b48" },
  { key: "grid", label: "Grid Dependency", color: "#b65d4a" },
  { key: "p2p", label: "P2P Exchange", color: "#3d5e80" }
];

const numberOrNull = value => {
  if (value === null || value === undefined || value === "") return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
};

function getCoverage(row) {
  const own = numberOrNull(row.selfSufficiency);
  const grid = numberOrNull(row.gridDependency);
  if (own === null || grid === null) return null;

  const ownPercent = Math.max(0, own * 100);
  const gridPercent = Math.max(0, grid * 100);
  const p2pPercent = Math.max(0, 100 - ownPercent - gridPercent);
  const total = ownPercent + gridPercent + p2pPercent;
  if (!total) return null;

  // Keep the displayed stack at exactly 100%, including small rounding errors.
  return {
    own: ownPercent / total * 100,
    grid: gridPercent / total * 100,
    p2p: p2pPercent / total * 100
  };
}

function getKpiUnit(key) {
  return PAYBACK_KEYS.has(key)
    ? "years"
    : getKpiMeta(key).unit;
}

function formatValue(value, key, period) {
  if (value === null) return "—";
  const meta = getKpiMeta(key);
  const scaled = value * meta.scale;
  const displayValue = CARBON_PAYBACK_KEYS.has(key)
    ? scaled / 12
    : PAYBACK_KEYS.has(key) && period !== "annual"
      ? scaled / 12
      : scaled;
  const unit = PAYBACK_KEYS.has(key) || CARBON_PAYBACK_KEYS.has(key)
    ? "years"
    : getKpiUnit(key);
  return `${displayValue.toLocaleString(undefined, { maximumFractionDigits: 2 })} ${unit}`;
}

function CoverageChart({ rows }) {
  return (
    <div className="kpi-chart-rows kpi-coverage-rows">
      <div className="kpi-coverage-axis"><span>0%</span><span>25%</span><span>50%</span><span>75%</span><span>100%</span></div>
      {rows.map(row => {
        const coverage = getCoverage(row);
        return (
          <div className="kpi-chart-row kpi-coverage-row" key={row.prosumer}>
            <strong className="kpi-chart-prosumer">{row.prosumer}</strong>
            {coverage ? (
              <div className="kpi-coverage-track" role="img" aria-label={`${row.prosumer}: Self-Sufficiency ${coverage.own.toFixed(1)}%, Grid Dependency ${coverage.grid.toFixed(1)}%, P2P Exchange ${coverage.p2p.toFixed(1)}%`}>
                {COVERAGE_SEGMENTS.map(segment => (
                  <span
                    key={segment.key}
                    className="kpi-coverage-segment"
                    style={{ width: `${coverage[segment.key]}%`, backgroundColor: segment.color }}
                    title={`${segment.label}: ${coverage[segment.key].toFixed(1)}%`}
                  />
                ))}
              </div>
            ) : <span className="kpi-chart-value">No data</span>}
          </div>
        );
      })}
    </div>
  );
}

function DivergingChart({ rows, column, period, color }) {
  const values = rows.map(row => numberOrNull(row[column.key])).filter(value => value !== null);
  const maxAbs = Math.max(0, ...values.map(value => Math.abs(value))) || 1;
  const targetStep = maxAbs / 2;
  const magnitude = 10 ** Math.floor(Math.log10(targetStep));
  const fraction = targetStep / magnitude;
  const niceFraction = [1, 2, 2.5, 5, 10].find(step => step >= fraction) ?? 10;
  const axisStep = niceFraction * magnitude;
  const axisMax = axisStep * 2;
  const axisTicks = Array.from({ length: 9 }, (_, index) => (index - 4) * axisMax / 4);

  return (
    <div className="kpi-diverging-chart" role="group" aria-label={`${column.label} in kilowatt-hours by prosumer`}>
      <div className="kpi-chart-row kpi-diverging-axis-row" aria-hidden="true">
        <span />
        <div className="kpi-diverging-axis-plot">
          <div className="kpi-diverging-axis-scale">
            {axisTicks.map((tick, index) => (
              <span
                className={index === 0 ? "is-start" : index === axisTicks.length - 1 ? "is-end" : ""}
                key={`${tick}-${index}`}
                style={{ left: `${(tick + axisMax) / (axisMax * 2) * 100}%` }}
              >
                {tick > 0 ? "+" : ""}{tick.toLocaleString(undefined, { maximumFractionDigits: 6 })}
              </span>
            ))}
          </div>
          <span className="kpi-diverging-axis-unit">kWh</span>
        </div>
      </div>
      <div className="kpi-chart-rows kpi-diverging-rows">
        <div className="kpi-diverging-grid" aria-hidden="true">
          <div className="kpi-diverging-grid-plot">
            {axisTicks.map((tick, index) => (
              <span
                className={tick === 0 ? "is-zero" : ""}
                key={`${tick}-${index}`}
                style={{ left: `${(tick + axisMax) / (axisMax * 2) * 100}%` }}
              />
            ))}
          </div>
        </div>
        {rows.map(row => {
          const raw = numberOrNull(row[column.key]);
          const scaled = raw === null ? null : raw * getKpiMeta(column.key).scale;
          const width = scaled === null ? 0 : Math.min(Math.abs(scaled) / axisMax * 50, 50);
          return (
            <div className="kpi-chart-row kpi-diverging-row" key={row.prosumer}>
              <strong className="kpi-chart-prosumer">{row.prosumer}</strong>
              <div className="kpi-diverging-plot">
                <div className="kpi-diverging-track">
                  <span className="kpi-diverging-bar negative" style={scaled !== null && scaled < 0 ? { width: `${width}%` } : undefined} />
                  <span className="kpi-diverging-bar positive" style={scaled !== null && scaled > 0 ? { width: `${width}%`, backgroundColor: color } : undefined} />
                </div>
                <span className="kpi-chart-value">{formatValue(raw, column.key, period)}</span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function ProgressChart({ rows, column, period, color }) {
  return (
    <div className="kpi-chart-rows">
      {rows.map(row => {
        const raw = numberOrNull(row[column.key]);
        const scaled = raw === null ? null : raw * getKpiMeta(column.key).scale;
        const width = scaled === null ? 0 : Math.max(0, Math.min(100, scaled));
        return (
          <div className="kpi-chart-row" key={row.prosumer}>
            <strong className="kpi-chart-prosumer">{row.prosumer}</strong>
            <div className="kpi-progress-line">
              <div className="kpi-progress-track">
                <span className="kpi-progress-fill" style={{ width: `${width}%`, backgroundColor: color }} />
              </div>
              <span className="kpi-chart-value">{formatValue(raw, column.key, period)}</span>
            </div>
          </div>
        );
      })}
    </div>
  );
}

function StandardChart({ rows, column, period, color }) {
  const values = rows.map(row => numberOrNull(row[column.key]) * getKpiMeta(column.key).scale)
    .filter(Number.isFinite);
  const maxValue = Math.max(0, ...values.map(value => Math.abs(value))) || 1;
  return (
    <div className="kpi-chart-rows">
      {rows.map(row => {
        const raw = numberOrNull(row[column.key]);
        const scaled = raw === null ? null : raw * getKpiMeta(column.key).scale;
        const width = scaled === null ? 0 : Math.abs(scaled) / maxValue * 100;
        return (
          <div className="kpi-chart-row" key={row.prosumer}>
            <strong className="kpi-chart-prosumer">{row.prosumer}</strong>
            <div className="kpi-progress-line">
              <div className="kpi-progress-track"><span className="kpi-progress-fill" style={{ width: `${width}%`, backgroundColor: color }} /></div>
              <span className="kpi-chart-value">{formatValue(raw, column.key, period)}</span>
            </div>
          </div>
        );
      })}
    </div>
  );
}

export default function KpiChartExplorer({ columns, rows, selectedKpis = [], onKpiToggle, period, color }) {
  if (!selectedKpis.length) return null;

  const chartItems = [];
  let coverageAdded = false;
  selectedKpis.forEach(key => {
    if (COVERAGE_KEYS.includes(key)) {
      if (!coverageAdded) {
        chartItems.push({ type: "coverage", key: "coverage" });
        coverageAdded = true;
      }
      return;
    }
    const column = columns.find(item => item.key === key);
    if (column) chartItems.push({ type: "kpi", key, column });
  });
  return (
    <section className="kpi-chart-explorer" aria-label="KPI comparison chart">
      {chartItems.map(item => item.type === "coverage" ? (
        <section className="kpi-indicator-chart kpi-coverage-chart" key="coverage">
          <div className="kpi-indicator-chart-heading">
            <strong>Electricity consumption</strong>
            <button
              type="button"
              onClick={() => onKpiToggle(COVERAGE_KEYS[0])}
              aria-label="Remove Electricity consumption chart"
              title="Close chart"
            >×</button>
          </div>

          <div className="kpi-chart-legend kpi-coverage-legend">
            {COVERAGE_SEGMENTS.map(segment => (
              <span key={segment.key}>
                <i
                  className="kpi-chart-color"
                  style={{ backgroundColor: segment.color }}
                />
                {segment.label}
              </span>
            ))}
          </div>

          <CoverageChart rows={rows} />
        </section>
      ) : (
        <section className="kpi-indicator-chart" key={item.key}>
          <div className="kpi-indicator-chart-heading">
            <strong>{item.column.label}</strong>
            <button
              type="button"
              onClick={() => onKpiToggle(item.key)}
              aria-label={`Remove ${item.column.label}`}
              title="Close chart"
            >×</button>
          </div>
          {DIVERGING_KEYS.includes(item.key)
            ? <DivergingChart rows={rows} column={item.column} period={period} color={color} />
            : getKpiMeta(item.key).unit === "%"
              ? <ProgressChart rows={rows} column={item.column} period={period} color={color} />
              : <StandardChart rows={rows} column={item.column} period={period} color={color} />}
        </section>
      ))}
    </section>
  );
}
