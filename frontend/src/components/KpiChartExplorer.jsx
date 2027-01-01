import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { X } from "lucide-react";
import { getKpiMeta } from "../utils/prosumerKpiMeta";
import { formatKpiValue, formatNumber, formatPercent, getKpiDecimals } from "../utils/formatKpi";

const COVERAGE_KEYS = ["selfSufficiency", "gridDependency"];
const SURPLUS_KEY = "p2pSurplus";
const DIVERGING_KEYS = ["netP2p", "sharedEnergy"];
const PAYBACK_KEYS = new Set(["payback"]);
const CARBON_PAYBACK_KEYS = new Set(["carbonPayback"]);

const numberOrNull = (value) => {
  if (value === null || value === undefined || value === "") return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
};

function getScaledValue(raw, key, period) {
  if (raw === null) return null;
  const meta = getKpiMeta(key);
  const scaled = raw * meta.scale;
  if (CARBON_PAYBACK_KEYS.has(key)) return scaled / 12;
  if (PAYBACK_KEYS.has(key) && period !== "annual") return scaled / 12;
  return scaled;
}

function getKpiUnit(key, t) {
  if (PAYBACK_KEYS.has(key) || CARBON_PAYBACK_KEYS.has(key)) return t("common.years");
  return getKpiMeta(key).unit;
}

function getNiceAxisMax(maxValue) {
  if (!Number.isFinite(maxValue) || maxValue <= 0) return 1;
  const targetStep = maxValue / 4;
  const magnitude = 10 ** Math.floor(Math.log10(targetStep));
  const fraction = targetStep / magnitude;
  const niceFraction = [1, 2, 2.5, 5, 10].find((step) => step >= fraction) ?? 10;
  return niceFraction * magnitude * 4;
}

function getCoverage(row) {
  const own = numberOrNull(row.selfSufficiency);
  const grid = numberOrNull(row.gridDependency);
  if (own === null || grid === null) return null;

  const ownPercent = Math.max(0, own * 100);
  const gridPercent = Math.max(0, grid * 100);
  const p2pPercent = Math.max(0, 100 - ownPercent - gridPercent);
  const total = ownPercent + gridPercent + p2pPercent;
  if (!total) return null;

  const normOwn = (ownPercent / total) * 100;
  const normP2p = (p2pPercent / total) * 100;
  const normGrid = (gridPercent / total) * 100;

  return {
    own: normOwn,
    p2p: normP2p,
    grid: normGrid,
    local: normOwn + normP2p,
  };
}

function getSurplus(row) {
  const p2pRatio = numberOrNull(row.p2pSurplus);
  if (p2pRatio === null) return null;

  const p2p = Math.max(0, Math.min(100, p2pRatio * 100));
  const grid = Math.max(0, 100 - p2p);

  return { p2p, grid };
}

function ProsumerLabel({ name, onProsumerClick }) {
  const { t } = useTranslation();
  if (!onProsumerClick) {
    return <strong className="kpi-chart-prosumer">{name}</strong>;
  }
  return (
    <button
      type="button"
      className="kpi-chart-prosumer kpi-chart-prosumer-btn"
      onClick={() => onProsumerClick(name)}
      title={t("results.prosumers.openDetails", { name })}
    >
      {name}
    </button>
  );
}

function CoverageChart({ rows, onProsumerClick }) {
  const { t, i18n } = useTranslation();
  const [hoveredProsumer, setHoveredProsumer] = useState(null);

  const COVERAGE_SEGMENTS = [
    { key: "own", label: t("kpis.selfSufficiency.label"), color: "var(--color-series-own)" },
    { key: "p2p", label: t("common.p2pExchange"), color: "var(--color-series-p2p)" },
    { key: "grid", label: t("kpis.gridDependency.label"), color: "var(--color-series-grid)" },
  ];

  const enrichedRows = useMemo(
    () =>
      rows.map((row) => ({
        prosumer: row.prosumer,
        coverage: getCoverage(row),
      })),
    [rows]
  );

  const averages = useMemo(() => {
    const valid = enrichedRows.map((item) => item.coverage).filter(Boolean);
    if (!valid.length) return null;
    const count = valid.length;
    return {
      own: valid.reduce((sum, item) => sum + item.own, 0) / count,
      p2p: valid.reduce((sum, item) => sum + item.p2p, 0) / count,
      grid: valid.reduce((sum, item) => sum + item.grid, 0) / count,
      local: valid.reduce((sum, item) => sum + item.local, 0) / count,
    };
  }, [enrichedRows]);

  const ticks = [0, 25, 50, 75, 100];

  return (
    <>
      <div className="kpi-chart-legend-bar">
        <div className="kpi-chart-legend kpi-coverage-legend">
          {COVERAGE_SEGMENTS.map((segment) => (
            <span key={segment.key}>
              <i className="kpi-chart-color" style={{ backgroundColor: segment.color }} />
              {segment.label}
            </span>
          ))}
        </div>
        {averages && (
          <span className="kpi-chart-summary-pill">
            {t("results.charts.avgLocal")}{" "}
            <strong>{formatPercent(averages.local, i18n.language)}</strong> (
            {formatPercent(averages.own, i18n.language)} {t("results.charts.own")} +{" "}
            {formatPercent(averages.p2p, i18n.language)} P2P)
          </span>
        )}
      </div>

      <div className="kpi-chart-rows kpi-coverage-rows">
        <div className="kpi-chart-row kpi-chart-axis-row" aria-hidden="true">
          <span />
          <div className="kpi-chart-axis-track">
            {ticks.map((tick, index) => (
              <span
                key={tick}
                className={index === ticks.length - 1 ? "is-end" : ""}
                style={{ left: `${tick}%` }}
              >
                {tick}%
              </span>
            ))}
          </div>
        </div>

        <div className="kpi-chart-rows-body">
          <div
            className="kpi-chart-row kpi-chart-grid-overlay kpi-coverage-grid-overlay"
            aria-hidden="true"
          >
            <span />
            <div className="kpi-chart-gridlines">
              {ticks.map((tick) => (
                <span key={tick} style={{ left: `${tick}%` }} />
              ))}
              {averages && (
                <span
                  className="kpi-chart-avg-line"
                  style={{ left: `${averages.local}%` }}
                />
              )}
            </div>
          </div>

          {enrichedRows.map(({ prosumer, coverage }) => {
            const isHovered = hoveredProsumer === prosumer;
            return (
              <div
                className={`kpi-chart-row kpi-coverage-row${isHovered ? " is-hovered" : ""}`}
                key={prosumer}
                onMouseEnter={() => setHoveredProsumer(prosumer)}
                onMouseLeave={() => setHoveredProsumer(null)}
              >
                <ProsumerLabel name={prosumer} onProsumerClick={onProsumerClick} />

                {coverage ? (
                  <div className="kpi-coverage-track-wrap">
                    <div
                      className="kpi-coverage-track"
                      role="img"
                      aria-label={`${prosumer}: ${COVERAGE_SEGMENTS[0].label} ${formatPercent(coverage.own, i18n.language)}, ${COVERAGE_SEGMENTS[1].label} ${formatPercent(coverage.p2p, i18n.language)}, ${COVERAGE_SEGMENTS[2].label} ${formatPercent(coverage.grid, i18n.language)}`}
                    >
                      {COVERAGE_SEGMENTS.map((segment) => (
                        <span
                          key={segment.key}
                          className="kpi-coverage-segment"
                          style={{
                            width: `${coverage[segment.key]}%`,
                            backgroundColor: segment.color,
                          }}
                        />
                      ))}
                    </div>

                    {isHovered && (
                      <div className="kpi-coverage-tooltip" role="tooltip">
                        <div className="kpi-coverage-tooltip-title">
                          <strong>{prosumer}</strong>
                          <span>
                            {formatPercent(coverage.local, i18n.language)} {t("results.charts.local")}
                          </span>
                        </div>
                        {COVERAGE_SEGMENTS.map((segment) => (
                          <div className="kpi-coverage-tooltip-row" key={segment.key}>
                            <i style={{ backgroundColor: segment.color }} />
                            <span>{segment.label}</span>
                            <b>{formatPercent(coverage[segment.key], i18n.language)}</b>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                ) : (
                  <span className="kpi-chart-no-data">{t("common.noData")}</span>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </>
  );
}

function SurplusChart({ rows, onProsumerClick }) {
  const { t, i18n } = useTranslation();
  const [hoveredProsumer, setHoveredProsumer] = useState(null);

  const SURPLUS_SEGMENTS = [
    { key: "p2p", label: t("common.p2pExchange"), color: "var(--color-series-p2p)" },
    { key: "grid", label: t("common.gridExport"), color: "var(--color-series-grid)" },
  ];

  const enrichedRows = useMemo(
    () =>
      rows.map((row) => ({
        prosumer: row.prosumer,
        surplus: getSurplus(row),
      })),
    [rows]
  );

  const averages = useMemo(() => {
    const valid = enrichedRows.map((item) => item.surplus).filter(Boolean);
    if (!valid.length) return null;
    const count = valid.length;
    return {
      p2p: valid.reduce((sum, item) => sum + item.p2p, 0) / count,
      grid: valid.reduce((sum, item) => sum + item.grid, 0) / count,
    };
  }, [enrichedRows]);

  const ticks = [0, 25, 50, 75, 100];

  return (
    <>
      <div className="kpi-chart-legend-bar">
        <div className="kpi-chart-legend kpi-coverage-legend">
          {SURPLUS_SEGMENTS.map((segment) => (
            <span key={segment.key}>
              <i className="kpi-chart-color" style={{ backgroundColor: segment.color }} />
              {segment.label}
            </span>
          ))}
        </div>
        {averages && (
          <span className="kpi-chart-summary-pill">
            {t("results.charts.avgP2p")}{" "}
            <strong>{formatPercent(averages.p2p, i18n.language)}</strong> (
            {formatPercent(averages.grid, i18n.language)} {t("results.charts.gridExportLower")})
          </span>
        )}
      </div>

      <div className="kpi-chart-rows kpi-coverage-rows">
        <div className="kpi-chart-row kpi-chart-axis-row" aria-hidden="true">
          <span />
          <div className="kpi-chart-axis-track">
            {ticks.map((tick, index) => (
              <span
                key={tick}
                className={index === ticks.length - 1 ? "is-end" : ""}
                style={{ left: `${tick}%` }}
              >
                {tick}%
              </span>
            ))}
          </div>
        </div>

        <div className="kpi-chart-rows-body">
          <div
            className="kpi-chart-row kpi-chart-grid-overlay kpi-coverage-grid-overlay"
            aria-hidden="true"
          >
            <span />
            <div className="kpi-chart-gridlines">
              {ticks.map((tick) => (
                <span key={tick} style={{ left: `${tick}%` }} />
              ))}
              {averages && (
                <span
                  className="kpi-chart-avg-line"
                  style={{ left: `${averages.p2p}%` }}
                />
              )}
            </div>
          </div>

          {enrichedRows.map(({ prosumer, surplus }) => {
            const isHovered = hoveredProsumer === prosumer;
            return (
              <div
                className={`kpi-chart-row kpi-coverage-row${isHovered ? " is-hovered" : ""}`}
                key={prosumer}
                onMouseEnter={() => setHoveredProsumer(prosumer)}
                onMouseLeave={() => setHoveredProsumer(null)}
              >
                <ProsumerLabel name={prosumer} onProsumerClick={onProsumerClick} />

                {surplus ? (
                  <div className="kpi-coverage-track-wrap">
                    <div
                      className="kpi-coverage-track"
                      role="img"
                      aria-label={`${prosumer}: ${SURPLUS_SEGMENTS[0].label} ${formatPercent(surplus.p2p, i18n.language)}, ${SURPLUS_SEGMENTS[1].label} ${formatPercent(surplus.grid, i18n.language)}`}
                    >
                      {SURPLUS_SEGMENTS.map((segment) => (
                        <span
                          key={segment.key}
                          className="kpi-coverage-segment"
                          style={{
                            width: `${surplus[segment.key]}%`,
                            backgroundColor: segment.color,
                          }}
                        />
                      ))}
                    </div>

                    {isHovered && (
                      <div className="kpi-coverage-tooltip" role="tooltip">
                        <div className="kpi-coverage-tooltip-title">
                          <strong>{prosumer}</strong>
                          <span>{formatPercent(surplus.p2p, i18n.language)} P2P</span>
                        </div>
                        {SURPLUS_SEGMENTS.map((segment) => (
                          <div className="kpi-coverage-tooltip-row" key={segment.key}>
                            <i style={{ backgroundColor: segment.color }} />
                            <span>{segment.label}</span>
                            <b>{formatPercent(surplus[segment.key], i18n.language)}</b>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                ) : (
                  <span className="kpi-chart-no-data">{t("common.noData")}</span>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </>
  );
}

function DivergingChart({ rows, column, period, color, onProsumerClick }) {
  const { t, i18n } = useTranslation();
  const unit = getKpiUnit(column.key, t);
  const decimals = getKpiDecimals(column.key);

  const items = useMemo(
    () =>
      rows.map((row) => {
        const raw = numberOrNull(row[column.key]);
        return {
          prosumer: row.prosumer,
          raw,
          scaled: getScaledValue(raw, column.key, period),
        };
      }),
    [rows, column.key, period]
  );

  const values = items.map((item) => item.scaled).filter((v) => v !== null);
  const maxAbs = Math.max(0, ...values.map((v) => Math.abs(v))) || 1;
  const targetStep = maxAbs / 2;
  const magnitude = 10 ** Math.floor(Math.log10(targetStep));
  const fraction = targetStep / magnitude;
  const niceFraction = [1, 2, 2.5, 5, 10].find((step) => step >= fraction) ?? 10;
  const axisStep = niceFraction * magnitude;
  const axisMax = axisStep * 2;
  const axisTicks = [-axisMax, -axisStep, 0, axisStep, axisMax];

  const meanValue = values.length
    ? values.reduce((sum, v) => sum + v, 0) / values.length
    : null;

  return (
    <>
      <div className="kpi-chart-legend-bar">
        <div className="kpi-chart-legend">
          <span>
            <i className="kpi-chart-color is-negative" />
            {t("results.charts.negative")}
          </span>
          <span>
            <i className="kpi-chart-color" style={{ backgroundColor: color }} />
            {t("results.charts.positive")}
          </span>
        </div>
        {meanValue !== null && (
          <span className="kpi-chart-summary-pill">
            {t("results.charts.communityAvg")}{" "}
            <strong>
              {meanValue > 0 ? "+" : ""}
              {formatNumber(meanValue, decimals, i18n.language)} {unit}
            </strong>
          </span>
        )}
      </div>

      <div
        className="kpi-diverging-chart"
        role="group"
        aria-label={`${column.label} (${unit})`}
      >
        <div className="kpi-chart-row kpi-diverging-axis-row" aria-hidden="true">
          <span />
          <div className="kpi-diverging-axis-plot">
            <div className="kpi-diverging-axis-scale">
              {axisTicks.map((tick, index) => (
                <span
                  className={
                    index === 0 ? "is-start" : index === axisTicks.length - 1 ? "is-end" : ""
                  }
                  key={`${tick}-${index}`}
                  style={{ left: `${((tick + axisMax) / (axisMax * 2)) * 100}%` }}
                >
                  {tick > 0 ? "+" : ""}
                  {formatNumber(tick, 0, i18n.language)}
                </span>
              ))}
            </div>
            <span className="kpi-diverging-axis-unit">{unit}</span>
          </div>
        </div>

        <div className="kpi-chart-rows kpi-diverging-rows">
          <div className="kpi-diverging-grid" aria-hidden="true">
            <div className="kpi-diverging-grid-plot">
              {axisTicks.map((tick, index) => (
                <span
                  className={tick === 0 ? "is-zero" : ""}
                  key={`${tick}-${index}`}
                  style={{ left: `${((tick + axisMax) / (axisMax * 2)) * 100}%` }}
                />
              ))}
            </div>
          </div>

          {items.map(({ prosumer, raw, scaled }) => {
            const width = scaled === null ? 0 : Math.min((Math.abs(scaled) / axisMax) * 50, 50);
            return (
              <div className="kpi-chart-row kpi-diverging-row" key={prosumer}>
                <ProsumerLabel name={prosumer} onProsumerClick={onProsumerClick} />
                <div className="kpi-diverging-plot">
                  <div className="kpi-diverging-track">
                    <span
                      className="kpi-diverging-bar negative"
                      style={scaled !== null && scaled < 0 ? { width: `${width}%` } : undefined}
                    />
                    <span
                      className="kpi-diverging-bar positive"
                      style={
                        scaled !== null && scaled > 0
                          ? { width: `${width}%`, backgroundColor: color }
                          : undefined
                      }
                    />
                  </div>
                  <span className="kpi-chart-value">
                    {formatKpiValue(raw, column.key, period, i18n.language)}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </>
  );
}

function BarComparisonChart({ rows, column, period, color, isPercentage, onProsumerClick }) {
  const { t, i18n } = useTranslation();
  const unit = getKpiUnit(column.key, t);
  const decimals = getKpiDecimals(column.key);

  const items = useMemo(
    () =>
      rows.map((row) => {
        const raw = numberOrNull(row[column.key]);
        return {
          prosumer: row.prosumer,
          raw,
          scaled: getScaledValue(raw, column.key, period),
        };
      }),
    [rows, column.key, period]
  );

  const validValues = items.map((item) => item.scaled).filter((v) => v !== null);
  const rawMax = Math.max(0, ...validValues.map((v) => Math.abs(v))) || 1;
  const axisMax = isPercentage ? 100 : getNiceAxisMax(rawMax);
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((ratio) => ratio * axisMax);

  const meanValue = validValues.length
    ? validValues.reduce((sum, v) => sum + v, 0) / validValues.length
    : null;
  const meanPercent =
    meanValue !== null ? Math.max(0, Math.min(100, (Math.abs(meanValue) / axisMax) * 100)) : null;

  return (
    <>
      {meanValue !== null && (
        <div className="kpi-chart-legend-bar">
          <span className="kpi-chart-avg-legend">
            <i aria-hidden="true" />
            {t("results.charts.communityAvg")}{" "}
            <strong>
              {formatNumber(meanValue, decimals, i18n.language)}
              {isPercentage ? "%" : ` ${unit}`}
            </strong>
          </span>
        </div>
      )}

      <div className="kpi-chart-rows">
        <div className="kpi-chart-row kpi-chart-axis-row" aria-hidden="true">
          <span />
          <div className="kpi-progress-line">
            <div className="kpi-chart-axis-track">
              {ticks.map((tick, index) => (
                <span
                  key={tick}
                  className={index === ticks.length - 1 ? "is-end" : ""}
                  style={{ left: `${(tick / axisMax) * 100}%` }}
                >
                  {formatNumber(tick, 0, i18n.language)}
                  {isPercentage ? "%" : ""}
                </span>
              ))}
            </div>
            <span className="kpi-chart-axis-col-label">{unit}</span>
          </div>
        </div>

        <div className="kpi-chart-rows-body">
          <div className="kpi-chart-row kpi-chart-grid-overlay" aria-hidden="true">
            <span />
            <div className="kpi-progress-line">
              <div className="kpi-chart-gridlines">
                {ticks.map((tick) => (
                  <span key={tick} style={{ left: `${(tick / axisMax) * 100}%` }} />
                ))}
                {meanPercent !== null && (
                  <span
                    className="kpi-chart-avg-line"
                    style={{ left: `${meanPercent}%` }}
                  />
                )}
              </div>
              <span />
            </div>
          </div>

          {items.map(({ prosumer, raw, scaled }) => {
            const width =
              scaled === null
                ? 0
                : Math.max(0, Math.min(100, (Math.abs(scaled) / axisMax) * 100));
            return (
              <div className="kpi-chart-row" key={prosumer}>
                <ProsumerLabel name={prosumer} onProsumerClick={onProsumerClick} />
                <div className="kpi-progress-line">
                  <div className="kpi-progress-track">
                    <span
                      className="kpi-progress-fill"
                      style={{ width: `${width}%`, backgroundColor: color }}
                    />
                  </div>
                  <span className="kpi-chart-value">
                    {formatKpiValue(raw, column.key, period, i18n.language)}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </>
  );
}

export default function KpiChartExplorer({
  columns,
  rows,
  selectedKpis = [],
  onKpiToggle,
  onClearAll,
  onProsumerClick,
  period,
  color,
}) {
  const { t } = useTranslation();
  if (!selectedKpis.length) return null;

  const consumptionLabel = t("kpis.totalLoad.label");
  const surplusLabel = t("kpis.energySurplus.label");

  const chartItems = [];
  let coverageAdded = false;
  selectedKpis.forEach((key) => {
    if (COVERAGE_KEYS.includes(key)) {
      if (!coverageAdded) {
        chartItems.push({
          type: "coverage",
          key: "coverage",
          label: consumptionLabel,
          toggleKey: COVERAGE_KEYS[0],
        });
        coverageAdded = true;
      }
      return;
    }
    if (key === SURPLUS_KEY) {
      chartItems.push({
        type: "surplus",
        key: SURPLUS_KEY,
        label: surplusLabel,
        toggleKey: SURPLUS_KEY,
      });
      return;
    }
    const column = columns.find((item) => item.key === key);
    if (column) {
      chartItems.push({
        type: "kpi",
        key,
        label: column.label,
        toggleKey: key,
        column,
      });
    }
  });

  if (!chartItems.length) return null;

  return (
    <section className="kpi-chart-explorer" aria-label={t("results.charts.visualComparison")}>
      <div className="kpi-chart-explorer-header">
        <div className="kpi-chart-explorer-pills">
          <span className="kpi-chart-explorer-title">{t("results.charts.visualComparison")}</span>
          {chartItems.map((item) => (
            <button
              key={item.key}
              type="button"
              className="kpi-chart-chip"
              onClick={() => onKpiToggle(item.toggleKey)}
              title={`${t("results.charts.closeChart")} · ${item.label}`}
            >
              <i style={{ backgroundColor: color }} aria-hidden="true" />
              <span>{item.label}</span>
              <X size={12} aria-hidden="true" />
            </button>
          ))}
        </div>

        {chartItems.length > 1 && onClearAll && (
          <button
            type="button"
            className="kpi-chart-clear-all"
            onClick={onClearAll}
          >
            {t("results.charts.clearAll")}
          </button>
        )}
      </div>

      {chartItems.map((item) =>
        item.type === "coverage" ? (
          <section className="kpi-indicator-chart kpi-coverage-chart" key="coverage">
            <div className="kpi-indicator-chart-heading">
              <div className="kpi-indicator-chart-title-wrap">
                <strong>{consumptionLabel}</strong>
                <span>{t("results.charts.demandCoverageSubtitle")}</span>
              </div>

              <div className="kpi-indicator-chart-controls">
                <button
                  type="button"
                  className="kpi-chart-close-btn"
                  onClick={() => onKpiToggle(COVERAGE_KEYS[0])}
                  aria-label={`${t("results.charts.closeChart")} · ${consumptionLabel}`}
                  title={t("results.charts.closeChart")}
                >
                  ×
                </button>
              </div>
            </div>

            <CoverageChart rows={rows} onProsumerClick={onProsumerClick} />
          </section>
        ) : item.type === "surplus" ? (
          <section className="kpi-indicator-chart kpi-coverage-chart" key="surplus">
            <div className="kpi-indicator-chart-heading">
              <div className="kpi-indicator-chart-title-wrap">
                <strong>{surplusLabel}</strong>
                <span>{t("results.charts.surplusSubtitle")}</span>
              </div>

              <div className="kpi-indicator-chart-controls">
                <button
                  type="button"
                  className="kpi-chart-close-btn"
                  onClick={() => onKpiToggle(SURPLUS_KEY)}
                  aria-label={`${t("results.charts.closeChart")} · ${surplusLabel}`}
                  title={t("results.charts.closeChart")}
                >
                  ×
                </button>
              </div>
            </div>

            <SurplusChart rows={rows} onProsumerClick={onProsumerClick} />
          </section>
        ) : (
          <section className="kpi-indicator-chart" key={item.key}>
            <div className="kpi-indicator-chart-heading">
              <div className="kpi-indicator-chart-title-wrap">
                <strong>{item.column.label}</strong>
              </div>

              <div className="kpi-indicator-chart-controls">
                <button
                  type="button"
                  className="kpi-chart-close-btn"
                  onClick={() => onKpiToggle(item.key)}
                  aria-label={`${t("results.charts.closeChart")} · ${item.column.label}`}
                  title={t("results.charts.closeChart")}
                >
                  ×
                </button>
              </div>
            </div>

            {DIVERGING_KEYS.includes(item.key) ? (
              <DivergingChart
                rows={rows}
                column={item.column}
                period={period}
                color={color}
                onProsumerClick={onProsumerClick}
              />
            ) : (
              <BarComparisonChart
                rows={rows}
                column={item.column}
                period={period}
                color={color}
                isPercentage={getKpiMeta(item.key).unit === "%"}
                onProsumerClick={onProsumerClick}
              />
            )}
          </section>
        )
      )}
    </section>
  );
}
