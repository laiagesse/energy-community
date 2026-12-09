import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { api } from "../api/api";
import { communityKpiSections, defaultSelectedIndicators } from "../data/communityKpiConfig";

const SCENARIO_MARKERS = ["●", "■", "◆", "▲", "★", "⬟", "✦", "✚"];
const SCENARIO_COLORS = ["#3e7b48", "#b89b62", "#8b744b", "#3d5e80", "#8a7799", "#b65d4a", "#39858a", "#7c8541"];

function scenarioPresentation(index) {
  return {
    slotId: `sim-slot-${index + 1}`,
    marker: SCENARIO_MARKERS[index % SCENARIO_MARKERS.length],
    color: SCENARIO_COLORS[index % SCENARIO_COLORS.length],
  };
}

function normalizeSimulation(entry) {
  if (typeof entry === "string") {
    return { id: entry, name: entry, created_at: null };
  }
  const id = entry?.id ?? entry?.simulation_id ?? "";
  return {
    id,
    name: String(
      entry?.name ?? entry?.simulation_name ?? entry?.title ?? entry?.label ?? ""
    ).trim() || id,
    created_at: entry?.created_at ?? null,
  };
}

function formatKpiValue(value, format) {
  if (value === null || value === undefined || value === "") return "No data";
  const number = Number(value);
  if (!Number.isFinite(number)) return "No data";

  switch (format) {
    case "percentage":
      return `${new Intl.NumberFormat("en-GB", {
        minimumFractionDigits: 1,
        maximumFractionDigits: 1,
      }).format(number * 100)}%`;

    case "pp":
      return `${new Intl.NumberFormat("en-GB", {
        minimumFractionDigits: 1,
        maximumFractionDigits: 1,
      }).format(number * 100)} pp`;

    case "currency":
      return new Intl.NumberFormat("en-GB", {
        style: "currency",
        currency: "EUR",
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      }).format(number);

    case "energy":
      return `${new Intl.NumberFormat("en-GB", {
        minimumFractionDigits: 1,
        maximumFractionDigits: 1,
      }).format(number)} kWh`;

    case "emissions":
      return `${new Intl.NumberFormat("en-GB", {
        minimumFractionDigits: 1,
        maximumFractionDigits: 1,
      }).format(number)} kg CO₂ eq`;

    case "years":
      return `${new Intl.NumberFormat("en-GB", {
        minimumFractionDigits: 1,
        maximumFractionDigits: 1,
      }).format(number)} years`;

    case "months":
      return `${new Intl.NumberFormat("en-GB", {
        minimumFractionDigits: 1,
        maximumFractionDigits: 1,
      }).format(number)} months`;

    case "households":
      return `${new Intl.NumberFormat("en-GB", {
        minimumFractionDigits: 1,
        maximumFractionDigits: 1,
      }).format(number)} households`;

    case "index":
      return new Intl.NumberFormat("en-GB", {
        minimumFractionDigits: 3,
        maximumFractionDigits: 3,
      }).format(number);

    default:
      return new Intl.NumberFormat("en-GB", {
        minimumFractionDigits: 0,
        maximumFractionDigits: 3,
      }).format(number);
  }
}

function getIndicatorValue(indicator, kpiData, period) {
  if (!kpiData?.periods) return null;

  const selectedPeriod = kpiData.periods.find(
    item => item.id.toLowerCase() === period.toLowerCase()
  );

  if (!selectedPeriod?.kpis) return null;

  if (typeof indicator.getValue === "function") {
    return indicator.getValue(selectedPeriod.kpis, period);
  }

  const raw = selectedPeriod.kpis[indicator.id]?.value ?? null;
  if (raw === null || raw === undefined) return null;

  const number = Number(raw);
  if (!Number.isFinite(number)) return null;

  if (indicator.alwaysInMonths) {
    return number / 12;
  }

  if (indicator.monthsWhenSubAnnual && period.toLowerCase() !== "annual") {
    return number / 12;
  }

  return number;
}

function bestSlotIndex(indicator, slots, kpiCache, period) {
  if (indicator.direction === "none") return -1;

  const values = slots
    .map((slot, index) => {
      const cacheKey = `${slot.simulationId}::${slot.experimentId}`;
      const raw = getIndicatorValue(indicator, kpiCache[cacheKey], period);
      if (raw === null || raw === undefined) return null;
      const value = Number(raw);
      return Number.isFinite(value) ? { value, index } : null;
    })
    .filter(Boolean);

  if (values.length < 2) return -1;

  if (indicator.direction === "higher") {
    return values.reduce((best, item) => (item.value > best.value ? item : best)).index;
  }
  if (indicator.direction === "lower") {
    return values.reduce((best, item) => (item.value < best.value ? item : best)).index;
  }
  if (indicator.direction === "closestOne") {
    return values.reduce((best, item) =>
      Math.abs(item.value - 1) < Math.abs(best.value - 1) ? item : best
    ).index;
  }
  return -1;
}

export default function CompareSimulationsPage() {
  const [searchParams, setSearchParams] = useSearchParams();

  const [simulations, setSimulations] = useState([]);
  const [experimentsBySim, setExperimentsBySim] = useState({});
  const [kpiCache, setKpiCache] = useState({});
  const [slots, setSlots] = useState([]);
  const [period, setPeriod] = useState("annual");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const [selected, setSelected] = useState(defaultSelectedIndicators);
  const [applied, setApplied] = useState(defaultSelectedIndicators);
  const [catalogOpen, setCatalogOpen] = useState(false);

  const allIndicators = useMemo(
    () =>
      communityKpiSections.flatMap(section =>
        section.indicators.map(indicator => ({
          ...indicator,
          category: section.title,
          sectionId: section.id,
          color: section.color,
        }))
      ),
    []
  );

  const selectedRows = allIndicators.filter(ind => applied.includes(ind.id));

  // 1. Load all available simulations and initialize comparison slots from URL
  useEffect(() => {
    let active = true;
    const init = async () => {
      try {
        const data = await api.getSimulations();
        if (!active) return;

        const entries = Array.isArray(data)
          ? data
          : Array.isArray(data?.items)
            ? data.items
            : (data?.simulations ?? []);
        const list = entries.map(normalizeSimulation).filter(s => s.id);
        setSimulations(list);

        const fromUrl = (searchParams.get("simulations") || "")
          .split(",")
          .map(s => s.trim())
          .filter(id => list.some(sim => sim.id === id));

        const initialIds =
          fromUrl.length >= 2
            ? fromUrl
            : [
                ...fromUrl,
                ...list.map(s => s.id).filter(id => !fromUrl.includes(id)),
              ].slice(0, Math.min(2, list.length));

        setSlots(
          initialIds.map((simId, index) => ({
            ...scenarioPresentation(index),
            simulationId: simId,
            experimentId: "",
          }))
        );
      } catch (err) {
        if (active) setError(err.message);
      } finally {
        if (active) setLoading(false);
      }
    };
    init();
    return () => { active = false; };
  }, []);

  // Keep URL query param in sync when slots change
  useEffect(() => {
    if (!slots.length) return;
    const ids = slots.map(s => s.simulationId).filter(Boolean);
    setSearchParams({ simulations: ids.join(",") }, { replace: true });
  }, [slots, setSearchParams]);

  // 2. Load experiments for every simulation present in slots
  useEffect(() => {
    const simIds = [...new Set(slots.map(s => s.simulationId).filter(Boolean))];
    const missing = simIds.filter(id => !experimentsBySim[id]);
    if (!missing.length) return;

    let active = true;
    Promise.all(
      missing.map(async simId => {
        try {
          const data = await api.getExperiments(simId);
          return [simId, data.experiments ?? []];
        } catch {
          return [simId, []];
        }
      })
    ).then(entries => {
      if (!active) return;
      const added = Object.fromEntries(entries);
      setExperimentsBySim(prev => ({ ...prev, ...added }));
    });

    return () => { active = false; };
  }, [slots, experimentsBySim]);

  // Assign default experimentId once experiments are loaded for a simulation
  useEffect(() => {
    setSlots(current => {
      let changed = false;
      const updated = current.map(slot => {
        const exps = experimentsBySim[slot.simulationId];
        if (exps?.length && !exps.some(e => e.id === slot.experimentId)) {
          changed = true;
          return { ...slot, experimentId: exps[0].id };
        }
        return slot;
      });
      return changed ? updated : current;
    });
  }, [experimentsBySim]);

  // 3. Load community KPIs for every (simulationId, experimentId) pair
  useEffect(() => {
    const pairs = slots
      .filter(s => s.simulationId && s.experimentId)
      .map(s => ({
        key: `${s.simulationId}::${s.experimentId}`,
        simulationId: s.simulationId,
        experimentId: s.experimentId,
      }))
      .filter(p => !kpiCache[p.key]);

    if (!pairs.length) return;

    let active = true;
    Promise.all(
      pairs.map(async pair => {
        try {
          const data = await api.getCommunityKpis(pair.simulationId, pair.experimentId);
          return [pair.key, data];
        } catch {
          return [pair.key, null];
        }
      })
    ).then(entries => {
      if (!active) return;
      setKpiCache(prev => ({ ...prev, ...Object.fromEntries(entries) }));
    });

    return () => { active = false; };
  }, [slots, kpiCache]);

  const availablePeriods = useMemo(() => {
    const map = new Map();
    slots.forEach(slot => {
      const exps = experimentsBySim[slot.simulationId] ?? [];
      exps.forEach(exp => {
        (exp.available_periods ?? []).forEach(p => {
          if (!map.has(p.id)) map.set(p.id, p);
        });
      });
    });
    return [...map.values()];
  }, [slots, experimentsBySim]);

  useEffect(() => {
    if (!availablePeriods.length) return;
    if (!availablePeriods.some(p => p.id === period)) {
      setPeriod(availablePeriods.find(p => p.id === "annual")?.id ?? availablePeriods[0].id);
    }
  }, [availablePeriods, period]);

  const toggleSectionInCatalog = section => {
    const ids = section.indicators.map(ind => ind.id);
    const allSelected = ids.every(id => selected.includes(id));
    setSelected(current =>
      allSelected
        ? current.filter(id => !ids.includes(id))
        : [...new Set([...current, ...ids])]
    );
  };

  const toggleIndicator = id => {
    setSelected(current =>
      current.includes(id) ? current.filter(item => item !== id) : [...current, id]
    );
  };

  const changeSimulation = (slotId, nextSimId) => {
    const exps = experimentsBySim[nextSimId] ?? [];
    setSlots(current =>
      current.map(slot =>
        slot.slotId === slotId
          ? { ...slot, simulationId: nextSimId, experimentId: exps[0]?.id ?? "" }
          : slot
      )
    );
  };

  const changeExperiment = (slotId, nextExpId) => {
    setSlots(current =>
      current.map(slot =>
        slot.slotId === slotId ? { ...slot, experimentId: nextExpId } : slot
      )
    );
  };

  const removeSlot = slotId => {
    setSlots(current => current.filter(slot => slot.slotId !== slotId));
  };

  const addSlot = () => {
    const nextSim =
      simulations.find(sim => !slots.some(slot => slot.simulationId === sim.id)) ??
      simulations[0];
    if (!nextSim) return;

    setSlots(current => [
      ...current,
      {
        ...scenarioPresentation(current.length),
        simulationId: nextSim.id,
        experimentId: experimentsBySim[nextSim.id]?.[0]?.id ?? "",
      },
    ]);
  };

  const getSimName = simId =>
    simulations.find(s => s.id === simId)?.name || simId;

  return (
    <main className="page-width results-page compare-page">
      <Link className="results-back-link" to="/results">
        ← Back to all simulations
      </Link>

      <header className="results-heading">
        <div className="results-title-block">
          <p className="eyebrow">Results · Cross-simulation comparison</p>
          <h1>Compare simulations</h1>
          <p>
            Compare different community configurations side by side across energy, economic, social, and environmental KPIs.
          </p>
        </div>

        {availablePeriods.length > 0 && (
          <div className="results-actions">
            <select
              aria-label="Select period"
              value={period}
              onChange={e => setPeriod(e.target.value)}
            >
              {availablePeriods.map(p => (
                <option key={p.id} value={p.id}>{p.label}</option>
              ))}
            </select>
          </div>
        )}
      </header>

      {loading && <p className="results-status">Loading simulations...</p>}
      {error && <p className="results-error" role="alert">Error: {error}</p>}

      {!loading && !error && (
        <>
          {/* SIMULATIONS TO COMPARE */}
          <section className="compare-section scenario-section">
            <h2>Simulations to compare</h2>

            <div className="scenario-grid">
              {slots.map(slot => {
                const simExperiments = experimentsBySim[slot.simulationId] ?? [];
                return (
                  <article className="scenario-card" key={slot.slotId}>
                    <div className="scenario-card-top">
                      <span className="scenario-name">
                        <i style={{ color: slot.color }}>{slot.marker}</i>
                        <span style={{ color: slot.color }}>{getSimName(slot.simulationId)}</span>
                      </span>

                      <button
                        type="button"
                        className="icon-button"
                        aria-label={`Remove ${getSimName(slot.simulationId)}`}
                        disabled={slots.length <= 2}
                        onClick={() => removeSlot(slot.slotId)}
                      >
                        ✖
                      </button>
                    </div>

                    <label className="sr-only" htmlFor={`${slot.slotId}-sim`}>
                      Choose simulation
                    </label>
                    <select
                      id={`${slot.slotId}-sim`}
                      value={slot.simulationId}
                      onChange={e => changeSimulation(slot.slotId, e.target.value)}
                    >
                      {simulations.map(sim => (
                        <option key={sim.id} value={sim.id}>
                          {sim.name}
                        </option>
                      ))}
                    </select>

                    {simExperiments.length > 1 && (
                      <div style={{ marginTop: "0.5rem" }}>
                        <label className="sr-only" htmlFor={`${slot.slotId}-exp`}>
                          Choose experiment
                        </label>
                        <select
                          id={`${slot.slotId}-exp`}
                          value={slot.experimentId}
                          onChange={e => changeExperiment(slot.slotId, e.target.value)}
                        >
                          {simExperiments.map(exp => (
                            <option key={exp.id} value={exp.id}>
                              Experiment: {exp.name}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}

                    <div style={{ marginTop: "0.75rem" }}>
                      <Link
                        className="prosumer-detail-button"
                        style={{ paddingLeft: 0, textDecoration: "none" }}
                        to={`/results/community?simulation=${encodeURIComponent(slot.simulationId)}`}
                      >
                        Open full results →
                      </Link>
                    </div>
                  </article>
                );
              })}
            </div>

            <button
              type="button"
              className="add-scenario-button"
              onClick={addSlot}
              disabled={simulations.length === 0}
            >
              ＋ Add simulation
            </button>
          </section>

          {/* CUSTOMIZE INDICATORS */}
          <section className="compare-section indicator-section">
            <div className="compare-section-title">
              <h2>Customize indicators</h2>
              <p>Expand the catalogue to select entire sections or individual indicators.</p>
            </div>

            <div className={`indicator-catalog${catalogOpen ? " is-open" : " is-collapsed"}`}>
              <button
                type="button"
                className="catalog-heading"
                aria-expanded={catalogOpen}
                onClick={() => setCatalogOpen(open => !open)}
              >
                <span className="catalog-heading-title">
                  <strong>☷ Full indicator catalogue</strong>
                  <span className="catalog-count">
                    {selected.length} / {allIndicators.length} selected
                  </span>
                </span>
                <span className="catalog-chevron" aria-hidden="true">
                  {catalogOpen ? "▴" : "▾"}
                </span>
              </button>

              {catalogOpen && (
                <>
                  <div className="catalog-actions">
                    <button type="button" onClick={() => setSelected(allIndicators.map(i => i.id))}>
                      Select all
                    </button>
                    <button type="button" onClick={() => setSelected([])}>
                      Deselect all
                    </button>
                  </div>

                  <div className="indicator-groups">
                    {communityKpiSections.map(section => {
                      const selectedInSection = section.indicators.filter(ind =>
                        selected.includes(ind.id)
                      ).length;
                      const allSelected = selectedInSection === section.indicators.length;
                      const someSelected = selectedInSection > 0 && !allSelected;

                      return (
                        <section className="indicator-group" key={section.id}>
                          <button
                            type="button"
                            className="indicator-group-title"
                            onClick={() => toggleSectionInCatalog(section)}
                            style={{ "--section-color": section.color, color: section.color }}
                            aria-pressed={allSelected}
                          >
                            <span
                              className={`section-check${allSelected ? " is-checked" : someSelected ? " is-partial" : ""}`}
                              aria-hidden="true"
                            >
                              {allSelected ? "✓" : someSelected ? "−" : ""}
                            </span>
                            <span>{section.title}</span>
                            <span className="section-count">
                              {selectedInSection}/{section.indicators.length}
                            </span>
                          </button>

                          {section.indicators.map(indicator => (
                            <label className="indicator-option" key={indicator.id}>
                              <input
                                type="checkbox"
                                checked={selected.includes(indicator.id)}
                                onChange={() => toggleIndicator(indicator.id)}
                              />
                              <span>{indicator.label}</span>
                            </label>
                          ))}
                        </section>
                      );
                    })}
                  </div>

                  <div className="catalog-footer">
                    <button
                      type="button"
                      className="apply-button"
                      onClick={() => {
                        setApplied(selected);
                        setCatalogOpen(false);
                      }}
                    >
                      ✓ Apply filters
                    </button>
                  </div>
                </>
              )}
            </div>
          </section>

          {/* COMPARISON RESULTS TABLE */}
          <section className="compare-section comparison-results">
            <div className="comparison-title-row">
              <h2>Indicator comparison</h2>
              <span>{selectedRows.length} KPIs</span>
            </div>

            <div className="comparison-table-scroll">
              <table className="comparison-table">
                <thead>
                  <tr>
                    <th className="indicator-column">Indicator</th>
                    {slots.map(slot => (
                      <th key={slot.slotId}>
                        <span className="scenario-table-name">
                          <i style={{ color: slot.color }}>{slot.marker}</i>
                          {getSimName(slot.simulationId)}
                        </span>
                      </th>
                    ))}
                  </tr>
                </thead>

                <tbody>
                  {selectedRows.map(indicator => {
                    const best = bestSlotIndex(indicator, slots, kpiCache, period);
                    return (
                      <tr key={indicator.id}>
                        <td className="indicator-column">
                          <strong style={{ borderColor: indicator.color }}>
                            {indicator.label}
                          </strong>
                          <small>
                            {indicator.direction === "higher"
                              ? "↑ Higher is better"
                              : indicator.direction === "lower"
                                ? "↓ Lower is better"
                                : indicator.direction === "closestOne"
                                  ? "→ Closer to 1 is better"
                                  : "Direction not defined"}
                          </small>
                        </td>

                        {slots.map((slot, index) => {
                          const cacheKey = `${slot.simulationId}::${slot.experimentId}`;
                          const value = getIndicatorValue(indicator, kpiCache[cacheKey], period);
                          return (
                            <td key={slot.slotId} style={{ textAlign: "left" }}>
                              <span className={best === index && value !== null ? "best-value" : ""}>
                                {formatKpiValue(value, indicator.format)}
                              </span>
                            </td>
                          );
                        })}
                      </tr>
                    );
                  })}

                  {!selectedRows.length && (
                    <tr>
                      <td colSpan={slots.length + 1} className="empty-table">
                        Select indicators and apply the filters.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </main>
  );
}