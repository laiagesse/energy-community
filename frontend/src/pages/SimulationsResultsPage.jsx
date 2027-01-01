import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { Trans, useTranslation } from "react-i18next";
import {
  AlertTriangle,
  ArrowLeftRight,
  ArrowRight,
  BarChart3,
  Calendar,
  Check,
  ChevronDown,
  Clock,
  Download,
  GitCompareArrows,
  Layers,
  LayoutGrid,
  Loader2,
  Plus,
  Search,
  Square,
  Trash2,
  Users,
  X,
  XCircle,
} from "lucide-react";
import { api } from "../api/api";
import { getIntlLocale } from "../i18n";
import { formatRuleLabel, formatPeriodLabel } from "../components/CustomDropdown";
import {
  formatCurrency,
  formatEmissions,
  formatNumber,
  formatRatioPercent,
  formatYears,
} from "../utils/formatKpi";

/* ------------------------------------------------------------------ */
/* Helpers                                                             */
/* ------------------------------------------------------------------ */
function parseFallbackDate(id) {
  const match = String(id).match(/(\d{4})-(\d{2})-(\d{2})(?:[_T ](\d{2})[-:](\d{2}))?/);
  if (!match) return null;
  const [, year, month, day, hour = "00", minute = "00"] = match;
  const date = new Date(Number(year), Number(month) - 1, Number(day), Number(hour), Number(minute));
  return Number.isNaN(date.getTime()) ? null : date;
}

function toPositiveCount(value) {
  if (value === null || value === undefined || typeof value === "boolean") return null;
  const num = typeof value === "object" && "value" in value ? Number(value.value) : Number(value);
  return Number.isFinite(num) && num > 0 ? Math.round(num) : null;
}

function isRunningStatus(status) {
  return status === "pending" || status === "running" || status === "cancelling";
}

function normalizeSimulation(entry) {
  if (typeof entry === "string") {
    return {
      id: entry,
      name: entry,
      date: parseFallbackDate(entry),
      prosumersCount: null,
      scenariosCount: null,
      status: "completed",
      progressPercentage: null,
      currentScenario: null,
      totalScenarios: null,
      error: null,
    };
  }
  const id = String(entry?.id ?? entry?.simulation_id ?? "");
  const rawName = entry?.name ?? entry?.simulation_name ?? entry?.title ?? entry?.label ?? "";
  const name = String(rawName).trim() || "Untitled simulation";
  const rawDate = entry?.created_at
    ? new Date(entry.created_at)
    : entry?.createdAt
      ? new Date(entry.createdAt)
      : entry?.start_time
        ? new Date(entry.start_time)
        : parseFallbackDate(id);
  const date = rawDate && !Number.isNaN(rawDate.getTime()) ? rawDate : null;
  const status = String(entry?.status || "completed").toLowerCase();

  return {
    id,
    name,
    date,
    prosumersCount: toPositiveCount(entry?.prosumers_count),
    scenariosCount: toPositiveCount(
      entry?.scenarios_count ?? entry?.experiments_count ?? entry?.total_experiments
    ),
    status,
    progressPercentage:
      entry?.progress_percentage != null && Number.isFinite(Number(entry.progress_percentage))
        ? Number(entry.progress_percentage)
        : null,
    currentScenario: toPositiveCount(entry?.current_experiment),
    totalScenarios: toPositiveCount(entry?.total_experiments),
    error: entry?.error || null,
  };
}

const pickPeriod = (data) =>
  data?.periods?.find((item) => item.id === "annual") ?? data?.periods?.[0] ?? null;

function readKpi(kpis, key) {
  const value = kpis?.[key]?.value;
  return value === null || value === undefined || !Number.isFinite(Number(value))
    ? null
    : Number(value);
}

function headlineFrom(kpis) {
  if (!kpis) return null;
  const impact = readKpi(kpis, "environmentalImpact");
  return {
    totalSaved: readKpi(kpis, "totalSaved"),
    selfSufficiency: readKpi(kpis, "selfSufficiency"),
    gridDependency: readKpi(kpis, "gridDependency"),
    fairness: readKpi(kpis, "fairness"),
    avoidedEmissions: readKpi(kpis, "avoidedEmissions"),
    emissionsReduction: impact === null ? null : 1 - impact,
    payback: readKpi(kpis, "payback"),
    totalInvested: readKpi(kpis, "totalInvested"),
    totalFinalBill: readKpi(kpis, "totalFinalBill"),
  };
}

function metricValue(item, key) {
  if (key === "date") return item.date ? item.date.getTime() : null;
  if (key === "prosumers") return item.prosumersCount ?? null;
  if (key === "scenarios") {
    if (item.summary?.status === "ready") return item.summary.scenarios.length;
    return item.scenariosCount ?? null;
  }
  return item.summary?.headline?.[key] ?? null;
}

async function runPool(items, limit, worker) {
  let index = 0;
  const runners = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (index < items.length) await worker(items[index++]);
  });
  await Promise.all(runners);
}

function buildNiceAxis(values, targetTicks = 5) {
  if (!values.length) {
    return { min: 0, max: 1, ticks: [0, 0.25, 0.5, 0.75, 1] };
  }
  let rawMin = Math.min(...values);
  let rawMax = Math.max(...values);

  if (rawMin === rawMax) {
    const delta = rawMin === 0 ? 1 : Math.abs(rawMin) * 0.2;
    rawMin -= delta;
    rawMax += delta;
  }

  const span = rawMax - rawMin;
  const roughStep = span / Math.max(2, targetTicks - 1);
  const magnitude = Math.pow(10, Math.floor(Math.log10(roughStep)));
  const normalized = roughStep / magnitude;
  const niceNorm = normalized <= 1 ? 1 : normalized <= 2 ? 2 : normalized <= 5 ? 5 : 10;
  const step = niceNorm * magnitude;

  const min = Math.floor((rawMin - span * 0.08) / step) * step;
  const max = Math.ceil((rawMax + span * 0.08) / step) * step;

  const ticks = [];
  for (let val = min; val <= max + step * 0.25; val += step) {
    ticks.push(Number(val.toPrecision(10)));
  }
  return { min, max, ticks };
}

function buildMetrics(t, lang) {
  const locale = getIntlLocale(lang);
  return {
    totalSaved: { label: t("kpis.totalSaved.label"), format: (v) => formatCurrency(v, lang) },
    selfSufficiency: { label: t("kpis.selfSufficiency.label"), format: (v) => formatRatioPercent(v, lang) },
    gridDependency: { label: t("kpis.gridDependency.label"), format: (v) => formatRatioPercent(v, lang) },
    fairness: { label: t("kpis.fairness.label"), format: (v) => formatNumber(v, 3, lang) },
    avoidedEmissions: { label: t("kpis.avoidedEmissions.label"), format: (v) => formatEmissions(v, lang) },
    emissionsReduction: { label: t("results.simulations.metrics.emissionsReduction"), format: (v) => formatRatioPercent(v, lang) },
    payback: { label: t("kpis.payback.label"), format: (v) => formatYears(v, lang) },
    totalInvested: { label: t("kpis.totalInvested.label"), format: (v) => formatCurrency(v, lang) },
    totalFinalBill: { label: t("kpis.totalFinalBill.label"), format: (v) => formatCurrency(v, lang) },
    prosumers: { label: t("steps.prosumers"), format: (v) => String(Math.round(v)) },
    scenarios: { label: t("steps.scenarios"), format: (v) => String(Math.round(v)) },
    date: {
      label: t("results.simulations.metrics.date"),
      format: (v) =>
        new Intl.DateTimeFormat(locale, { day: "numeric", month: "short" }).format(new Date(v)),
    },
  };
}

function formatDateTime(date, lang) {
  return new Intl.DateTimeFormat(getIntlLocale(lang), {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

/* ------------------------------------------------------------------ */
/* Custom Select                                                       */
/* ------------------------------------------------------------------ */
function CustomSelect({ id, label, options, value, onChange, ariaLabel, className = "" }) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef(null);

  useEffect(() => {
    const handleOutside = (event) => {
      if (containerRef.current && !containerRef.current.contains(event.target)) {
        setOpen(false);
      }
    };
    const handleEscape = (event) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleEscape);
    };
  }, []);

  const selectedOption = options.find((opt) => opt.value === value) ?? options[0];

  return (
    <div className={`sim-custom-select ${className}`} ref={containerRef}>
      <button
        id={id}
        type="button"
        className={`sim-custom-select-button${open ? " open" : ""}`}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={ariaLabel || label || selectedOption?.label}
        onClick={() => setOpen((prev) => !prev)}
      >
        <span className="sim-custom-select-content">
          {label && <span className="sim-custom-select-kicker">{label}</span>}
          <span className="sim-custom-select-value">{selectedOption?.label}</span>
        </span>
        <ChevronDown
          size={14}
          strokeWidth={2.2}
          className="sim-custom-select-chevron"
          aria-hidden="true"
        />
      </button>

      {open && (
        <ul className="sim-custom-select-menu" role="listbox" aria-label={ariaLabel || label}>
          {options.map((option) => {
            const isSelected = option.value === value;
            return (
              <li key={option.value} role="option" aria-selected={isSelected}>
                <button
                  type="button"
                  className={`sim-custom-select-option${isSelected ? " selected" : ""}`}
                  onClick={() => {
                    onChange(option.value);
                    setOpen(false);
                  }}
                >
                  <span>{option.label}</span>
                  {isSelected && (
                    <Check size={14} strokeWidth={2.5} className="sim-custom-select-check" />
                  )}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Confirmation Modal                                                  */
/* ------------------------------------------------------------------ */
function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel,
  cancelLabel,
  busy = false,
  onConfirm,
  onCancel,
}) {
  const { t } = useTranslation();

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event) => {
      if (event.key === "Escape" && !busy) onCancel();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [open, busy, onCancel]);

  if (!open) return null;

  return (
    <div
      className="sim-modal-backdrop"
      role="presentation"
      onClick={() => {
        if (!busy) onCancel();
      }}
    >
      <div
        className="sim-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="sim-modal-title"
        aria-describedby="sim-modal-desc"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="sim-modal-header">
          <div className="sim-modal-icon" aria-hidden="true">
            <AlertTriangle size={20} />
          </div>
          <div>
            <h2 id="sim-modal-title">{title}</h2>
            <p id="sim-modal-desc">{description}</p>
          </div>
        </div>

        <div className="sim-modal-actions">
          <button type="button" className="button-secondary" onClick={onCancel} disabled={busy}>
            {cancelLabel || t("common.cancel")}
          </button>
          <button type="button" className="button-danger" onClick={onConfirm} disabled={busy}>
            {busy ? t("common.processing") : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Subcomponents                                                       */
/* ------------------------------------------------------------------ */
function SimulationCard({ item, selected, isCompared, onSelect, onToggleCompare, onOpen }) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language;
  const { summary } = item;
  const headline = summary?.headline;
  const inProgress = isRunningStatus(item.status);
  const isCompleted = item.status === "completed";
  const loading = isCompleted && (!summary || summary.status === "loading");
  const prosumersCount = item.prosumersCount;

  return (
    <article
      role="radio"
      tabIndex={0}
      aria-checked={selected}
      className={`sim-card${selected ? " is-selected" : ""}${inProgress ? " is-in-progress" : ""}`}
      onClick={() => onSelect(item.id)}
      onDoubleClick={() => {
        if (isCompleted) onOpen(item.id);
      }}
      onKeyDown={(event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          onSelect(item.id);
        }
      }}
    >
      <div className="sim-card-top">
        <div className="sim-card-header-row">
          <strong className="sim-card-title">{item.name}</strong>

          {inProgress ? (
            <span className="sim-status-badge is-running">
              <Loader2 size={12} className="sim-spin" aria-hidden="true" />
              <span>
                {item.status === "cancelling"
                  ? t("results.simulations.statusStopping")
                  : item.status === "pending"
                    ? t("results.simulations.statusQueued")
                    : item.progressPercentage != null
                      ? t("results.simulations.statusRunningPct", {
                          pct: Math.round(item.progressPercentage),
                        })
                      : t("results.simulations.statusRunning")}
              </span>
            </span>
          ) : isCompleted ? (
            <label
              className={`sim-compare-check${isCompared ? " is-checked" : ""}`}
              onClick={(event) => event.stopPropagation()}
            >
              <input
                type="checkbox"
                className="sr-only"
                checked={isCompared}
                onChange={() => onToggleCompare(item.id)}
              />
              <span className="sim-compare-box" aria-hidden="true">
                {isCompared && <Check size={11} strokeWidth={3} />}
              </span>
              <span>
                {isCompared ? t("results.simulations.comparing") : t("results.simulations.compare")}
              </span>
            </label>
          ) : null}
        </div>

        <div className="sim-card-meta">
          <span>
            <Calendar size={12} aria-hidden="true" />
            {item.date ? formatDateTime(item.date, lang) : t("results.simulations.dateUnavailable")}
          </span>
          {prosumersCount != null && (
            <span>
              <Users size={12} aria-hidden="true" />
              {prosumersCount}{" "}
              {prosumersCount === 1
                ? t("wizard.review.prosumerSingular")
                : t("wizard.review.prosumerPlural")}
            </span>
          )}
        </div>
      </div>

      {inProgress ? (
        <div className="sim-card-progress-footer">
          <div className="sim-progress-bar">
            <span
              style={{
                width: `${Math.min(100, Math.max(8, item.progressPercentage ?? 12))}%`,
              }}
            />
          </div>
          <span>
            {item.currentScenario && item.totalScenarios
              ? t("results.simulations.runningProgress", {
                  current: item.currentScenario,
                  total: item.totalScenarios,
                })
              : t("results.simulations.runningGeneric")}
          </span>
        </div>
      ) : !isCompleted ? (
        <div className="sim-card-footer-empty">
          {item.status === "cancelled"
            ? t("results.simulations.statusCancelled")
            : t("results.simulations.statusFailed")}
        </div>
      ) : loading ? (
        <div className="sim-card-kpis is-loading" aria-hidden="true">
          <div className="sim-kpi">
            <span className="sim-skeleton-line short" />
            <span className="sim-skeleton-line value" />
          </div>
          <div className="sim-kpi">
            <span className="sim-skeleton-line short" />
            <span className="sim-skeleton-line value" />
          </div>
        </div>
      ) : !headline ? (
        <div className="sim-card-footer-empty">{t("results.simulations.noKpiSummary")}</div>
      ) : (
        <div className="sim-card-kpis">
          <div className="sim-kpi">
            <span>{t("kpis.totalSaved.label")}</span>
            <strong>{headline.totalSaved != null ? formatCurrency(headline.totalSaved, lang) : "—"}</strong>
          </div>
          <div className="sim-kpi">
            <span>{t("kpis.selfSufficiency.label")}</span>
            <strong>
              {headline.selfSufficiency != null
                ? formatRatioPercent(headline.selfSufficiency, lang)
                : "—"}
            </strong>
          </div>
        </div>
      )}
    </article>
  );
}

function SimulationsChart({
  items,
  selectedId,
  comparedIds,
  xKey,
  yKey,
  onAxisChange,
  onSwapAxes,
  onSelect,
  onOpen,
}) {
  const { t, i18n } = useTranslation();
  const METRICS = useMemo(() => buildMetrics(t, i18n.language), [t, i18n.language]);
  const wrapperRef = useRef(null);
  const [hover, setHover] = useState(null);
  const [chartWidth, setChartWidth] = useState(760);

  useEffect(() => {
    const node = wrapperRef.current;
    if (!node) return;

    const updateSize = () => {
      const nextWidth = Math.max(320, Math.round(node.clientWidth || 760));
      setChartWidth(nextWidth);
    };

    updateSize();
    const observer = new ResizeObserver(updateSize);
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  const W = chartWidth;
  const H = 360;
  const margin = { left: 86, right: 28, top: 22, bottom: 54 };
  const plotW = Math.max(120, W - margin.left - margin.right);
  const plotH = H - margin.top - margin.bottom;

  const completedItems = items.filter((item) => item.status === "completed");

  const points = completedItems
    .map((item) => ({
      item,
      x: metricValue(item, xKey),
      y: metricValue(item, yKey),
    }))
    .filter((point) => point.x !== null && point.y !== null);

  const buildDateAxis = (vals) => {
    if (!vals.length) return { min: 0, max: 1, ticks: [0, 1] };
    let min = Math.min(...vals);
    let max = Math.max(...vals);
    if (min === max) {
      min -= 86400000;
      max += 86400000;
    }
    const pad = (max - min) * 0.14;
    min -= pad;
    max += pad;
    const ticks = Array.from({ length: 5 }, (_, i) => min + ((max - min) * i) / 4);
    return { min, max, ticks };
  };

  const xAxis = xKey === "date" ? buildDateAxis(points.map((p) => p.x)) : buildNiceAxis(points.map((p) => p.x), 5);
  const yAxis = yKey === "date" ? buildDateAxis(points.map((p) => p.y)) : buildNiceAxis(points.map((p) => p.y), 5);

  const sx = (value) => margin.left + ((value - xAxis.min) / (xAxis.max - xAxis.min)) * plotW;
  const sy = (value) => margin.top + plotH - ((value - yAxis.min) / (yAxis.max - yAxis.min)) * plotH;

  const showTooltip = (event, point) => {
    if (!wrapperRef.current) return;
    const box = wrapperRef.current.getBoundingClientRect();
    const left = event.clientX - box.left;
    const top = event.clientY - box.top;
    setHover({
      point,
      left,
      top,
      flipX: left > box.width * 0.64,
      flipY: top > box.height * 0.68,
    });
  };

  const axisOptions = useMemo(
    () => Object.entries(METRICS).map(([value, metric]) => ({ value, label: metric.label })),
    [METRICS]
  );
  const activePoint = hover?.point ?? points.find((p) => p.item.id === selectedId) ?? null;

  return (
    <div className="wizard-card sim-chart-card">
      <div className="sim-chart-top">
        <div className="sim-chart-controls">
          <CustomSelect
            id="sim-chart-x-axis"
            label={t("results.simulations.xAxis")}
            options={axisOptions}
            value={xKey}
            onChange={(val) => onAxisChange("x", val)}
          />

          <button
            type="button"
            className="button-secondary sim-swap-button"
            onClick={onSwapAxes}
            title={t("results.simulations.swapAxes")}
            aria-label={t("results.simulations.swapAxes")}
          >
            <ArrowLeftRight size={15} />
          </button>

          <CustomSelect
            id="sim-chart-y-axis"
            label={t("results.simulations.yAxis")}
            options={axisOptions}
            value={yKey}
            onChange={(val) => onAxisChange("y", val)}
          />
        </div>

        <div className="sim-chart-legend" aria-hidden="true">
          <span>
            <i className="is-default" />
            {t("results.simulations.legendSimulation")}
          </span>
          <span>
            <i className="is-selected" />
            {t("results.simulations.legendSelected")}
          </span>
          <span>
            <i className="is-compared" />
            {t("results.simulations.legendComparing")}
          </span>
        </div>
      </div>

      <div className="sim-chart" ref={wrapperRef} onMouseLeave={() => setHover(null)}>
        {points.length === 0 ? (
          <p className="table-note">{t("results.simulations.noChartData")}</p>
        ) : (
          <svg
            viewBox={`0 0 ${W} ${H}`}
            style={{ width: "100%", height: `${H}px` }}
            role="img"
            aria-label={`${METRICS[yKey].label} / ${METRICS[xKey].label}`}
          >
            <defs>
              <linearGradient id="simPlotGradient" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="var(--color-surface-green)" stopOpacity="0.45" />
                <stop offset="100%" stopColor="var(--color-surface-subtle)" stopOpacity="0.9" />
              </linearGradient>
              <filter id="simDotShadow" x="-40%" y="-40%" width="180%" height="180%">
                <feDropShadow dx="0" dy="2" stdDeviation="2.2" floodColor="#18130f" floodOpacity="0.16" />
              </filter>
            </defs>

            <rect
              x={margin.left}
              y={margin.top}
              width={plotW}
              height={plotH}
              rx="10"
              fill="url(#simPlotGradient)"
              className="sim-plot-bg"
            />

            {xAxis.ticks.map((tick) => (
              <g key={`x-${tick}`}>
                <line
                  x1={sx(tick)}
                  x2={sx(tick)}
                  y1={margin.top}
                  y2={margin.top + plotH}
                  className="sim-grid is-vertical"
                />
                <text x={sx(tick)} y={H - margin.bottom + 20} textAnchor="middle" className="sim-axis-text">
                  {METRICS[xKey].format(tick)}
                </text>
              </g>
            ))}

            {yAxis.ticks.map((tick) => (
              <g key={`y-${tick}`}>
                <line
                  x1={margin.left}
                  x2={margin.left + plotW}
                  y1={sy(tick)}
                  y2={sy(tick)}
                  className="sim-grid"
                />
                <text x={margin.left - 12} y={sy(tick) + 4} textAnchor="end" className="sim-axis-text">
                  {METRICS[yKey].format(tick)}
                </text>
              </g>
            ))}

            <text x={margin.left + plotW / 2} y={H - 12} textAnchor="middle" className="sim-axis-title">
              {METRICS[xKey].label}
            </text>
            <text
              transform={`translate(18 ${margin.top + plotH / 2}) rotate(-90)`}
              textAnchor="middle"
              className="sim-axis-title"
            >
              {METRICS[yKey].label}
            </text>

            {activePoint && (
              <g className="sim-crosshair" aria-hidden="true">
                <line x1={margin.left} x2={sx(activePoint.x)} y1={sy(activePoint.y)} y2={sy(activePoint.y)} />
                <line x1={sx(activePoint.x)} x2={sx(activePoint.x)} y1={sy(activePoint.y)} y2={margin.top + plotH} />
              </g>
            )}

            {[...points]
              .sort((a, b) => Number(a.item.id === selectedId) - Number(b.item.id === selectedId))
              .map((point) => {
                const selected = point.item.id === selectedId;
                const isCompared = comparedIds.includes(point.item.id);
                const isHovered = hover?.point.item.id === point.item.id;
                const cx = sx(point.x);
                const cy = sy(point.y);
                const alignLeft = cx > W - margin.right - 135;
                const shortLabel =
                  point.item.name.length > 22
                    ? `${point.item.name.slice(0, 20)}…`
                    : point.item.name;

                return (
                  <g
                    key={point.item.id}
                    className={`sim-dot${selected ? " is-selected" : ""}${isCompared ? " is-compared" : ""}${isHovered ? " is-hovered" : ""}`}
                    tabIndex={0}
                    role="button"
                    aria-label={`${point.item.name}: ${METRICS[xKey].label} ${METRICS[xKey].format(point.x)}, ${METRICS[yKey].label} ${METRICS[yKey].format(point.y)}`}
                    onMouseEnter={(event) => showTooltip(event, point)}
                    onMouseMove={(event) => showTooltip(event, point)}
                    onFocus={() => setHover(null)}
                    onClick={() => onSelect(point.item.id)}
                    onDoubleClick={() => onOpen(point.item.id)}
                    onKeyDown={(event) => {
                      if (event.key === "Enter" || event.key === " ") {
                        event.preventDefault();
                        onSelect(point.item.id);
                      }
                    }}
                  >
                    {(selected || isHovered) && <circle cx={cx} cy={cy} r={16} className="sim-dot-halo" />}
                    {isCompared && !selected && <circle cx={cx} cy={cy} r={11.5} className="sim-dot-compare-ring" />}
                    <circle cx={cx} cy={cy} r={selected || isHovered ? 8.5 : 7} filter="url(#simDotShadow)" />
                    {(selected || isHovered || points.length <= 12) && (
                      <text
                        x={alignLeft ? cx - 14 : cx + 14}
                        y={cy + 4}
                        textAnchor={alignLeft ? "end" : "start"}
                        className={`sim-dot-label${selected || isHovered ? " is-emphasized" : ""}`}
                      >
                        {shortLabel}
                      </text>
                    )}
                  </g>
                );
              })}
          </svg>
        )}

        {hover && (
          <div
            className={`sim-tooltip${hover.flipX ? " is-left" : ""}${hover.flipY ? " is-top" : ""}`}
            style={{ left: hover.left, top: hover.top }}
          >
            <strong>{hover.point.item.name}</strong>
            <div className="sim-tooltip-metrics">
              <span>{METRICS[xKey].label}</span>
              <b>{METRICS[xKey].format(hover.point.x)}</b>
              <span>{METRICS[yKey].label}</span>
              <b>{METRICS[yKey].format(hover.point.y)}</b>
            </div>
            <small>{t("results.simulations.tooltipHint")}</small>
          </div>
        )}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Main Page                                                           */
/* ------------------------------------------------------------------ */
export default function SimulationsResultsPage() {
  const { t, i18n } = useTranslation();
  const lang = i18n.language;
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();

  const [rawSimulations, setRawSimulations] = useState([]);
  const [selectedSimulation, setSelectedSimulation] = useState(searchParams.get("simulation") || "");
  const [comparedIds, setComparedIds] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [summaries, setSummaries] = useState({});
  const [liveStatus, setLiveStatus] = useState(null);
  const [exportingId, setExportingId] = useState(null);

  const [query, setQuery] = useState("");
  const [view, setView] = useState("cards");
  const [sort, setSort] = useState({ key: "date", dir: "desc" });
  const [axes, setAxes] = useState({ x: "totalSaved", y: "selfSufficiency" });

  const [confirmState, setConfirmState] = useState({
    open: false,
    type: null,
    simulation: null,
    busy: false,
  });

  const isMountedRef = useRef(true);
  const requestedSummariesRef = useRef(new Set());

  const sortOptions = useMemo(
    () => [
      { value: "date:desc", label: t("results.simulations.sort.newest") },
      { value: "date:asc", label: t("results.simulations.sort.oldest") },
      { value: "name:asc", label: t("results.simulations.sort.nameAsc") },
      { value: "totalSaved:desc", label: t("results.simulations.sort.totalSavedDesc") },
      { value: "selfSufficiency:desc", label: t("results.simulations.sort.selfSufficiencyDesc") },
      { value: "avoidedEmissions:desc", label: t("results.simulations.sort.avoidedEmissionsDesc") },
    ],
    [t]
  );

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  const clearSelection = useCallback(() => {
    setSelectedSimulation("");
    setLiveStatus(null);
    setSearchParams(
      (params) => {
        const nextParams = new URLSearchParams(params);
        nextParams.delete("simulation");
        return nextParams;
      },
      { replace: true }
    );
  }, [setSearchParams]);

  const fetchSimulationsList = useCallback(async (isInitial = false) => {
    try {
      const data = await api.getSimulations();
      if (!isMountedRef.current) return;

      const list = Array.isArray(data)
        ? data
        : Array.isArray(data?.items)
          ? data.items
          : data?.simulations ?? [];
      const normalized = list.map(normalizeSimulation).filter((s) => s.id);

      setRawSimulations((prev) => {
        const prevById = new Map(prev.map((item) => [item.id, item]));
        return normalized.map((nextItem) => {
          const oldItem = prevById.get(nextItem.id);
          if (oldItem && oldItem.status === nextItem.status && !isRunningStatus(nextItem.status)) {
            return oldItem;
          }
          return nextItem;
        });
      });

      if (isInitial) {
        setSelectedSimulation((current) =>
          normalized.some((s) => s.id === current) ? current : normalized[0]?.id || ""
        );
      } else {
        setSelectedSimulation((current) =>
          current && !normalized.some((s) => s.id === current) ? "" : current
        );
      }
      setError(null);
    } catch (err) {
      if (isInitial && isMountedRef.current) setError(err.message);
    } finally {
      if (isInitial && isMountedRef.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchSimulationsList(true);
  }, [fetchSimulationsList]);

  const hasRunningSimulations = useMemo(
    () => rawSimulations.some((sim) => isRunningStatus(sim.status)),
    [rawSimulations]
  );

  useEffect(() => {
    if (!hasRunningSimulations) return;
    const interval = setInterval(() => {
      fetchSimulationsList(false);
    }, 3000);
    return () => clearInterval(interval);
  }, [hasRunningSimulations, fetchSimulationsList]);

  const selectedItemBase = useMemo(
    () => rawSimulations.find((item) => item.id === selectedSimulation) || null,
    [rawSimulations, selectedSimulation]
  );

  useEffect(() => {
    if (!selectedItemBase || !isRunningStatus(selectedItemBase.status)) {
      setLiveStatus(null);
      return;
    }

    let active = true;
    let timer;

    const pollSelectedStatus = async () => {
      try {
        const statusData = await api.getSimulationStatus(selectedItemBase.id);
        if (!active) return;

        if (statusData.status === "cancelled") {
          setLiveStatus(null);
          await fetchSimulationsList(false);
          return;
        }

        setLiveStatus(statusData);

        if (isRunningStatus(statusData.status)) {
          timer = window.setTimeout(pollSelectedStatus, 2000);
        } else {
          await fetchSimulationsList(false);
        }
      } catch {
        if (!active) return;
        await fetchSimulationsList(false);
      }
    };

    pollSelectedStatus();
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [selectedItemBase?.id, selectedItemBase?.status, fetchSimulationsList]);

  useEffect(() => {
    const completedSims = rawSimulations.filter((sim) => sim.status === "completed");
    const simsToLoad = completedSims.filter((sim) => !requestedSummariesRef.current.has(sim.id));
    if (!simsToLoad.length) return;

    simsToLoad.forEach((sim) => requestedSummariesRef.current.add(sim.id));

    setSummaries((prev) => {
      const next = { ...prev };
      for (const sim of simsToLoad) {
        if (!next[sim.id]) {
          next[sim.id] = { status: "loading", scenarios: [], headline: null };
        }
      }
      return next;
    });

    const loadOne = async (sim) => {
      let scenarios = [];
      let headline = null;
      let periodItem = null;
      let referenceScenario = null;

      try {
        const scenarioData = await api.getExperiments(sim.id);
        scenarios = Array.isArray(scenarioData)
          ? scenarioData
          : scenarioData?.experiments ?? scenarioData?.scenarios ?? [];

        if (scenarios.length) {
          referenceScenario = scenarios[0];

          try {
            const kpiData = await api.getCommunityKpis(sim.id, referenceScenario.id);
            periodItem = pickPeriod(kpiData);
            headline = headlineFrom(periodItem?.kpis);
          } catch {
            // Keep simulation listed even without KPIs
          }
        }

        if (isMountedRef.current) {
          setSummaries((current) => ({
            ...current,
            [sim.id]: {
              status: "ready",
              scenarios,
              headline,
              periodItem,
              referenceScenario,
            },
          }));
        }
      } catch {
        if (isMountedRef.current) {
          setSummaries((current) => ({
            ...current,
            [sim.id]: { status: "error", scenarios: [], headline: null },
          }));
        }
      }
    };

    runPool(simsToLoad, 2, loadOne);
  }, [rawSimulations]);

  const items = useMemo(
    () =>
      rawSimulations.map((sim) => {
        if (sim.id === selectedSimulation && liveStatus) {
          return {
            ...sim,
            status: liveStatus.status || sim.status,
            progressPercentage: liveStatus.progress_percentage ?? sim.progressPercentage,
            currentScenario: liveStatus.current_experiment ?? sim.currentScenario,
            totalScenarios: liveStatus.total_experiments ?? sim.totalScenarios,
            prosumersCount: liveStatus.prosumers_count ?? sim.prosumersCount,
            error: liveStatus.error ?? sim.error,
            summary: summaries[sim.id],
          };
        }
        return { ...sim, summary: summaries[sim.id] };
      }),
    [rawSimulations, summaries, selectedSimulation, liveStatus]
  );

  const visibleItems = useMemo(() => {
    const text = query.trim().toLowerCase();
    const filtered = text ? items.filter((item) => item.name.toLowerCase().includes(text)) : items;

    return [...filtered].sort((a, b) => {
      if (sort.key === "date" && sort.dir === "desc") {
        const aRun = Number(isRunningStatus(a.status));
        const bRun = Number(isRunningStatus(b.status));
        if (aRun !== bRun) return bRun - aRun;
      }

      if (sort.key === "name") {
        const cmp = a.name.localeCompare(b.name, undefined, { numeric: true });
        return sort.dir === "asc" ? cmp : -cmp;
      }
      const valueA = metricValue(a, sort.key);
      const valueB = metricValue(b, sort.key);
      if (valueA === null && valueB === null) return a.name.localeCompare(b.name);
      if (valueA === null) return 1;
      if (valueB === null) return -1;
      return sort.dir === "asc" ? valueA - valueB : valueB - valueA;
    });
  }, [items, query, sort]);

  const selectedItem = items.find((item) => item.id === selectedSimulation);
  const selectedSummary = selectedItem?.summary;
  const selectedIsRunning = selectedItem ? isRunningStatus(selectedItem.status) : false;

  const completedItems = items.filter((item) => item.status === "completed");
  const loadedCount = completedItems.filter(
    (sim) => summaries[sim.id] && summaries[sim.id].status !== "loading"
  ).length;

  const toggleSelectedSimulation = (id) => {
    const nextId = selectedSimulation === id ? "" : id;
    setSelectedSimulation(nextId);
    setSearchParams(
      (params) => {
        const nextParams = new URLSearchParams(params);
        if (nextId) nextParams.set("simulation", nextId);
        else nextParams.delete("simulation");
        return nextParams;
      },
      { replace: true }
    );
  };

  const openSimulation = (id) =>
    navigate(`/results/community?simulation=${encodeURIComponent(id)}`);

  const toggleCompare = (id) => {
    setComparedIds((current) =>
      current.includes(id) ? current.filter((item) => item !== id) : [...current, id]
    );
  };

  const goToComparePage = () => {
    const params = new URLSearchParams();
    if (comparedIds.length > 0) params.set("simulations", comparedIds.join(","));
    const queryStr = params.toString();
    navigate(queryStr ? `/results/compare-simulations?${queryStr}` : "/results/compare-simulations");
  };

  const handleExportSimulation = async (sim) => {
    if (!sim || exportingId) return;
    try {
      setExportingId(sim.id);
      await api.downloadSimulationExcel(sim.id, sim.name);
    } catch (err) {
      setError(err.message || t("results.errors.exportFailed"));
    } finally {
      setExportingId(null);
    }
  };

  const handleConfirmAction = async () => {
    const target = confirmState.simulation;
    if (!target) return;

    setConfirmState((prev) => ({ ...prev, busy: true }));
    try {
      if (confirmState.type === "delete") {
        await api.deleteSimulation(target.id);
        requestedSummariesRef.current.delete(target.id);
        setRawSimulations((prev) => prev.filter((s) => s.id !== target.id));
        setComparedIds((prev) => prev.filter((id) => id !== target.id));
        setSummaries((prev) => {
          const next = { ...prev };
          delete next[target.id];
          return next;
        });
        if (selectedSimulation === target.id) clearSelection();
      } else if (confirmState.type === "cancel") {
        await api.cancelSimulation(target.id);
        requestedSummariesRef.current.delete(target.id);
        setRawSimulations((prev) => prev.filter((s) => s.id !== target.id));
        if (selectedSimulation === target.id) clearSelection();
        fetchSimulationsList(false);
      }

      setConfirmState({ open: false, type: null, simulation: null, busy: false });
    } catch (err) {
      setError(err.message);
      setConfirmState({ open: false, type: null, simulation: null, busy: false });
    }
  };

  const selectedScenariosCount =
    selectedSummary?.status === "ready"
      ? selectedSummary.scenarios.length
      : selectedItem?.totalScenarios ?? selectedItem?.scenariosCount;

  const selectedProsumersCount = selectedItem?.prosumersCount;
  const progressPct = Math.max(0, Math.min(100, Math.round(selectedItem?.progressPercentage ?? 0)));

  const referenceLabel = selectedSummary?.referenceScenario
    ? formatRuleLabel(selectedSummary.referenceScenario, t)
    : t("common.baseline");
  const periodLabel = selectedSummary?.periodItem
    ? formatPeriodLabel(selectedSummary.periodItem, t)
    : "";

  return (
    <main className="page-width results-page simulations-results-page">
      <header className="results-heading">
        <div className="results-title-block">
          <p className="eyebrow">{t("results.eyebrow")}</p>
          <h1>{t("results.simulations.title")}</h1>
          <p>{t("results.simulations.lead")}</p>
        </div>

        <div className="results-actions">
          <button type="button" className="button-primary sim-header-cta" onClick={goToComparePage}>
            <GitCompareArrows size={15} />
            {t("results.simulations.compareBtn")}
            {comparedIds.length > 0 ? ` (${comparedIds.length})` : ""}
          </button>

          <Link className="button-secondary sim-header-cta" to="/configure/data">
            <Plus size={15} />
            {t("results.simulations.newBtn")}
          </Link>
        </div>
      </header>

      {loading && (
        <div className="sim-layout" aria-busy="true" aria-label={t("results.loading.simulations")}>
          <div className="sim-list">
            {Array.from({ length: 4 }, (_, idx) => (
              <div key={idx} className="sim-card is-skeleton" aria-hidden="true">
                <div className="sim-card-top">
                  <span className="sim-skeleton-line title" />
                  <span className="sim-skeleton-line meta" />
                </div>
                <div className="sim-card-kpis">
                  <div className="sim-kpi">
                    <span className="sim-skeleton-line short" />
                    <span className="sim-skeleton-line value" />
                  </div>
                  <div className="sim-kpi">
                    <span className="sim-skeleton-line short" />
                    <span className="sim-skeleton-line value" />
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {error && (
        <p className="results-error" role="alert">
          {t("results.errors.loadSimulations")}: {error}
        </p>
      )}

      {!loading && !error && items.length === 0 && (
        <section className="wizard-card sim-empty">
          <div className="sim-empty-icon" aria-hidden="true">
            <BarChart3 size={24} />
          </div>
          <h2>{t("results.simulations.emptyTitle")}</h2>
          <p className="card-description">{t("results.simulations.emptyLead")}</p>
          <Link className="button-primary sim-header-cta" to="/configure/data">
            <Plus size={15} />
            {t("results.simulations.emptyBtn")}
          </Link>
        </section>
      )}

      {!loading && !error && items.length > 0 && (
        <div className={`sim-layout${selectedItem ? "" : " sim-layout-no-selection"}`}>
          <section className="sim-browser">
            <div className="sim-toolbar">
              <div className="wizard-input-wrap sim-search">
                <Search size={15} className="sim-search-icon" aria-hidden="true" />
                <input
                  type="text"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder={t("results.simulations.searchPlaceholder")}
                  aria-label={t("results.simulations.searchAria")}
                />
                {query && (
                  <button
                    type="button"
                    className="sim-search-clear"
                    onClick={() => setQuery("")}
                    aria-label={t("common.clearSearch")}
                  >
                    <X size={14} />
                  </button>
                )}
              </div>

              {view === "cards" && (
                <CustomSelect
                  id="sim-sort-select"
                  ariaLabel={t("results.simulations.sortAria")}
                  className="sim-sort-dropdown"
                  options={sortOptions}
                  value={`${sort.key}:${sort.dir}`}
                  onChange={(val) => {
                    const [key, dir] = val.split(":");
                    setSort({ key, dir });
                  }}
                />
              )}

              <div className="sim-view-toggle" role="group" aria-label={t("results.simulations.viewAria")}>
                <button
                  type="button"
                  className={view === "cards" ? "is-active" : ""}
                  aria-pressed={view === "cards"}
                  onClick={() => setView("cards")}
                >
                  <LayoutGrid size={14} />
                  <span>{t("results.simulations.cards")}</span>
                </button>
                <button
                  type="button"
                  className={view === "chart" ? "is-active" : ""}
                  aria-pressed={view === "chart"}
                  onClick={() => setView("chart")}
                >
                  <BarChart3 size={14} />
                  <span>{t("results.simulations.chart")}</span>
                </button>
              </div>
            </div>

            <div className="sim-subbar">
              <p className="sim-count">
                {visibleItems.length === items.length
                  ? t("results.simulations.count", { count: items.length })
                  : t("results.simulations.countFiltered", {
                      visible: visibleItems.length,
                      total: items.length,
                    })}
                {loadedCount < completedItems.length &&
                  ` · ${t("results.simulations.loadingIndicators", {
                    loaded: loadedCount,
                    total: completedItems.length,
                  })}`}
              </p>
            </div>

            {visibleItems.length === 0 ? (
              <div className="wizard-card sim-no-matches">
                <p>{t("results.simulations.noMatches", { query })}</p>
                <button type="button" className="button-secondary" onClick={() => setQuery("")}>
                  {t("common.resetFilter")}
                </button>
              </div>
            ) : view === "cards" ? (
              <div className="sim-list" role="radiogroup" aria-label={t("common.allSimulations")}>
                {visibleItems.map((item) => (
                  <SimulationCard
                    key={item.id}
                    item={item}
                    selected={item.id === selectedSimulation}
                    isCompared={comparedIds.includes(item.id)}
                    onSelect={toggleSelectedSimulation}
                    onToggleCompare={toggleCompare}
                    onOpen={openSimulation}
                  />
                ))}
              </div>
            ) : (
              <SimulationsChart
                items={visibleItems}
                selectedId={selectedSimulation}
                comparedIds={comparedIds}
                xKey={axes.x}
                yKey={axes.y}
                onAxisChange={(axis, key) => setAxes((current) => ({ ...current, [axis]: key }))}
                onSwapAxes={() => setAxes((current) => ({ x: current.y, y: current.x }))}
                onSelect={toggleSelectedSimulation}
                onOpen={openSimulation}
              />
            )}
          </section>

          {selectedItem && (
            <aside className="wizard-card sim-preview" aria-live="polite">
              <div className="sim-preview-header">
                <div>
                  <p className="eyebrow">
                    {selectedIsRunning
                      ? t("results.simulations.statusInProgress")
                      : selectedItem.status === "failed"
                        ? t("results.simulations.statusFailed")
                        : selectedItem.status === "cancelled"
                          ? t("results.simulations.statusCancelled")
                          : t("results.simulations.statusSelected")}
                  </p>
                  <h2 className="sim-preview-title">{selectedItem.name}</h2>
                </div>

                <button
                  type="button"
                  className="sim-preview-close"
                  onClick={() => toggleSelectedSimulation(selectedItem.id)}
                  title={t("results.simulations.closePreview")}
                  aria-label={t("results.simulations.closePreview")}
                >
                  <X size={16} />
                </button>
              </div>

              <div className="sim-preview-meta">
                <span>
                  <Calendar size={13} aria-hidden="true" />
                  {selectedItem.date
                    ? formatDateTime(selectedItem.date, lang)
                    : t("results.simulations.dateUnavailable")}
                </span>

                {selectedScenariosCount != null && (
                  <span>
                    <Layers size={13} aria-hidden="true" />
                    {selectedScenariosCount}{" "}
                    {selectedScenariosCount === 1
                      ? t("steps.scenario")
                      : t("steps.scenarios").toLowerCase()}
                  </span>
                )}

                {selectedProsumersCount != null && (
                  <span>
                    <Users size={13} aria-hidden="true" />
                    {selectedProsumersCount}{" "}
                    {selectedProsumersCount === 1
                      ? t("wizard.review.prosumerSingular")
                      : t("wizard.review.prosumerPlural")}
                  </span>
                )}
              </div>

              {selectedIsRunning ? (
                <>
                  <div className="sim-preview-block">
                    <span className="sim-preview-section-label">
                      {t("results.simulations.liveStatus")}
                    </span>

                    <div className="sim-running-box">
                      <div className="sim-running-box-head">
                        <span className="sim-running-state-label">
                          {selectedItem.status === "pending" ? (
                            <Clock size={14} aria-hidden="true" />
                          ) : (
                            <Loader2 size={14} className="sim-spin" aria-hidden="true" />
                          )}
                          <strong>
                            {selectedItem.status === "cancelling"
                              ? t("results.simulations.statusStopping")
                              : selectedItem.status === "pending"
                                ? t("results.simulations.statusQueued")
                                : t("results.simulations.runningSimulation")}
                          </strong>
                        </span>
                        <span className="sim-running-pct">{progressPct}%</span>
                      </div>

                      <div className="sim-progress-bar">
                        <span style={{ width: `${Math.max(6, progressPct)}%` }} />
                      </div>

                      <div className="sim-running-details">
                        {selectedItem.totalScenarios ? (
                          <span>
                            <Trans
                              i18nKey="results.simulations.completedCount"
                              values={{
                                current: selectedItem.currentScenario || 0,
                                total: selectedItem.totalScenarios,
                              }}
                              components={{ strong: <strong /> }}
                            />
                          </span>
                        ) : (
                          <span>{t("results.simulations.initializing")}</span>
                        )}
                        <small>{t("results.simulations.autoAppear")}</small>
                      </div>
                    </div>
                  </div>

                  <div className="sim-actions">
                    <button
                      type="button"
                      className="button-danger-outline"
                      disabled={selectedItem.status === "cancelling"}
                      onClick={() =>
                        setConfirmState({
                          open: true,
                          type: "cancel",
                          simulation: selectedItem,
                          busy: false,
                        })
                      }
                    >
                      <Square size={14} />
                      {selectedItem.status === "cancelling"
                        ? t("results.simulations.cancellingBtn")
                        : t("results.simulations.cancelBtn")}
                    </button>
                  </div>
                </>
              ) : selectedItem.status === "failed" || selectedItem.status === "cancelled" ? (
                <>
                  <div className="sim-failed-box" role="alert">
                    <XCircle size={16} aria-hidden="true" />
                    <p>
                      {selectedItem.status === "cancelled"
                        ? t("results.simulations.cancelledBody")
                        : selectedItem.error || t("results.simulations.failedBody")}
                    </p>
                  </div>

                  <div className="sim-actions">
                    <button
                      type="button"
                      className="button-danger-outline"
                      onClick={() =>
                        setConfirmState({
                          open: true,
                          type: "delete",
                          simulation: selectedItem,
                          busy: false,
                        })
                      }
                    >
                      <Trash2 size={15} />
                      {t("results.simulations.deleteBtn")}
                    </button>
                  </div>
                </>
              ) : (
                <>
                  {(!selectedSummary || selectedSummary.status === "loading") && (
                    <p className="table-note">{t("results.simulations.loadingKpis")}</p>
                  )}

                  {selectedSummary?.status === "error" && (
                    <p className="field-error">{t("results.simulations.loadKpisError")}</p>
                  )}

                  {selectedSummary?.status === "ready" && selectedSummary.headline && (
                    <div className="sim-preview-block">
                      <span className="sim-preview-section-label">
                        {t("results.simulations.keyIndicators")} · {referenceLabel}
                        {periodLabel ? ` (${periodLabel})` : ""}
                      </span>

                      <div className="sim-preview-kpis">
                        <div className="sim-preview-tile">
                          <span>{t("kpis.totalSaved.label")}</span>
                          <strong>
                            {selectedSummary.headline.totalSaved != null
                              ? formatCurrency(selectedSummary.headline.totalSaved, lang)
                              : "—"}
                          </strong>
                        </div>

                        <div className="sim-preview-tile">
                          <span>{t("kpis.selfSufficiency.label")}</span>
                          <strong>
                            {selectedSummary.headline.selfSufficiency != null
                              ? formatRatioPercent(selectedSummary.headline.selfSufficiency, lang)
                              : "—"}
                          </strong>
                        </div>

                        <div className="sim-preview-tile">
                          <span>{t("kpis.fairness.label")}</span>
                          <strong>
                            {selectedSummary.headline.fairness != null
                              ? formatNumber(selectedSummary.headline.fairness, 3, lang)
                              : "—"}
                          </strong>
                        </div>

                        <div className="sim-preview-tile">
                          <span>{t("kpis.avoidedEmissions.label")}</span>
                          <strong>
                            {selectedSummary.headline.avoidedEmissions != null
                              ? formatEmissions(selectedSummary.headline.avoidedEmissions, lang)
                              : "—"}
                          </strong>
                        </div>
                      </div>
                    </div>
                  )}

                  <div className="sim-actions">
                    <Link
                      className="button-primary"
                      to={`/results/community?simulation=${encodeURIComponent(selectedItem.id)}`}
                    >
                      {t("results.simulations.viewDetailed")}
                      <ArrowRight size={15} />
                    </Link>

                    <button
                      type="button"
                      className="button-secondary"
                      disabled={exportingId === selectedItem.id}
                      onClick={() => handleExportSimulation(selectedItem)}
                    >
                      {exportingId === selectedItem.id ? (
                        <Loader2 size={15} className="sim-spin" />
                      ) : (
                        <Download size={15} />
                      )}
                      {exportingId === selectedItem.id
                        ? t("common.exporting")
                        : t("common.exportExcel")}
                    </button>

                    <button
                      type="button"
                      className={`button-secondary${comparedIds.includes(selectedItem.id) ? " is-compared-btn" : ""}`}
                      onClick={() => toggleCompare(selectedItem.id)}
                    >
                      {comparedIds.includes(selectedItem.id) ? (
                        <>
                          <Check size={15} />
                          {t("results.simulations.addedToCompare")}
                        </>
                      ) : (
                        <>
                          <Plus size={15} />
                          {t("results.simulations.addToCompare")}
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      className="button-danger-outline"
                      onClick={() =>
                        setConfirmState({
                          open: true,
                          type: "delete",
                          simulation: selectedItem,
                          busy: false,
                        })
                      }
                    >
                      <Trash2 size={15} />
                      {t("results.simulations.deleteBtn")}
                    </button>
                  </div>
                </>
              )}
            </aside>
          )}
        </div>
      )}

      <ConfirmDialog
        open={confirmState.open}
        title={
          confirmState.type === "cancel"
            ? t("results.simulations.modalCancelTitle")
            : t("results.simulations.modalDeleteTitle")
        }
        description={
          confirmState.type === "cancel"
            ? t("results.simulations.modalCancelDesc", { name: confirmState.simulation?.name })
            : t("results.simulations.modalDeleteDesc", { name: confirmState.simulation?.name })
        }
        confirmLabel={
          confirmState.type === "cancel"
            ? t("results.simulations.modalCancelConfirm")
            : t("results.simulations.modalDeleteConfirm")
        }
        cancelLabel={t("common.keep")}
        busy={confirmState.busy}
        onCancel={() => setConfirmState({ open: false, type: null, simulation: null, busy: false })}
        onConfirm={handleConfirmAction}
      />
    </main>
  );
}
