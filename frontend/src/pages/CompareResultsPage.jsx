import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import {
  Check,
  ChevronDown,
  ChevronUp,
  ListFilter,
  Minus,
  Plus,
  X,
} from "lucide-react";
import ResultsPageHeader from "../components/ResultsPageHeader";
import ResultsTabs from "../components/ResultsTabs";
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

function getAllAvailablePeriods(availableRules) {
  return orderPeriods([
    ...new Map(
      availableRules
        .flatMap((rule) => rule.available_periods ?? [])
        .map((period) => [period.id, period])
    ).values(),
  ]);
}

function getPeriodsForRule(rule, fallbackPeriods) {
  return rule?.available_periods?.length
    ? orderPeriods(rule.available_periods)
    : fallbackPeriods;
}

function scenarioLetter(index) {
  let value = index + 1;
  let label = "";
  while (value > 0) {
    value--;
    label = String.fromCharCode(65 + (value % 26)) + label;
    value = Math.floor(value / 26);
  }
  return label;
}

function scenarioPresentation(index) {
  const marker = SCENARIO_MARKERS[index % SCENARIO_MARKERS.length];
  const suffix =
    index >= SCENARIO_MARKERS.length
      ? String(Math.floor(index / SCENARIO_MARKERS.length) + 1)
      : "";
  return {
    id: `scenario-${index + 1}`,
    label: `Scenario ${scenarioLetter(index)}`,
    marker: `${marker}${suffix}`,
    color: SCENARIO_COLORS[index % SCENARIO_COLORS.length],
  };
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

function getIndicatorValue(indicator, ruleData, periodId) {
  if (!ruleData?.periods || !periodId) return null;

  const selectedPeriod = ruleData.periods.find(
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

function getBestScenarioIndices(indicator, scenarios, ruleKpis) {
  const bestSet = new Set();
  if (indicator.direction === "none") return bestSet;

  const values = scenarios
    .map((scenario, index) => {
      const raw = getIndicatorValue(
        indicator,
        ruleKpis[scenario.ruleId],
        scenario.period
      );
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
    else if (indicator.direction === "closestOne") score = Math.abs(item.value - 1);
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

export default function CompareResultsPage() {
  const [searchParams] = useSearchParams();
  const simulationId = searchParams.get("simulation");

  const [simulationName, setSimulationName] = useState("");
  const [resolvedSimulationId, setResolvedSimulationId] = useState(
    simulationId || ""
  );

  const [scenarios, setScenarios] = useState([]);
  const [availableRules, setAvailableRules] = useState([]);
  const [ruleKpis, setRuleKpis] = useState({});
  const [loadingRules, setLoadingRules] = useState(false);
  const [loadingKpis, setLoadingKpis] = useState(false);
  const [loadError, setLoadError] = useState("");

  const sectionsWithColors = communityKpiSections.map((section) => ({
    ...section,
    resolvedColor: getSectionColor(section),
  }));

  const allIndicators = sectionsWithColors.flatMap((section) =>
    section.indicators.map((indicator) => ({
      ...indicator,
      category: section.title,
      sectionId: section.id,
      color: section.resolvedColor,
    }))
  );

  const [selected, setSelected] = useState(defaultSelectedIndicators);
  const [applied, setApplied] = useState(defaultSelectedIndicators);
  const [catalogOpen, setCatalogOpen] = useState(false);

  const selectedRows = allIndicators.filter((indicator) =>
    applied.includes(indicator.id)
  );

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

  useEffect(() => {
    let active = true;

    const fetchSimulationScenarios = async () => {
      if (!simulationId) {
        setSimulationName("");
        setResolvedSimulationId("");
        setAvailableRules([]);
        setScenarios([]);
        setLoadError("No simulation selected.");
        return;
      }

      setLoadingRules(true);
      setLoadError("");

      try {
        const data = await api.getExperiments(simulationId);
        if (!active) return;

        setSimulationName(data.simulation_name || "");
        setResolvedSimulationId(simulationId);

        const rawRules = data.experiments ?? [];
        const hasExplicitBaseline = rawRules.some((item) =>
          Boolean(item?.is_baseline ?? item?.isBaseline)
        );

        const normalizedRules = rawRules
          .map((item, index) => ({
            ...item,
            displayLabel: formatRuleLabel(item),
            isCommunity: hasExplicitBaseline
              ? Boolean(item?.is_baseline ?? item?.isBaseline)
              : index === 0,
          }))
          .sort((a, b) => Number(b.isCommunity) - Number(a.isCommunity));

        setAvailableRules(normalizedRules);

        const fallbackPeriods = getAllAvailablePeriods(normalizedRules);
        const initialScenarios = [];

        if (normalizedRules.length > 0) {
          const firstRule = normalizedRules[0];
          const firstRulePeriods = getPeriodsForRule(firstRule, fallbackPeriods);
          const defaultPeriodA =
            firstRulePeriods.find((p) => p.id === "annual")?.id ??
            firstRulePeriods[0]?.id ??
            "";

          initialScenarios.push({
            ...scenarioPresentation(0),
            ruleId: firstRule.id,
            period: defaultPeriodA,
          });

          if (normalizedRules.length > 1) {
            const secondRule = normalizedRules[1];
            const secondRulePeriods = getPeriodsForRule(
              secondRule,
              fallbackPeriods
            );
            const defaultPeriodB =
              secondRulePeriods.find((p) => p.id === "annual")?.id ??
              secondRulePeriods[0]?.id ??
              "";

            initialScenarios.push({
              ...scenarioPresentation(1),
              ruleId: secondRule.id,
              period: defaultPeriodB,
            });
          } else if (firstRulePeriods.length > 1) {
            const altPeriod =
              firstRulePeriods.find((p) => p.id !== defaultPeriodA)?.id ??
              defaultPeriodA;

            initialScenarios.push({
              ...scenarioPresentation(1),
              ruleId: firstRule.id,
              period: altPeriod,
            });
          }
        }

        setScenarios(initialScenarios);
      } catch (error) {
        console.error("Error loading scenarios:", error);
        if (active) {
          setLoadError("Could not load simulation scenarios.");
        }
      } finally {
        if (active) setLoadingRules(false);
      }
    };

    fetchSimulationScenarios();
    return () => {
      active = false;
    };
  }, [simulationId]);

  const activeRuleIdsKey = [
    ...new Set(scenarios.map((scenario) => scenario.ruleId).filter(Boolean)),
  ].join("|");

  useEffect(() => {
    const ruleIds = activeRuleIdsKey ? activeRuleIdsKey.split("|") : [];
    if (!resolvedSimulationId || !ruleIds.length) return;

    let active = true;

    const fetchRuleKpis = async () => {
      setLoadingKpis(true);
      try {
        const results = await Promise.all(
          ruleIds.map(async (ruleId) => {
            const data = await api.getCommunityKpis(resolvedSimulationId, ruleId);
            return [ruleId, data];
          })
        );
        if (active) {
          setRuleKpis((prev) => ({
            ...prev,
            ...Object.fromEntries(results),
          }));
        }
      } catch (error) {
        console.error("Error loading scenario KPIs:", error);
      } finally {
        if (active) setLoadingKpis(false);
      }
    };

    fetchRuleKpis();
    return () => {
      active = false;
    };
  }, [resolvedSimulationId, activeRuleIdsKey]);

  const fallbackPeriods = getAllAvailablePeriods(availableRules);

  const isCombinationTaken = (ruleId, periodId, ignoreScenarioId) =>
    scenarios.some(
      (item) =>
        item.id !== ignoreScenarioId &&
        item.ruleId === ruleId &&
        item.period === periodId
    );

  const changeScenarioRule = (scenarioId, newRuleId) => {
    const nextRule = availableRules.find((item) => item.id === newRuleId);
    if (!nextRule) return;

    setScenarios((current) =>
      current.map((scenario) => {
        if (scenario.id !== scenarioId) return scenario;

        const nextRulePeriods = getPeriodsForRule(nextRule, fallbackPeriods);
        const keepsCurrentPeriod = nextRulePeriods.some(
          (p) => p.id === scenario.period
        );

        let nextPeriod = keepsCurrentPeriod
          ? scenario.period
          : nextRulePeriods.find((p) => p.id === "annual")?.id ??
            nextRulePeriods[0]?.id ??
            "";

        const takenByOther = current.some(
          (item) =>
            item.id !== scenarioId &&
            item.ruleId === newRuleId &&
            item.period === nextPeriod
        );

        if (takenByOther) {
          const unusedPeriod = nextRulePeriods.find(
            (p) =>
              !current.some(
                (item) =>
                  item.id !== scenarioId &&
                  item.ruleId === newRuleId &&
                  item.period === p.id
              )
          );
          if (unusedPeriod) {
            nextPeriod = unusedPeriod.id;
          }
        }

        return {
          ...scenario,
          ruleId: newRuleId,
          period: nextPeriod,
        };
      })
    );
  };

  const changeScenarioPeriod = (scenarioId, newPeriodId) => {
    setScenarios((current) =>
      current.map((scenario) =>
        scenario.id === scenarioId
          ? { ...scenario, period: newPeriodId }
          : scenario
      )
    );
  };

  const removeScenario = (scenarioId) => {
    setScenarios((current) => {
      if (current.length <= 1) return current;
      return current.filter((scenario) => scenario.id !== scenarioId);
    });
  };

  const findNextAvailableCombination = () => {
    for (const rule of availableRules) {
      const periods = getPeriodsForRule(rule, fallbackPeriods);
      for (const periodItem of periods) {
        if (!isCombinationTaken(rule.id, periodItem.id, null)) {
          return { ruleId: rule.id, period: periodItem.id };
        }
      }
    }
    return null;
  };

  const nextAvailableCombination = findNextAvailableCombination();

  const addScenario = () => {
    if (!nextAvailableCombination) return;

    const usedIndexes = scenarios
      .map((scenario) => Number(scenario.id.replace("scenario-", "")) - 1)
      .filter(Number.isInteger);

    let nextIndex = 0;
    while (usedIndexes.includes(nextIndex)) nextIndex++;

    setScenarios((current) => [
      ...current,
      {
        ...scenarioPresentation(nextIndex),
        ruleId: nextAvailableCombination.ruleId,
        period: nextAvailableCombination.period,
      },
    ]);
  };

  const getScenarioSubtitle = (scenario) => {
    const rule = availableRules.find((item) => item.id === scenario.ruleId);
    const rulePeriods = getPeriodsForRule(rule, fallbackPeriods);
    const periodObj = rulePeriods.find((item) => item.id === scenario.period);

    const ruleText = rule ? rule.displayLabel : "";
    const periodText = periodObj
      ? formatPeriodLabel(periodObj)
      : formatPeriodLabel({ id: scenario.period });

    return [ruleText, periodText].filter(Boolean).join(" · ");
  };

  return (
    <main className="page-width results-page compare-page">
      <ResultsPageHeader
        simulationId={resolvedSimulationId}
        simulationName={simulationName}
      />

      <ResultsTabs />

      {loadError && <p className="results-error">{loadError}</p>}

      {loadingRules && (
        <div className="results-status" role="status">
          <span className="results-status-spinner" aria-hidden="true" />
          <span>Loading simulation scenarios...</span>
        </div>
      )}

      {!loadingRules && !loadError && (
        <>
          {/* SCENARIOS TO COMPARE */}
          <section className="compare-section scenario-section">
            <div className="result-section-heading">
              <span
                className="section-marker"
                style={{ "--marker-color": "var(--color-primary)" }}
                aria-hidden="true"
              />
              <div>
                <h2>Scenarios to compare</h2>
                <p>
                  Choose an energy sharing rule and evaluation period for each
                  scenario.
                </p>
              </div>
            </div>

            <div className="scenario-grid">
              {scenarios.map((scenario) => {
                const currentRule = availableRules.find(
                  (item) => item.id === scenario.ruleId
                );
                const rulePeriods = getPeriodsForRule(
                  currentRule,
                  fallbackPeriods
                );

                const ruleOptions = availableRules.map((rule) => {
                  const candidatePeriods = getPeriodsForRule(
                    rule,
                    fallbackPeriods
                  );
                  const hasAnyFreePeriod = candidatePeriods.some(
                    (p) => !isCombinationTaken(rule.id, p.id, scenario.id)
                  );
                  return {
                    id: rule.id,
                    label: rule.displayLabel,
                    isCommunity: rule.isCommunity,
                    disabled: !hasAnyFreePeriod,
                  };
                });

                const periodOptions = rulePeriods.map((periodItem) => ({
                  id: periodItem.id,
                  label: formatPeriodLabel(periodItem),
                  disabled: isCombinationTaken(
                    scenario.ruleId,
                    periodItem.id,
                    scenario.id
                  ),
                }));

                return (
                  <article className="scenario-card" key={scenario.id}>
                    <div className="scenario-card-top">
                      <span className="scenario-name">
                        <i style={{ color: scenario.color }} aria-hidden="true">
                          {scenario.marker}
                        </i>
                        <span>{scenario.label}</span>
                      </span>

                      <button
                        type="button"
                        className="icon-button"
                        aria-label={`Remove ${scenario.label}`}
                        disabled={scenarios.length <= 1}
                        onClick={() => removeScenario(scenario.id)}
                      >
                        <X size={14} aria-hidden="true" />
                      </button>
                    </div>

                    <div className="scenario-card-fields">
                      <CustomDropdown
                        id={`${scenario.id}-rule-select`}
                        label="Energy sharing rule"
                        labelPosition="outside"
                        options={ruleOptions}
                        value={scenario.ruleId}
                        onChange={(value) =>
                          changeScenarioRule(scenario.id, value)
                        }
                        disabled={!availableRules.length}
                        placeholder="Select rule"
                        fullWidth
                      />

                      <CustomDropdown
                        id={`${scenario.id}-period-select`}
                        label="Period"
                        labelPosition="outside"
                        options={periodOptions}
                        value={scenario.period}
                        onChange={(value) =>
                          changeScenarioPeriod(scenario.id, value)
                        }
                        disabled={!periodOptions.length}
                        placeholder="Select period"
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
              onClick={addScenario}
              disabled={!nextAvailableCombination}
            >
              <Plus size={15} aria-hidden="true" />
              <span>Add scenario</span>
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

                          {section.indicators.map((indicator) => {
                            const isChecked = selected.includes(indicator.id);
                            return (
                              <label
                                className="indicator-option"
                                key={indicator.id}
                              >
                                <input
                                  type="checkbox"
                                  checked={isChecked}
                                  onChange={() => toggleIndicator(indicator.id)}
                                />
                                <span
                                  className={`option-check${isChecked ? " is-checked" : ""}`}
                                  aria-hidden="true"
                                >
                                  {isChecked && (
                                    <Check size={11} strokeWidth={3} />
                                  )}
                                </span>
                                <span>{indicator.label}</span>
                              </label>
                            );
                          })}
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

          {/* COMPARISON RESULTS */}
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
                    Best-performing scenario values are highlighted automatically
                    for each indicator.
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

                    {scenarios.map((scenario) => (
                      <th key={scenario.id}>
                        <span className="scenario-table-name">
                          <i
                            style={{ color: scenario.color }}
                            aria-hidden="true"
                          >
                            {scenario.marker}
                          </i>
                          <span>{scenario.label}</span>
                        </span>
                        <small>{getScenarioSubtitle(scenario)}</small>
                      </th>
                    ))}
                  </tr>
                </thead>

                <tbody>
                  {selectedRows.map((indicator) => {
                    const bestIndices = getBestScenarioIndices(
                      indicator,
                      scenarios,
                      ruleKpis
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

                        {scenarios.map((scenario, index) => {
                          const value = getIndicatorValue(
                            indicator,
                            ruleKpis[scenario.ruleId],
                            scenario.period
                          );

                          return (
                            <td key={scenario.id}>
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
                        colSpan={scenarios.length + 1}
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