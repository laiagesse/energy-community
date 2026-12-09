import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { ArrowLeftRight, ArrowRight, BarChart3, Check, LayoutGrid } from "lucide-react";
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
  avoidedEmissions: { label: "Avoided emissions", format: v => `${Math.round(v).toLocaleString("en-GB")} kg`, defaultDir: "desc" },
  emissionsReduction: { label: "Emissions reduction", format: percent, defaultDir: "desc" },
  payback: { label: "Payback time", format: v => `${Number(v).toFixed(1)} yr`, defaultDir: "asc" },
  totalInvested: { label: "Total invested", format: euro, defaultDir: "asc" },
  totalFinalBill: { label: "Final electricity bill", format: euro, defaultDir: "asc" },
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

function normalizeSimulation(entry) {
  if (typeof entry === "string") {
    return { id: entry, name: entry, date: parseFallbackDate(entry) };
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
  return { id, name, date };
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

function niceTicks(min, max, count = 5) {
  return Array.from({ length: count + 1 }, (_, i) => min + ((max - min) * i) / count);
}

/* ------------------------------------------------------------------ */
/* Subcomponents                                                       */
/* ------------------------------------------------------------------ */
function SimulationCard({ item, selected, isCompared, onSelect, onToggleCompare, onOpen }) {
  const { summary } = item;
  const headline = summary?.headline;
  const loading = !summary || summary.status === "loading";

  return (
    <div
      role="radio"
      tabIndex={0}
      aria-checked={selected}
      className={`radio-card sim-card${selected ? " selected" : ""}`}
      onClick={() => onSelect(item.id)}
      onDoubleClick={() => onOpen(item.id)}
      onKeyDown={event => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          onSelect(item.id);
        }
      }}
    >
      <div className="sim-card-header-row">
        <div className="sim-card-top">
          <strong>{item.name}</strong>
        </div>

        <label
          className={`sim-compare-check${isCompared ? " is-checked" : ""}`}
          onClick={event => event.stopPropagation()}
        >
          <input
            type="checkbox"
            checked={isCompared}
            onChange={() => onToggleCompare(item.id)}
          />
          <span>{isCompared ? "Selected" : "Compare"}</span>
        </label>
      </div>

      <span className="sim-card-meta">
        {item.date ? formatDateTime(item.date) : "Date not available"}
        {summary?.status === "ready"
          ? ` · ${summary.experiments.length} experiment${summary.experiments.length === 1 ? "" : "s"}`
          : ""}
      </span>

      {loading ? (
        <span className="sim-card-muted">Loading results...</span>
      ) : !headline ? (
        <span className="sim-card-muted">Results unavailable</span>
      ) : (
        <div className="sim-card-kpis">
          <div className="sim-kpi">
            <span>Total saved</span>
            <strong>{headline.totalSaved != null ? euro(headline.totalSaved) : "—"}</strong>
          </div>
          <div className="sim-kpi">
            <span>Self-sufficiency</span>
            <strong>{headline.selfSufficiency != null ? percent(headline.selfSufficiency) : "—"}</strong>
          </div>
        </div>
      )}
    </div>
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

  const W = 740;
  const H = 400;
  const margin = { left: 74, right: 24, top: 20, bottom: 54 };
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

  const domain = values => {
    if (!values.length) return [0, 1];
    let min = Math.min(...values);
    let max = Math.max(...values);
    if (min === max) {
      min -= 1;
      max += 1;
    }
    const pad = (max - min) * 0.12;
    return [min - pad, max + pad];
  };

  const [x0, x1] = domain(points.map(point => point.x));
  const [y0, y1] = domain(points.map(point => point.y));
  const sx = value => margin.left + ((value - x0) / (x1 - x0)) * plotW;
  const sy = value => margin.top + plotH - ((value - y0) / (y1 - y0)) * plotH;

  const showTooltip = (event, point) => {
    const box = wrapperRef.current.getBoundingClientRect();
    setHover({
      point,
      left: event.clientX - box.left,
      top: event.clientY - box.top,
    });
  };

  const options = Object.entries(METRICS);

  return (
    <div className="wizard-card sim-chart-card">
      <div className="sim-chart-controls">
        <label className="wizard-field">
          <span>Horizontal axis (X)</span>
          <div className="results-actions">
            <select value={xKey} onChange={event => onAxisChange("x", event.target.value)}>
              {options.map(([key, metric]) => (
                <option key={key} value={key}>{metric.label}</option>
              ))}
            </select>
          </div>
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
          <div className="results-actions">
            <select value={yKey} onChange={event => onAxisChange("y", event.target.value)}>
              {options.map(([key, metric]) => (
                <option key={key} value={key}>{metric.label}</option>
              ))}
            </select>
          </div>
        </label>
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
            <rect x={margin.left} y={margin.top} width={plotW} height={plotH} rx="6" className="sim-plot-bg" />

            {niceTicks(x0, x1).map(tick => (
              <g key={`x-${tick}`}>
                <line x1={sx(tick)} x2={sx(tick)} y1={margin.top} y2={margin.top + plotH} className="sim-grid" />
                <text x={sx(tick)} y={H - margin.bottom + 18} textAnchor="middle" className="sim-axis-text">
                  {METRICS[xKey].format(tick)}
                </text>
              </g>
            ))}

            {niceTicks(y0, y1).map(tick => (
              <g key={`y-${tick}`}>
                <line x1={margin.left} x2={margin.left + plotW} y1={sy(tick)} y2={sy(tick)} className="sim-grid" />
                <text x={margin.left - 8} y={sy(tick) + 4} textAnchor="end" className="sim-axis-text">
                  {METRICS[yKey].format(tick)}
                </text>
              </g>
            ))}

            <text x={margin.left + plotW / 2} y={H - 8} textAnchor="middle" className="sim-axis-title">
              {METRICS[xKey].label}
            </text>
            <text
              transform={`translate(16 ${margin.top + plotH / 2}) rotate(-90)`}
              textAnchor="middle"
              className="sim-axis-title"
            >
              {METRICS[yKey].label}
            </text>

            {[...points]
              .sort((a, b) => Number(a.item.id === selectedId) - Number(b.item.id === selectedId))
              .map(point => {
                const selected = point.item.id === selectedId;
                const isCompared = comparedIds.includes(point.item.id);
                return (
                  <g
                    key={point.item.id}
                    className={`sim-dot${selected ? " is-selected" : ""}${isCompared ? " is-compared" : ""}`}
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
                    <circle cx={sx(point.x)} cy={sy(point.y)} r={selected ? 10 : 7.5} />
                    {(selected || points.length <= 10) && (
                      <text x={sx(point.x) + 13} y={sy(point.y) + 4} className="sim-dot-label">
                        {point.item.name}
                      </text>
                    )}
                  </g>
                );
              })}
          </svg>
        )}

        {hover && (
          <div className="sim-tooltip" style={{ left: hover.left, top: hover.top }}>
            <strong>{hover.point.item.name}</strong>
            <span>{METRICS[xKey].label}: {METRICS[xKey].format(hover.point.x)}</span>
            <span>{METRICS[yKey].label}: {METRICS[yKey].format(hover.point.y)}</span>
            <small>Click to inspect · double-click to open full results</small>
          </div>
        )}
      </div>

      <p className="table-note">
        Each point is a simulation (baseline experiment, annual period).
        {missing > 0 && ` ${missing} simulation${missing === 1 ? "" : "s"} without data for these metrics ${missing === 1 ? "is" : "are"} not shown.`}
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

  // 2. Fetch headline KPIs of every simulation (first experiment, annual period)
  useEffect(() => {
    if (!rawSimulations.length) return;
    let active = true;

    setSummaries(
      Object.fromEntries(
        rawSimulations.map(sim => [sim.id, { status: "loading", experiments: [], headline: null }])
      )
    );

    const loadOne = async sim => {
      let experiments = [];
      let headline = null;
      let periodLabel = null;
      let referenceName = null;

      try {
        const experimentData = await api.getExperiments(sim.id);
        experiments = Array.isArray(experimentData)
          ? experimentData
          : (experimentData?.experiments ?? []);

        if (experiments.length) {
          const first = experiments[0];
          referenceName =
            first.name ??
            first.experiment_name ??
            first.title ??
            first.label ??
            "Baseline";
          try {
            const kpiData = await api.getCommunityKpis(sim.id, first.id);
            const period = pickPeriod(kpiData);
            headline = headlineFrom(period?.kpis);
            periodLabel = period?.label ?? period?.id ?? null;
          } catch {
            // Keep simulation listed even without KPIs
          }
        }
        if (active) {
          setSummaries(current => ({
            ...current,
            [sim.id]: { status: "ready", experiments, headline, periodLabel, referenceName },
          }));
        }
      } catch {
        if (active) {
          setSummaries(current => ({
            ...current,
            [sim.id]: { status: "error", experiments: [], headline: null },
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
    setSearchParams(params => {
      const nextParams = new URLSearchParams(params);
      if (nextId) nextParams.set("simulation", nextId);
      else nextParams.delete("simulation");
      return nextParams;
    }, { replace: true });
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
          <p>Select a simulation to inspect its key indicators, open full results, or compare multiple runs.</p>
        </div>

        <div className="results-actions">
          {comparedIds.length >= 2 && (
            <button type="button" className="button-primary" onClick={goToComparePage}>
              Compare simulations ({comparedIds.length})
            </button>
          )}
          <Link className="button-secondary" to="/configure/data" style={{ textDecoration: "none" }}>
            + New simulation
          </Link>
        </div>
      </header>

      {loading && <p className="results-status">Loading simulations...</p>}
      {error && <p className="results-error" role="alert">Error: {error}</p>}

      {!loading && !error && items.length === 0 && (
        <section className="wizard-card sim-empty">
          <h2>No simulations available</h2>
          <p className="card-description">Run a simulation first and its results will appear here.</p>
        </section>
      )}

      {!loading && !error && items.length > 0 && (
        <div className={`sim-layout${selectedItem ? "" : " sim-layout-no-selection"}`}>
          {/* LEFT COLUMN: Cards or Scatter Chart */}
          <section className="sim-browser">
            <div className="sim-toolbar">
              <div className="wizard-input-wrap sim-search">
                <input
                  type="search"
                  value={query}
                  onChange={event => setQuery(event.target.value)}
                  placeholder="Search simulations by name..."
                  aria-label="Search simulations"
                />
              </div>

              {view === "cards" && (
                <div className="results-actions">
                  <select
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
                </div>
              )}

              <div className="sim-view-toggle" role="group" aria-label="Display mode">
                <button
                  type="button"
                  className={view === "cards" ? "is-active" : ""}
                  aria-pressed={view === "cards"}
                  onClick={() => setView("cards")}
                >
                  <LayoutGrid size={14} style={{ marginRight: "0.35rem", verticalAlign: "-2px" }} />
                  Cards
                </button>
                <button
                  type="button"
                  className={view === "chart" ? "is-active" : ""}
                  aria-pressed={view === "chart"}
                  onClick={() => setView("chart")}
                >
                  <BarChart3 size={14} style={{ marginRight: "0.35rem", verticalAlign: "-2px" }} />
                  Chart
                </button>
              </div>
            </div>

            <div className="sim-subbar">
              <p className="sim-count" style={{ margin: 0 }}>
                {visibleItems.length === items.length
                  ? `${items.length} simulation${items.length === 1 ? "" : "s"}`
                  : `${visibleItems.length} of ${items.length} simulations`}
                {loadedCount < items.length && ` · loading results ${loadedCount}/${items.length}`}
              </p>
            </div>

            {visibleItems.length === 0 ? (
              <p className="table-note">No simulation matches “{query}”.</p>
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
              <>
                <p className="eyebrow">Selected simulation</p>
                <h2 className="sim-preview-title">{selectedItem.name}</h2>
                <p className="card-description">
                  {selectedItem.date ? `Executed on ${formatDateTime(selectedItem.date)}` : "Date not available"}
                  {selectedSummary?.status === "ready"
                    ? ` · ${selectedSummary.experiments.length} experiment${selectedSummary.experiments.length === 1 ? "" : "s"}`
                    : ""}
                </p>

                {(!selectedSummary || selectedSummary.status === "loading") && (
                  <p className="table-note">Loading summary...</p>
                )}

                {selectedSummary?.status === "error" && (
                  <p className="field-error">The results of this simulation could not be loaded.</p>
                )}

                {selectedSummary?.status === "ready" && selectedSummary.headline && (
                  <>
                    <div className="sim-preview-block">
                      <span className="field-help">
                        Key indicators · {selectedSummary.referenceName}
                        {selectedSummary.periodLabel ? ` (${selectedSummary.periodLabel})` : ""}
                      </span>

                      <div className="sim-preview-kpis">
                        <div className="sim-kpi">
                          <span>Total saved</span>
                          <strong>
                            {selectedSummary.headline.totalSaved != null
                              ? euro(selectedSummary.headline.totalSaved)
                              : "—"}
                          </strong>
                        </div>

                        <div className="sim-kpi">
                          <span>Self-sufficiency</span>
                          <strong>
                            {selectedSummary.headline.selfSufficiency != null
                              ? percent(selectedSummary.headline.selfSufficiency)
                              : "—"}
                          </strong>
                        </div>

                        <div className="sim-kpi">
                          <span>Fairness index</span>
                          <strong>
                            {selectedSummary.headline.fairness != null
                              ? selectedSummary.headline.fairness.toFixed(3)
                              : "—"}
                          </strong>
                        </div>

                        <div className="sim-kpi">
                          <span>Avoided emissions</span>
                          <strong>
                            {selectedSummary.headline.avoidedEmissions != null
                              ? `${Math.round(selectedSummary.headline.avoidedEmissions).toLocaleString("en-GB")} kg`
                              : "—"}
                          </strong>
                        </div>
                      </div>
                    </div>

                    <div className="sim-preview-secondary">
                      <div>
                        <span>Grid dependency</span>
                        <strong>
                          {selectedSummary.headline.gridDependency != null
                            ? percent(selectedSummary.headline.gridDependency)
                            : "—"}
                        </strong>
                      </div>
                      <div>
                        <span>Payback time</span>
                        <strong>
                          {selectedSummary.headline.payback != null
                            ? `${selectedSummary.headline.payback.toFixed(1)} years`
                            : "—"}
                        </strong>
                      </div>
                    </div>
                  </>
                )}

                <div className="sim-actions">
                  <Link
                    className="button-primary"
                    to={`/results/community?simulation=${encodeURIComponent(selectedItem.id)}`}
                    style={{ textDecoration: "none" }}
                  >
                    View detailed results
                    <ArrowRight size={15} />
                  </Link>

                  <button
                    type="button"
                    className="button-secondary"
                    onClick={() => toggleCompare(selectedItem.id)}
                  >
                    {comparedIds.includes(selectedItem.id)
                      ? "✓ Added to comparison"
                      : "+ Add to comparison"}
                  </button>
                </div>
              </>
            </aside>
          )}
        </div>
      )}
    </main>
  );
}