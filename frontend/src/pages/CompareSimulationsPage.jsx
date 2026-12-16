import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  ArrowLeft,
  ArrowUpRight,
  Check,
  ChevronDown,
  ChevronUp,
  Download,
  ListFilter,
  Minus,
  Plus,
  X,
} from "lucide-react";
import CustomDropdown, {
  formatPeriodLabel,
  formatRuleLabel,
} from "../components/CustomDropdown";
import { api } from "../api/api";
import {
  communityKpiSections,
  defaultSelectedIndicators,
} from "../data/communityKpiConfig";

const SECTION_COLORS = {
  energy: "var(--color-energy)",
  economics: "var(--color-economic)",
  economic: "var(--color-economic)",
  social: "var(--color-social)",
  environmental: "var(--color-environmental)",
};

const SCENARIO_MARKERS = [
  "●", "■", "◆", "▲", "★", "⬟", "✦", "✚", "⬢", "✿",
  "◉", "✧", "⬣", "✪", "❖", "✳", "⬤", "◈", "✺", "✥",
];

const SCENARIO_COLORS = [
  "#2e7d4b",
  "#2264ad",
  "#c78500",
  "#c25949",
  "#7c5295",
  "#1f7a7a",
  "#8b744b",
  "#7c8541",
];

function getSectionColor(section) {
  const key = String(section?.id ?? section?.title ?? "").trim().toLowerCase();
  return SECTION_COLORS[key] || section?.color || "var(--color-primary)";
}

function orderPeriods(periods = []) {
  return [
    ...periods.filter((item) => item.id === "annual"),
    ...periods.filter((item) => item.id !== "annual"),
  ];
}

function scenarioPresentation(index) {
  const marker = SCENARIO_MARKERS[index % SCENARIO_MARKERS.length];
  const suffix =
    index >= SCENARIO_MARKERS.length
      ? String(Math.floor(index / SCENARIO_MARKERS.length) + 1)
      : "";
  return {
    slotId: `sim-slot-${index + 1}`,
    marker: `${marker}${suffix}`,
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
    name:
      String(
        entry?.name ??
          entry?.simulation_name ??
          entry?.title ??
          entry?.label ??
          ""
      ).trim() || id,
    created_at: entry?.created_at ?? null,
  };
}

function normalizeExperiments(rawRules = []) {
  const hasExplicitBaseline = rawRules.some((item) =>
    Boolean(item?.is_baseline ?? item?.isBaseline)
  );

  return rawRules
    .map((item, index) => ({
      ...item,
      displayLabel: formatRuleLabel(item),
      isCommunity: hasExplicitBaseline
        ? Boolean(item?.is_baseline ?? item?.isBaseline)
        : index === 0,
    }))
    .sort((a, b) => Number(b.isCommunity) - Number(a.isCommunity));
}

function formatKpiValue(value, format) {
  if (value === null || value === undefined || value === "") {
    return "No data";
  }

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

function getIndicatorValue(indicator, kpiData, periodId) {
  if (!kpiData?.periods || !periodId) return null;

  const selectedPeriod = kpiData.periods.find(
    (item) => item.id.toLowerCase() === periodId.toLowerCase()
  );

  if (!selectedPeriod?.kpis) return null;

  if (typeof indicator.getValue === "function") {
    return indicator.getValue(selectedPeriod.kpis, periodId);
  }

  const raw = selectedPeriod.kpis[indicator.id]?.value ?? null;
  if (raw === null || raw === undefined) return null;

  const number = Number(raw);
  if (!Number.isFinite(number)) return null;

  if (indicator.alwaysInMonths) {
    return number / 12;
  }

  if (indicator.monthsWhenSubAnnual && periodId.toLowerCase() !== "annual") {
    return number / 12;
  }

  return number;
}

function getBestSlotIndices(indicator, slots, kpiCache, periodId) {
  const bestSet = new Set();
  if (indicator.direction === "none") return bestSet;

  const values = slots
    .map((slot, index) => {
      const cacheKey = `${slot.simulationId}::${slot.experimentId}`;
      const raw = getIndicatorValue(indicator, kpiCache[cacheKey], periodId);
      if (raw === null || raw === undefined) return null;
      const value = Number(raw);
      if (!Number.isFinite(value)) return null;
      return { value, index };
    })
    .filter(Boolean);

  if (values.length < 2) return bestSet;

  const allEqual = values.every((item) => item.value === values[0].value);
  if (allEqual) return bestSet;

  let bestScore = Infinity;
  const scored = values.map((item) => {
    let score = 0;
    if (indicator.direction === "higher") score = -item.value;
    else if (indicator.direction === "lower") score = item.value;
    else if (indicator.direction === "closestOne")
      score = Math.abs(item.value - 1);
    if (score < bestScore) bestScore = score;
    return { ...item, score };
  });

  scored.forEach((item) => {
    if (Math.abs(item.score - bestScore) < 1e-9) {
      bestSet.add(item.index);
    }
  });

  return bestSet;
}

export default function CompareSimulationsPage() {
  const [searchParams, setSearchParams] = useSearchParams();

  const [simulations, setSimulations] = useState([]);
  const [experimentsBySim, setExperimentsBySim] = useState({});
  const [kpiCache, setKpiCache] = useState({});
  const [slots, setSlots] = useState([]);
  const [period, setPeriod] = useState("annual");
  const [loading, setLoading] = useState(true);
  const [loadingKpis, setLoadingKpis] = useState(false);
  const [error, setError] = useState("");

  const sectionsWithColors = useMemo(
    () =>
      communityKpiSections.map((section) => ({
        ...section,
        resolvedColor: getSectionColor(section),
      })),
    []
  );

  const allIndicators = useMemo(
    () =>
      sectionsWithColors.flatMap((section) =>
        section.indicators.map((indicator) => ({
          ...indicator,
          category: section.title,
          sectionId: section.id,
          color: section.resolvedColor,
        }))
      ),
    [sectionsWithColors]
  );

  const [selected, setSelected] = useState(defaultSelectedIndicators);
  const [applied, setApplied] = useState(defaultSelectedIndicators);
  const [catalogOpen, setCatalogOpen] = useState(false);

  const selectedRows = allIndicators.filter((indicator) =>
    applied.includes(indicator.id)
  );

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

        const list = entries.map(normalizeSimulation).filter((s) => s.id);
        setSimulations(list);

        const fromUrl = (searchParams.get("simulations") || "")
          .split(",")
          .map((s) => s.trim())
          .filter((id) => list.some((sim) => sim.id === id));

        const initialIds =
          fromUrl.length >= 2
            ? fromUrl
            : [
                ...fromUrl,
                ...list.map((s) => s.id).filter((id) => !fromUrl.includes(id)),
              ].slice(0, Math.min(2, list.length));

        setSlots(
          initialIds.map((simId, index) => ({
            ...scenarioPresentation(index),
            simulationId: simId,
            experimentId: "",
          }))
        );
      } catch (err) {
        if (active) {
          setError(err.message || "Could not load simulations.");
        }
      } finally {
        if (active) setLoading(false);
      }
    };

    init();
    return () => {
      active = false;
    };
  }, []);

  // Keep URL query param in sync when slots change
  useEffect(() => {
    if (!slots.length) return;
    const ids = slots.map((s) => s.simulationId).filter(Boolean);
    setSearchParams({ simulations: ids.join(",") }, { replace: true });
  }, [slots, setSearchParams]);

  // 2. Load experiments for every simulation present in slots
  const activeSimIdsKey = [
    ...new Set(slots.map((s) => s.simulationId).filter(Boolean)),
  ].join("|");

  useEffect(() => {
    const simIds = activeSimIdsKey ? activeSimIdsKey.split("|") : [];
    const missing = simIds.filter((id) => !experimentsBySim[id]);
    if (!missing.length) return;

    let active = true;

    Promise.all(
      missing.map(async (simId) => {
        try {
          const data = await api.getExperiments(simId);
          return [simId, normalizeExperiments(data.experiments ?? [])];
        } catch {
          return [simId, []];
        }
      })
    ).then((entries) => {
      if (!active) return;
      setExperimentsBySim((prev) => ({
        ...prev,
        ...Object.fromEntries(entries),
      }));
    });

    return () => {
      active = false;
    };
  }, [activeSimIdsKey, experimentsBySim]);

  // Assign an unused default experimentId once experiments are loaded
  useEffect(() => {
    setSlots((current) => {
      let changed = false;
      const updated = current.map((slot) => {
        const exps = experimentsBySim[slot.simulationId];
        if (!exps?.length) return slot;

        const isValid = exps.some((e) => e.id === slot.experimentId);
        if (isValid) return slot;

        const unusedExp =
          exps.find(
            (e) =>
              !current.some(
                (other) =>
                  other.slotId !== slot.slotId &&
                  other.simulationId === slot.simulationId &&
                  other.experimentId === e.id
              )
          ) ?? exps[0];

        changed = true;
        return { ...slot, experimentId: unusedExp.id };
      });

      return changed ? updated : current;
    });
  }, [experimentsBySim]);

  // 3. Load community KPIs for every (simulationId, experimentId) pair
  const activePairsKey = [
    ...new Set(
      slots
        .filter((s) => s.simulationId && s.experimentId)
        .map((s) => `${s.simulationId}::${s.experimentId}`)
    ),
  ].join("|");

  useEffect(() => {
    const pairKeys = activePairsKey ? activePairsKey.split("|") : [];
    const missingPairs = pairKeys
      .filter((key) => !kpiCache[key])
      .map((key) => {
        const [simulationId, experimentId] = key.split("::");
        return { key, simulationId, experimentId };
      });

    if (!missingPairs.length) return;

    let active = true;
    setLoadingKpis(true);

    Promise.all(
      missingPairs.map(async (pair) => {
        try {
          const data = await api.getCommunityKpis(
            pair.simulationId,
            pair.experimentId
          );
          return [pair.key, data];
        } catch {
          return [pair.key, null];
        }
      })
    )
      .then((entries) => {
        if (!active) return;
        setKpiCache((prev) => ({
          ...prev,
          ...Object.fromEntries(entries),
        }));
      })
      .finally(() => {
        if (active) setLoadingKpis(false);
      });

    return () => {
      active = false;
    };
  }, [activePairsKey, kpiCache]);

  const availablePeriods = useMemo(() => {
    const map = new Map();
    slots.forEach((slot) => {
      const exps = experimentsBySim[slot.simulationId] ?? [];
      exps.forEach((exp) => {
        (exp.available_periods ?? []).forEach((p) => {
          if (!map.has(p.id)) map.set(p.id, p);
        });
      });
    });
    return orderPeriods([...map.values()]);
  }, [slots, experimentsBySim]);

  const periodOptions = useMemo(
    () =>
      availablePeriods.map((item) => ({
        id: item.id,
        label: formatPeriodLabel(item),
      })),
    [availablePeriods]
  );

  useEffect(() => {
    if (!availablePeriods.length) return;
    if (!availablePeriods.some((p) => p.id === period)) {
      setPeriod(
        availablePeriods.find((p) => p.id === "annual")?.id ??
          availablePeriods[0].id
      );
    }
  }, [availablePeriods, period]);

  const toggleSectionInCatalog = (section) => {
    const ids = section.indicators.map((indicator) => indicator.id);
    const allSelected = ids.every((id) => selected.includes(id));

    setSelected((current) =>
      allSelected
        ? current.filter((id) => !ids.includes(id))
        : [...new Set([...current, ...ids])]
    );
  };

  const toggleIndicator = (id) => {
    setSelected((current) =>
      current.includes(id)
        ? current.filter((item) => item !== id)
        : [...current, id]
    );
  };

  const isCombinationTaken = (simId, expId, ignoreSlotId) =>
    slots.some(
      (item) =>
        item.slotId !== ignoreSlotId &&
        item.simulationId === simId &&
        item.experimentId === expId
    );

  const changeSimulation = (slotId, nextSimId) => {
    const exps = experimentsBySim[nextSimId] ?? [];
    const unusedExp =
      exps.find((e) => !isCombinationTaken(nextSimId, e.id, slotId)) ??
      exps[0];

    setSlots((current) =>
      current.map((slot) =>
        slot.slotId === slotId
          ? {
              ...slot,
              simulationId: nextSimId,
              experimentId: unusedExp?.id ?? "",
            }
          : slot
      )
    );
  };

  const changeExperiment = (slotId, nextExpId) => {
    setSlots((current) =>
      current.map((slot) =>
        slot.slotId === slotId ? { ...slot, experimentId: nextExpId } : slot
      )
    );
  };

  const removeSlot = (slotId) => {
    setSlots((current) => {
      if (current.length <= 2) return current;
      return current.filter((slot) => slot.slotId !== slotId);
    });
  };

  const findNextAvailableSlot = () => {
    // 1. Prefer a simulation not yet used in any slot
    const unusedSim = simulations.find(
      (sim) => !slots.some((slot) => slot.simulationId === sim.id)
    );
    if (unusedSim) {
      return {
        simulationId: unusedSim.id,
        experimentId: experimentsBySim[unusedSim.id]?.[0]?.id ?? "",
      };
    }

    // 2. Otherwise pick an unused (simulation, experiment) combination
    for (const sim of simulations) {
      const exps = experimentsBySim[sim.id] ?? [];
      for (const exp of exps) {
        if (!isCombinationTaken(sim.id, exp.id, null)) {
          return { simulationId: sim.id, experimentId: exp.id };
        }
      }
    }

    return null;
  };

  const nextAvailableSlot = findNextAvailableSlot();

  const addSlot = () => {
    if (!nextAvailableSlot) return;

    const usedIndexes = slots
      .map((slot) => Number(slot.slotId.replace("sim-slot-", "")) - 1)
      .filter(Number.isInteger);

    let nextIndex = 0;
    while (usedIndexes.includes(nextIndex)) nextIndex++;

    setSlots((current) => [
      ...current,
      {
        ...scenarioPresentation(nextIndex),
        simulationId: nextAvailableSlot.simulationId,
        experimentId: nextAvailableSlot.experimentId,
      },
    ]);
  };

  const getSimName = (simId) =>
    simulations.find((s) => s.id === simId)?.name || simId;

  const getSlotRuleSubtitle = (slot) => {
    const exps = experimentsBySim[slot.simulationId] ?? [];
    const exp = exps.find((item) => item.id === slot.experimentId);
    return exp?.displayLabel || "";
  };

  return (
    <main className="page-width results-page compare-page">
      <div className="results-header-top">
        <Link className="results-back-link" to="/results">
          <ArrowLeft size={14} aria-hidden="true" />
          <span>All simulations</span>
        </Link>

        <button
          type="button"
          className="download-button"
          onClick={() => window.print()}
        >
          <Download size={14} aria-hidden="true" />
          <span>Download</span>
        </button>
      </div>

      <header className="results-heading">
        <div className="results-title-block">
          <span className="eyebrow">Results · Cross-simulation comparison</span>
          <h1>Compare simulations</h1>
        </div>

        {periodOptions.length > 0 && (
          <div className="results-selectors">
            <CustomDropdown
              id="compare-simulations-period-select"
              label="Period"
              options={periodOptions}
              value={period}
              onChange={setPeriod}
              placeholder="Select period"
            />
          </div>
        )}
      </header>

      {loading && (
        <div className="results-status" role="status">
          <span className="results-status-spinner" aria-hidden="true" />
          <span>Loading simulations...</span>
        </div>
      )}

      {error && (
        <p className="results-error" role="alert">
          {error}
        </p>
      )}

      {!loading && !error && (
        <>
          {/* SIMULATIONS TO COMPARE */}
          <section className="compare-section scenario-section">
            <div className="result-section-heading">
              <span
                className="section-marker"
                style={{ "--marker-color": "var(--color-primary)" }}
                aria-hidden="true"
              />
              <div>
                <h2>Simulations to compare</h2>
                <p>
                  Choose a simulation and energy sharing rule for each slot to
                  compare them side by side.
                </p>
              </div>
            </div>

            <div className="scenario-grid">
              {slots.map((slot) => {
                const simExperiments =
                  experimentsBySim[slot.simulationId] ?? [];

                const simulationOptions = simulations.map((sim) => {
                  const exps = experimentsBySim[sim.id];
                  const allTaken =
                    Array.isArray(exps) &&
                    exps.length > 0 &&
                    exps.every((e) =>
                      isCombinationTaken(sim.id, e.id, slot.slotId)
                    );

                  return {
                    id: sim.id,
                    label: sim.name,
                    disabled: allTaken,
                  };
                });

                const ruleOptions = simExperiments.map((exp) => ({
                  id: exp.id,
                  label: exp.displayLabel,
                  isCommunity: exp.isCommunity,
                  disabled: isCombinationTaken(
                    slot.simulationId,
                    exp.id,
                    slot.slotId
                  ),
                }));

                const simTitle = getSimName(slot.simulationId);

                return (
                  <article className="scenario-card" key={slot.slotId}>
                    <div className="scenario-card-top">
                      <span className="scenario-name">
                        <i style={{ color: slot.color }} aria-hidden="true">
                          {slot.marker}
                        </i>
                        <span>{simTitle}</span>
                      </span>

                      <div className="scenario-card-actions">
                        <Link
                          className="scenario-open-link"
                          to={`/results/community?simulation=${encodeURIComponent(
                            slot.simulationId
                          )}`}
                          title={`Open full results for ${simTitle}`}
                        >
                          <span>Open</span>
                          <ArrowUpRight size={13} aria-hidden="true" />
                        </Link>

                        <button
                          type="button"
                          className="icon-button"
                          aria-label={`Remove ${simTitle}`}
                          disabled={slots.length <= 2}
                          onClick={() => removeSlot(slot.slotId)}
                        >
                          <X size={14} aria-hidden="true" />
                        </button>
                      </div>
                    </div>

                    <div className="scenario-card-fields">
                      <CustomDropdown
                        id={`${slot.slotId}-sim`}
                        label="Simulation"
                        labelPosition="outside"
                        options={simulationOptions}
                        value={slot.simulationId}
                        onChange={(value) =>
                          changeSimulation(slot.slotId, value)
                        }
                        disabled={!simulations.length}
                        placeholder="Select simulation"
                        fullWidth
                      />

                      <CustomDropdown
                        id={`${slot.slotId}-exp`}
                        label="Energy sharing rule"
                        labelPosition="outside"
                        options={ruleOptions}
                        value={slot.experimentId}
                        onChange={(value) =>
                          changeExperiment(slot.slotId, value)
                        }
                        disabled={ruleOptions.length === 0}
                        placeholder="Select rule"
                        fullWidth
                      />
                    </div>
                  </article>
                );
              })}
            </div>

            <button
              type="button"
              className="add-scenario-button"
              onClick={addSlot}
              disabled={!nextAvailableSlot}
            >
              <Plus size={15} aria-hidden="true" />
              <span>Add simulation</span>
            </button>
          </section>

          {/* CUSTOMIZE INDICATORS */}
          <section className="compare-section indicator-section">
            <div className="result-section-heading">
              <span
                className="section-marker"
                style={{ "--marker-color": "var(--color-primary)" }}
                aria-hidden="true"
              />
              <div>
                <h2>Customize indicators</h2>
                <p>
                  Expand the catalogue to select entire dimensions or individual
                  indicators.
                </p>
              </div>
            </div>

            <div
              className={`indicator-catalog${catalogOpen ? " is-open" : " is-collapsed"}`}
            >
              <button
                type="button"
                className="catalog-heading"
                aria-expanded={catalogOpen}
                onClick={() => setCatalogOpen((open) => !open)}
              >
                <span className="catalog-heading-title">
                  <ListFilter size={15} aria-hidden="true" />
                  <strong>Full indicator catalogue</strong>
                  <span className="catalog-count">
                    {selected.length} / {allIndicators.length} selected
                  </span>
                </span>
                <span className="catalog-chevron" aria-hidden="true">
                  {catalogOpen ? (
                    <ChevronUp size={16} />
                  ) : (
                    <ChevronDown size={16} />
                  )}
                </span>
              </button>

              {catalogOpen && (
                <>
                  <div className="catalog-actions">
                    <button
                      type="button"
                      onClick={() =>
                        setSelected(allIndicators.map((item) => item.id))
                      }
                    >
                      Select all
                    </button>

                    <button type="button" onClick={() => setSelected([])}>
                      Deselect all
                    </button>
                  </div>

                  <div className="indicator-groups">
                    {sectionsWithColors.map((section) => {
                      const selectedInSection = section.indicators.filter(
                        (indicator) => selected.includes(indicator.id)
                      ).length;
                      const allSelected =
                        selectedInSection === section.indicators.length;
                      const someSelected =
                        selectedInSection > 0 && !allSelected;

                      return (
                        <section
                          className="indicator-group"
                          key={section.id}
                          style={{ "--section-color": section.resolvedColor }}
                        >
                          <button
                            type="button"
                            className="indicator-group-title"
                            onClick={() => toggleSectionInCatalog(section)}
                            style={{ color: section.resolvedColor }}
                            aria-pressed={allSelected}
                          >
                            <span
                              className={`section-check${
                                allSelected
                                  ? " is-checked"
                                  : someSelected
                                    ? " is-partial"
                                    : ""
                              }`}
                              aria-hidden="true"
                            >
                              {allSelected ? (
                                <Check size={11} strokeWidth={3} />
                              ) : someSelected ? (
                                <Minus size={11} strokeWidth={3} />
                              ) : null}
                            </span>
                            <span>{section.title}</span>
                            <span className="section-count">
                              {selectedInSection}/{section.indicators.length}
                            </span>
                          </button>

                          {section.indicators.map((indicator) => (
                            <label
                              className="indicator-option"
                              key={indicator.id}
                            >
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
                      <Check size={14} aria-hidden="true" />
                      <span>Apply filters</span>
                    </button>
                  </div>
                </>
              )}
            </div>
          </section>

          {/* COMPARISON RESULTS TABLE */}
          <section className="compare-section comparison-results">
            <div className="comparison-title-row">
              <div className="result-section-heading">
                <span
                  className="section-marker"
                  style={{ "--marker-color": "var(--color-primary)" }}
                  aria-hidden="true"
                />
                <div>
                  <h2>Indicator comparison</h2>
                  <p>
                    Best-performing simulation values are highlighted
                    automatically for each indicator.
                  </p>
                </div>
              </div>

              <span className="comparison-kpi-badge">
                {selectedRows.length} KPIs
                {loadingKpis ? " · Loading..." : ""}
              </span>
            </div>

            <div className="comparison-table-scroll">
              <table className="comparison-table">
                <thead>
                  <tr>
                    <th className="indicator-column">Indicator</th>

                    {slots.map((slot) => (
                      <th key={slot.slotId}>
                        <span className="scenario-table-name">
                          <i
                            style={{ color: slot.color }}
                            aria-hidden="true"
                          >
                            {slot.marker}
                          </i>
                          <span>{getSimName(slot.simulationId)}</span>
                        </span>
                        <small>{getSlotRuleSubtitle(slot)}</small>
                      </th>
                    ))}
                  </tr>
                </thead>

                <tbody>
                  {selectedRows.map((indicator) => {
                    const bestIndices = getBestSlotIndices(
                      indicator,
                      slots,
                      kpiCache,
                      period
                    );

                    return (
                      <tr key={indicator.id}>
                        <td className="indicator-column">
                          <div
                            className="indicator-label-block"
                            style={{ borderColor: indicator.color }}
                          >
                            <strong>{indicator.label}</strong>

                            <small>
                              {indicator.direction === "higher"
                                ? "↑ Higher is better"
                                : indicator.direction === "lower"
                                  ? "↓ Lower is better"
                                  : indicator.direction === "closestOne"
                                    ? "→ Closer to 1 is better"
                                    : "Reference indicator"}
                            </small>
                          </div>
                        </td>

                        {slots.map((slot, index) => {
                          const cacheKey = `${slot.simulationId}::${slot.experimentId}`;
                          const value = getIndicatorValue(
                            indicator,
                            kpiCache[cacheKey],
                            period
                          );

                          return (
                            <td key={slot.slotId}>
                              <span
                                className={
                                  bestIndices.has(index) && value !== null
                                    ? "best-value"
                                    : ""
                                }
                              >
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
                      <td
                        colSpan={slots.length + 1}
                        className="empty-table"
                      >
                        Select indicators from the catalogue and apply the
                        filters.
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