import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import {
  ArrowLeftRight,
  ArrowRight,
  BarChart3,
  Calendar,
  Check,
  GitCompareArrows,
  Layers,
  LayoutGrid,
  Plus,
  Search,
  Users,
  X,
} from "lucide-react";
import { api } from "../api/api";

/* ------------------------------------------------------------------ */
/* Formatting & Metrics                                                */
/* ------------------------------------------------------------------ */
const percent = value => `${(value * 100).toFixed(1)}%`;
const euro = value => `${Math.round(value).toLocaleString("en-GB")} €`;

const formatDateTime = date =>
  new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);

const METRICS = {
  totalSaved: { label: "Total saved", format: euro, defaultDir: "desc" },
  selfSufficiency: { label: "Self-sufficiency", format: percent, defaultDir: "desc" },
  gridDependency: { label: "Grid dependency", format: percent, defaultDir: "asc" },
  fairness: { label: "Fairness index", format: v => Number(v).toFixed(3), defaultDir: "desc" },
  avoidedEmissions: {
    label: "Avoided emissions",
    format: v => `${Math.round(v).toLocaleString("en-GB")} kg`,
    defaultDir: "desc",
  },
  emissionsReduction: { label: "Emissions reduction", format: percent, defaultDir: "desc" },
  payback: { label: "Payback time", format: v => `${Number(v).toFixed(1)} yr`, defaultDir: "asc" },
  totalInvested: { label: "Total invested", format: euro, defaultDir: "asc" },
  totalFinalBill: { label: "Final electricity bill", format: euro, defaultDir: "asc" },
  prosumers: { label: "Prosumers", format: v => String(Math.round(v)), defaultDir: "desc" },
  experiments: { label: "Experiments", format: v => String(Math.round(v)), defaultDir: "desc" },
  date: {
    label: "Execution date",
    format: v =>
      new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short" }).format(new Date(v)),
    defaultDir: "desc",
  },
};

const SORT_OPTIONS = [
  { value: "date:desc", label: "Newest first" },
  { value: "date:asc", label: "Oldest first" },
  { value: "name:asc", label: "Name (A–Z)" },
  { value: "totalSaved:desc", label: "Highest total saved" },
  { value: "selfSufficiency:desc", label: "Highest self-sufficiency" },
  { value: "avoidedEmissions:desc", label: "Highest avoided emissions" },
];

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

function extractProsumersCount(source) {
  if (!source || typeof source !== "object") return null;
  if (Array.isArray(source)) return source.length > 0 ? source.length : null;

  const arrayCandidates = [
    source.prosumers,
    source.prosumer_kpis,
    source.prosumerKpis,
    source.members,
    source.households,
    source.participants,
    source.rows,
    source.items,
    source.data,
  ];
  for (const candidate of arrayCandidates) {
    if (Array.isArray(candidate) && candidate.length > 0) {
      return candidate.length;
    }
  }

  if (
    source.prosumers &&
    typeof source.prosumers === "object" &&
    !Array.isArray(source.prosumers)
  ) {
    const keys = Object.keys(source.prosumers);
    if (keys.length > 0) return keys.length;
  }

  const directCandidates = [
    source.prosumers_count,
    source.prosumer_count,
    source.num_prosumers,
    source.numProsumers,
    source.numberOfProsumers,
    source.number_of_prosumers,
    source.prosumersCount,
    source.totalProsumers,
    source.total_prosumers,
    source.households_count,
    source.num_households,
    source.numHouseholds,
    source.numberOfHouseholds,
    source.participants_count,
    source.num_participants,
    source.members_count,
    source.community_size,
    source.communitySize,
  ];
  for (const raw of directCandidates) {
    const count = toPositiveCount(raw);
    if (count !== null) return count;
  }

  if (source.kpis && typeof source.kpis === "object") {
    const kpiKeys = [
      "numProsumers",
      "numberOfProsumers",
      "prosumers",
      "totalProsumers",
      "households",
      "numHouseholds",
      "numberOfHouseholds",
      "participatingHouseholds",
      "participants",
      "members",
      "communitySize",
    ];
    for (const key of kpiKeys) {
      const count = toPositiveCount(source.kpis[key]);
      if (count !== null) return count;
    }
    for (const [key, entry] of Object.entries(source.kpis)) {
      if (/prosumer|household|participant|member/i.test(key)) {
        const count = toPositiveCount(entry);
        if (count !== null) return count;
      }
    }
  }

  return null;
}

function normalizeSimulation(entry) {
  if (typeof entry === "string") {
    return { id: entry, name: entry, date: parseFallbackDate(entry), prosumersCount: null };
  }
  const id = String(entry?.id ?? entry?.simulation_id ?? "");
  const rawName =
    entry?.name ??
    entry?.simulation_name ??
    entry?.title ??
    entry?.label ??
    "";
  const name = String(rawName).trim() || "Untitled simulation";
  const rawDate = entry?.created_at
    ? new Date(entry.created_at)
    : entry?.createdAt
      ? new Date(entry.createdAt)
      : parseFallbackDate(id);
  const date = rawDate && !Number.isNaN(rawDate.getTime()) ? rawDate : null;
  return { id, name, date, prosumersCount: extractProsumersCount(entry) };
}

const pickPeriod = data =>
  data?.periods?.find(item => item.id === "annual") ?? data?.periods?.[0] ?? null;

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
  if (key === "prosumers") return item.summary?.prosumersCount ?? item.prosumersCount ?? null;
  if (key === "experiments") {
    return item.summary?.status === "ready" ? item.summary.experiments.length : null;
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

/* ------------------------------------------------------------------ */
/* Subcomponents                                                       */
/* ------------------------------------------------------------------ */
function SimulationCard({ item, selected, isCompared, onSelect, onToggleCompare, onOpen }) {
  const { summary } = item;
  const headline = summary?.headline;
  const loading = !summary || summary.status === "loading";
  const prosumersCount = summary?.prosumersCount ?? item.prosumersCount;

  return (
    <article
      role="radio"
      tabIndex={0}
      aria-checked={selected}
      className={`sim-card${selected ? " is-selected" : ""}`}
      onClick={() => onSelect(item.id)}
      onDoubleClick={() => onOpen(item.id)}
      onKeyDown={event => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          onSelect(item.id);
        }
      }}
    >
      <div className="sim-card-top">
        <div className="sim-card-header-row">
          <strong className="sim-card-title">{item.name}</strong>

          <label
            className={`sim-compare-check${isCompared ? " is-checked" : ""}`}
            onClick={event => event.stopPropagation()}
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
            <span>{isCompared ? "Comparing" : "Compare"}</span>
          </label>
        </div>

        <div className="sim-card-meta">
          <span>
            <Calendar size={12} aria-hidden="true" />
            {item.date ? formatDateTime(item.date) : "Date unavailable"}
          </span>
          {prosumersCount != null && (
            <span>
              <Users size={12} aria-hidden="true" />
              {prosumersCount} prosumer{prosumersCount === 1 ? "" : "s"}
            </span>
          )}
        </div>
      </div>

      {loading ? (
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
        <div className="sim-card-footer-empty">No KPI summary available</div>
      ) : (
        <div className="sim-card-kpis">
          <div className="sim-kpi">
            <span>Total saved</span>
            <strong>{headline.totalSaved != null ? euro(headline.totalSaved) : "—"}</strong>
          </div>
          <div className="sim-kpi">
            <span>Self-sufficiency</span>
            <strong>
              {headline.selfSufficiency != null ? percent(headline.selfSufficiency) : "—"}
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
  const wrapperRef = useRef(null);
  const [hover, setHover] = useState(null);

  const W = 760;
  const H = 420;
  const margin = { left: 78, right: 28, top: 24, bottom: 58 };
  const plotW = W - margin.left - margin.right;
  const plotH = H - margin.top - margin.bottom;

  const points = items
    .map(item => ({
      item,
      x: metricValue(item, xKey),
      y: metricValue(item, yKey),
    }))
    .filter(point => point.x !== null && point.y !== null);

  const missing = items.length - points.length;

  const xAxis = xKey === "date"
    ? (() => {
        const vals = points.map(p => p.x);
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
      })()
    : buildNiceAxis(points.map(p => p.x), 5);

  const yAxis = yKey === "date"
    ? (() => {
        const vals = points.map(p => p.y);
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
      })()
    : buildNiceAxis(points.map(p => p.y), 5);

  const sx = value => margin.left + ((value - xAxis.min) / (xAxis.max - xAxis.min)) * plotW;
  const sy = value => margin.top + plotH - ((value - yAxis.min) / (yAxis.max - yAxis.min)) * plotH;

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

  const options = Object.entries(METRICS);
  const activePoint = hover?.point ?? points.find(p => p.item.id === selectedId) ?? null;

  return (
    <div className="wizard-card sim-chart-card">
      <div className="sim-chart-top">
        <div className="sim-chart-controls">
          <label className="wizard-field">
            <span>Horizontal axis (X)</span>
            <select
              className="sim-select"
              value={xKey}
              onChange={event => onAxisChange("x", event.target.value)}
            >
              {options.map(([key, metric]) => (
                <option key={key} value={key}>{metric.label}</option>
              ))}
            </select>
          </label>

          <button
            type="button"
            className="button-secondary sim-swap-button"
            onClick={onSwapAxes}
            title="Swap X and Y axes"
            aria-label="Swap X and Y axes"
          >
            <ArrowLeftRight size={15} />
          </button>

          <label className="wizard-field">
            <span>Vertical axis (Y)</span>
            <select
              className="sim-select"
              value={yKey}
              onChange={event => onAxisChange("y", event.target.value)}
            >
              {options.map(([key, metric]) => (
                <option key={key} value={key}>{metric.label}</option>
              ))}
            </select>
          </label>
        </div>

        <div className="sim-chart-legend" aria-hidden="true">
          <span>
            <i className="is-default" />
            Simulation
          </span>
          <span>
            <i className="is-selected" />
            Selected
          </span>
          <span>
            <i className="is-compared" />
            Comparing
          </span>
        </div>
      </div>

      <div className="sim-chart" ref={wrapperRef} onMouseLeave={() => setHover(null)}>
        {points.length === 0 ? (
          <p className="table-note">No simulation has data for these two metrics yet.</p>
        ) : (
          <svg
            viewBox={`0 0 ${W} ${H}`}
            role="img"
            aria-label={`${METRICS[yKey].label} against ${METRICS[xKey].label} for each simulation`}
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

            {xAxis.ticks.map(tick => (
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

            {yAxis.ticks.map(tick => (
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
                <line
                  x1={margin.left}
                  x2={sx(activePoint.x)}
                  y1={sy(activePoint.y)}
                  y2={sy(activePoint.y)}
                />
                <line
                  x1={sx(activePoint.x)}
                  x2={sx(activePoint.x)}
                  y1={sy(activePoint.y)}
                  y2={margin.top + plotH}
                />
              </g>
            )}

            {[...points]
              .sort((a, b) => Number(a.item.id === selectedId) - Number(b.item.id === selectedId))
              .map(point => {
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
                    onMouseEnter={event => showTooltip(event, point)}
                    onMouseMove={event => showTooltip(event, point)}
                    onFocus={() => setHover(null)}
                    onClick={() => onSelect(point.item.id)}
                    onDoubleClick={() => onOpen(point.item.id)}
                    onKeyDown={event => {
                      if (event.key === "Enter" || event.key === " ") {
                        event.preventDefault();
                        onSelect(point.item.id);
                      }
                    }}
                  >
                    {(selected || isHovered) && (
                      <circle cx={cx} cy={cy} r={16} className="sim-dot-halo" />
                    )}
                    {isCompared && !selected && (
                      <circle cx={cx} cy={cy} r={11.5} className="sim-dot-compare-ring" />
                    )}
                    <circle
                      cx={cx}
                      cy={cy}
                      r={selected || isHovered ? 8.5 : 7}
                      filter="url(#simDotShadow)"
                    />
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
            <small>Click to inspect · double-click for full results</small>
          </div>
        )}
      </div>

      <p className="table-note">
        Each point represents a simulation (baseline experiment, annual period).
        {missing > 0 &&
          ` ${missing} simulation${missing === 1 ? "" : "s"} without data for these metrics ${missing === 1 ? "is" : "are"} hidden.`}
        {" "}Click a point to inspect its summary on the right.
      </p>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Main Page                                                           */
/* ------------------------------------------------------------------ */
export default function SimulationsResultsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();

  const [rawSimulations, setRawSimulations] = useState([]);
  const [selectedSimulation, setSelectedSimulation] = useState(searchParams.get("simulation") || "");
  const [comparedIds, setComparedIds] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [summaries, setSummaries] = useState({});

  const [query, setQuery] = useState("");
  const [view, setView] = useState("cards");
  const [sort, setSort] = useState({ key: "date", dir: "desc" });
  const [axes, setAxes] = useState({ x: "totalSaved", y: "selfSufficiency" });

  // 1. Fetch list of simulations ({ id, name, created_at })
  useEffect(() => {
    let active = true;
    const fetchSimulations = async () => {
      try {
        const data = await api.getSimulations();
        if (!active) return;
        const list = Array.isArray(data)
          ? data
          : Array.isArray(data?.items)
            ? data.items
            : (data?.simulations ?? []);
        const normalized = list.map(normalizeSimulation).filter(s => s.id);
        setRawSimulations(normalized);
        setSelectedSimulation(current =>
          normalized.some(s => s.id === current) ? current : (normalized[0]?.id || "")
        );
      } catch (err) {
        if (active) setError(err.message);
      } finally {
        if (active) setLoading(false);
      }
    };
    fetchSimulations();
    return () => { active = false; };
  }, []);

  // 2. Fetch headline KPIs & prosumers count of every simulation
  useEffect(() => {
    if (!rawSimulations.length) return;
    let active = true;

    setSummaries(
      Object.fromEntries(
        rawSimulations.map(sim => [
          sim.id,
          {
            status: "loading",
            experiments: [],
            headline: null,
            prosumersCount: sim.prosumersCount ?? null,
          },
        ])
      )
    );

    const loadOne = async sim => {
      let experiments = [];
      let headline = null;
      let periodLabel = null;
      let referenceName = null;
      let prosumersCount = sim.prosumersCount ?? null;

      try {
        const experimentData = await api.getExperiments(sim.id);
        experiments = Array.isArray(experimentData)
          ? experimentData
          : (experimentData?.experiments ?? []);

        if (prosumersCount == null) {
          prosumersCount = extractProsumersCount(experimentData);
        }

        if (experiments.length) {
          const first = experiments[0];
          referenceName =
            first.name ??
            first.experiment_name ??
            first.title ??
            first.label ??
            "Baseline";

          if (prosumersCount == null) {
            prosumersCount = extractProsumersCount(first);
          }

          try {
            const kpiData = await api.getCommunityKpis(sim.id, first.id);
            const period = pickPeriod(kpiData);
            headline = headlineFrom(period?.kpis);
            periodLabel = period?.label ?? period?.id ?? null;

            if (prosumersCount == null) {
              prosumersCount =
                extractProsumersCount(kpiData) ?? extractProsumersCount(period);
            }
          } catch {
            // Keep simulation listed even without KPIs
          }

          if (prosumersCount == null) {
            const prosumerFetchers = [
              () => api.getProsumerKpis?.(sim.id, first.id),
              () => api.getProsumersKpis?.(sim.id, first.id),
              () => api.getProsumers?.(sim.id, first.id),
              () => api.getProsumers?.(sim.id),
              () => api.getSimulation?.(sim.id),
            ];
            for (const run of prosumerFetchers) {
              if (prosumersCount != null) break;
              try {
                const res = await run();
                if (res !== undefined) {
                  prosumersCount = extractProsumersCount(res);
                }
              } catch {
                // Try next available endpoint
              }
            }
          }
        }

        if (active) {
          setSummaries(current => ({
            ...current,
            [sim.id]: {
              status: "ready",
              experiments,
              headline,
              periodLabel,
              referenceName,
              prosumersCount,
            },
          }));
        }
      } catch {
        if (active) {
          setSummaries(current => ({
            ...current,
            [sim.id]: {
              status: "error",
              experiments: [],
              headline: null,
              prosumersCount,
            },
          }));
        }
      }
    };

    runPool(rawSimulations, 4, loadOne);
    return () => { active = false; };
  }, [rawSimulations]);

  const items = useMemo(
    () => rawSimulations.map(sim => ({ ...sim, summary: summaries[sim.id] })),
    [rawSimulations, summaries]
  );

  const visibleItems = useMemo(() => {
    const text = query.trim().toLowerCase();
    const filtered = text
      ? items.filter(item => item.name.toLowerCase().includes(text))
      : items;

    return [...filtered].sort((a, b) => {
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

  const selectedItem = items.find(item => item.id === selectedSimulation);
  const selectedSummary = selectedItem?.summary;
  const loadedCount = Object.values(summaries).filter(s => s.status !== "loading").length;

  const toggleSelectedSimulation = id => {
    const nextId = selectedSimulation === id ? "" : id;
    setSelectedSimulation(nextId);
    setSearchParams(
      params => {
        const nextParams = new URLSearchParams(params);
        if (nextId) nextParams.set("simulation", nextId);
        else nextParams.delete("simulation");
        return nextParams;
      },
      { replace: true }
    );
  };

  const openSimulation = id => navigate(`/results/community?simulation=${encodeURIComponent(id)}`);

  const toggleCompare = id => {
    setComparedIds(current =>
      current.includes(id) ? current.filter(item => item !== id) : [...current, id]
    );
  };

  const goToComparePage = () => {
    const params = new URLSearchParams();
    if (comparedIds.length > 0) {
      params.set("simulations", comparedIds.join(","));
    }
    navigate(`/results/compare-simulations?${params.toString()}`);
  };

  return (
    <main className="page-width results-page simulations-results-page">
      <header className="results-heading">
        <div className="results-title-block">
          <p className="eyebrow">Results</p>
          <h1>Simulation results</h1>
          <p>
            Select a simulation to inspect its key indicators, open detailed results, or compare multiple runs.
          </p>
        </div>

        <div className="results-actions">
          {comparedIds.length >= 2 && (
            <button type="button" className="button-primary sim-header-cta" onClick={goToComparePage}>
              <GitCompareArrows size={15} />
              Compare simulations ({comparedIds.length})
            </button>
          )}
          <Link className="button-secondary sim-header-cta" to="/configure/data">
            <Plus size={15} />
            New simulation
          </Link>
        </div>
      </header>

      {loading && (
        <div className="sim-layout" aria-busy="true" aria-label="Loading simulations">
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
          Error loading simulations: {error}
        </p>
      )}

      {!loading && !error && items.length === 0 && (
        <section className="wizard-card sim-empty">
          <div className="sim-empty-icon" aria-hidden="true">
            <BarChart3 size={24} />
          </div>
          <h2>No simulations available yet</h2>
          <p className="card-description">
            Configure and run your first energy community simulation to explore its results here.
          </p>
          <Link className="button-primary sim-header-cta" to="/configure/data">
            <Plus size={15} />
            Configure first simulation
          </Link>
        </section>
      )}

      {!loading && !error && items.length > 0 && (
        <div className={`sim-layout${selectedItem ? "" : " sim-layout-no-selection"}`}>
          {/* LEFT COLUMN: Cards or Scatter Chart */}
          <section className="sim-browser">
            <div className="sim-toolbar">
              <div className="wizard-input-wrap sim-search">
                <Search size={15} className="sim-search-icon" aria-hidden="true" />
                <input
                  type="text"
                  value={query}
                  onChange={event => setQuery(event.target.value)}
                  placeholder="Search simulations by name..."
                  aria-label="Search simulations"
                />
                {query && (
                  <button
                    type="button"
                    className="sim-search-clear"
                    onClick={() => setQuery("")}
                    aria-label="Clear search"
                  >
                    <X size={14} />
                  </button>
                )}
              </div>

              {view === "cards" && (
                <select
                  className="sim-select sim-sort-select"
                  value={`${sort.key}:${sort.dir}`}
                  aria-label="Sort simulations"
                  onChange={event => {
                    const [key, dir] = event.target.value.split(":");
                    setSort({ key, dir });
                  }}
                >
                  {SORT_OPTIONS.map(option => (
                    <option key={option.value} value={option.value}>{option.label}</option>
                  ))}
                </select>
              )}

              <div className="sim-view-toggle" role="group" aria-label="Display mode">
                <button
                  type="button"
                  className={view === "cards" ? "is-active" : ""}
                  aria-pressed={view === "cards"}
                  onClick={() => setView("cards")}
                >
                  <LayoutGrid size={14} />
                  <span>Cards</span>
                </button>
                <button
                  type="button"
                  className={view === "chart" ? "is-active" : ""}
                  aria-pressed={view === "chart"}
                  onClick={() => setView("chart")}
                >
                  <BarChart3 size={14} />
                  <span>Chart</span>
                </button>
              </div>
            </div>

            <div className="sim-subbar">
              <p className="sim-count">
                {visibleItems.length === items.length
                  ? `${items.length} simulation${items.length === 1 ? "" : "s"}`
                  : `${visibleItems.length} of ${items.length} simulations`}
                {loadedCount < items.length && ` · loading indicators (${loadedCount}/${items.length})`}
              </p>
            </div>

            {visibleItems.length === 0 ? (
              <div className="wizard-card sim-no-matches">
                <p>No simulation matches “{query}”.</p>
                <button type="button" className="button-secondary" onClick={() => setQuery("")}>
                  Reset filter
                </button>
              </div>
            ) : view === "cards" ? (
              <div className="sim-list" role="radiogroup" aria-label="Available simulations">
                {visibleItems.map(item => (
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
                onAxisChange={(axis, key) => setAxes(current => ({ ...current, [axis]: key }))}
                onSwapAxes={() => setAxes(current => ({ x: current.y, y: current.x }))}
                onSelect={toggleSelectedSimulation}
                onOpen={openSimulation}
              />
            )}
          </section>

          {/* RIGHT COLUMN: Summary Preview Panel */}
          {selectedItem && (
            <aside className="wizard-card sim-preview" aria-live="polite">
              <div className="sim-preview-header">
                <div>
                  <p className="eyebrow">Selected simulation</p>
                  <h2 className="sim-preview-title">{selectedItem.name}</h2>
                </div>

                <button
                  type="button"
                  className="sim-preview-close"
                  onClick={() => toggleSelectedSimulation(selectedItem.id)}
                  title="Close preview"
                  aria-label="Close preview"
                >
                  <X size={16} />
                </button>
              </div>

              <div className="sim-preview-meta">
                <span>
                  <Calendar size={13} aria-hidden="true" />
                  {selectedItem.date ? formatDateTime(selectedItem.date) : "Date unavailable"}
                </span>
                {selectedSummary?.status === "ready" && (
                  <span>
                    <Layers size={13} aria-hidden="true" />
                    {selectedSummary.experiments.length} experiment
                    {selectedSummary.experiments.length === 1 ? "" : "s"}
                  </span>
                )}
              </div>

              {(!selectedSummary || selectedSummary.status === "loading") && (
                <p className="table-note">Loading key indicators...</p>
              )}

              {selectedSummary?.status === "error" && (
                <p className="field-error">The results of this simulation could not be loaded.</p>
              )}

              {selectedSummary?.status === "ready" && selectedSummary.headline && (
                <div className="sim-preview-block">
                  <span className="sim-preview-section-label">
                    Key indicators · {selectedSummary.referenceName}
                    {selectedSummary.periodLabel ? ` (${selectedSummary.periodLabel})` : ""}
                  </span>

                  <div className="sim-preview-kpis">
                    <div className="sim-preview-tile">
                      <span>Total saved</span>
                      <strong>
                        {selectedSummary.headline.totalSaved != null
                          ? euro(selectedSummary.headline.totalSaved)
                          : "—"}
                      </strong>
                    </div>

                    <div className="sim-preview-tile">
                      <span>Self-sufficiency</span>
                      <strong>
                        {selectedSummary.headline.selfSufficiency != null
                          ? percent(selectedSummary.headline.selfSufficiency)
                          : "—"}
                      </strong>
                    </div>

                    <div className="sim-preview-tile">
                      <span>Fairness index</span>
                      <strong>
                        {selectedSummary.headline.fairness != null
                          ? selectedSummary.headline.fairness.toFixed(3)
                          : "—"}
                      </strong>
                    </div>

                    <div className="sim-preview-tile">
                      <span>Avoided emissions</span>
                      <strong>
                        {selectedSummary.headline.avoidedEmissions != null
                          ? `${Math.round(selectedSummary.headline.avoidedEmissions).toLocaleString("en-GB")} kg`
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
                  View detailed results
                  <ArrowRight size={15} />
                </Link>

                <button
                  type="button"
                  className={`button-secondary${comparedIds.includes(selectedItem.id) ? " is-compared-btn" : ""}`}
                  onClick={() => toggleCompare(selectedItem.id)}
                >
                  {comparedIds.includes(selectedItem.id) ? (
                    <>
                      <Check size={15} />
                      Added to comparison
                    </>
                  ) : (
                    <>
                      <Plus size={15} />
                      Add to comparison
                    </>
                  )}
                </button>
              </div>
            </aside>
          )}
        </div>
      )}
    </main>
  );
}