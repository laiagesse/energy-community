import { useState, useEffect } from "react";
import { useSearchParams } from "react-router-dom";
import ResultsTabs from "../components/ResultsTabs";
import ResultsPageHeader from "../components/ResultsPageHeader";
import SectionHeading from "../components/SectionHeading";
import DonutChart from "../components/DonutChart";
import IndicatorCard from "../components/IndicatorCard";
import { api } from "../api/api";
import { ArrowUpRight, BatteryCharging, CircleDollarSign, Home, Leaf, Users } from "lucide-react";

const MONTH_ORDER = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

const colors = {
  energy: "var(--color-energy)",
  economic: "var(--color-economic)",
  social: "var(--color-social)",
  environmental: "var(--color-environmental)",
  own: "var(--color-series-own)",
  p2p: "var(--color-series-p2p)",
  grid: "var(--color-series-grid)"
};

const formatNumber = (value, maximumFractionDigits = 1) => (
  Number.isFinite(value)
    ? value.toLocaleString("en-GB", {
      minimumFractionDigits: maximumFractionDigits,
      maximumFractionDigits
    })
    : "—"
);

const formatEuro = value => (
  Number.isFinite(value)
    ? `${value.toLocaleString("en-GB", { maximumFractionDigits: 0 })} €`
    : "—"
);

function Legend({ items }) {
  return (
    <div className="chart-legend">
      {items.map(item => (
        <div key={item.label}>
          <i style={{ background: item.color }} />
          <span>{item.label}</span>
          {item.value && <strong>{item.value}</strong>}
        </div>
      ))}
    </div>
  );
}

export default function CommunityResultsPage() {
  const [searchParams] = useSearchParams();
  const simulationId = searchParams.get("simulation") || "";
  const [simulationName, setSimulationName] = useState("");
  const [period, setPeriod] = useState("");
  const [alternative, setAlternative] = useState("");
  const [experiments, setExperiments] = useState([]);
  const [loadingExperiments, setLoadingExperiments] = useState(true);
  const [communityData, setCommunityData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [hoveredCoverage, setHoveredCoverage] = useState(null);
  const [selectedCoveragePeriodId, setSelectedCoveragePeriodId] = useState(null);
  const [billSort, setBillSort] = useState({ key: null, direction: "asc" });
  const [coverageMousePosition, setCoverageMousePosition] = useState({
    x: 0,
    y: 0
  });

  // Load the available scenarios for the selector.
  useEffect(() => {
    let cancelled = false;

    const fetchExperiments = async () => {
      if (!simulationId) {
        setSimulationName("");
        setExperiments([]);
        setAlternative("");
        setLoadingExperiments(false);
        setLoading(false);
        setError("No simulation selected.");
        return;
      }
      try {
        setSimulationName("");
        const data = await api.getExperiments(simulationId);
        if (cancelled) return;

        setSimulationName(data.simulation_name || "");
        const availableExperiments = data.experiments ?? [];
        setExperiments(availableExperiments);
        setAlternative(availableExperiments[0]?.id || "");
        setLoadingExperiments(false);

        if (availableExperiments.length === 0) {
          setLoading(false);
          setError("No scenarios are available for this simulation.");
        }
      } catch (err) {
        if (!cancelled) {
          setError(err.message);
          setLoading(false);
          setLoadingExperiments(false);
        }
      }
    };

    fetchExperiments();
    return () => {
      cancelled = true;
    };
  }, [simulationId]);

  // Load the community KPIs whenever the selected scenario changes.
  useEffect(() => {
    if (!alternative) return;

    let cancelled = false;

    const fetchCommunityResults = async () => {
      setLoading(true);
      setError(null);
      setCommunityData(null);
      setSelectedCoveragePeriodId(null);

      try {
        const data = await api.getCommunityKpis(simulationId, alternative);
        if (!cancelled) {
          setCommunityData(data);
          if (data.periods?.length) {
            setPeriod(current =>
              data.periods.some(item => item.id === current)
                ? current
                : data.periods.find(item => item.id === "annual")?.id
                  ?? data.periods[0].id
            );
          }
        }
      } catch (err) {
        if (!cancelled) setError(err.message);
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    fetchCommunityResults();
    return () => {
      cancelled = true;
    };
  }, [alternative, simulationId]);

  const periodType = communityData?.period_type ?? null;
  const periods = communityData?.periods ?? [];
  const selectedPeriodData = periods.find(item => item.id === period);
  const selectedPeriodLabel = selectedPeriodData?.label ?? "";
  const periodReference = period === "annual"
    ? "the year"
    : selectedPeriodLabel || "the selected period";
  const periodDisplayLabel = period === "annual"
    ? "Annual"
    : selectedPeriodLabel || "Selected-period";
  const kpis = selectedPeriodData?.kpis ?? {};

  const scrollTo = id => document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });

  const ownResources = (kpis.selfSufficiency?.value ?? 0) * 100;
  const grid = (kpis.gridDependency?.value ?? 0) * 100;
  const p2p = Math.max(0, 100 - ownResources - grid);
  const totalLoad = kpis.totalLoad?.value;
  const totalEnergySurplus = kpis.energySurplus?.value;
  const p2pSurplus = kpis.p2pSurplus?.value;
  const communityFinalBill = kpis.totalFinalBill?.value;
  const communitySaved = kpis.totalSaved?.value;
  const billWithoutCommunity = Number.isFinite(communityFinalBill) && Number.isFinite(communitySaved)
    ? communityFinalBill + communitySaved
    : null;
  const communitySavingsPercent = billWithoutCommunity > 0
    ? (communitySaved / billWithoutCommunity) * 100
    : null;
  const emissionsReductionPercent = kpis.environmentalImpact?.value != null
    ? (1 - kpis.environmentalImpact.value) * 100
    : null;
  const communityCarbonDebt = kpis.carbonDebt?.value
    ?? kpis.upfrontCarbonDebt?.value
    ?? (period === "annual"
      && Number.isFinite(kpis.avoidedEmissions?.value)
      && kpis.avoidedEmissions.value > 0
      && Number.isFinite(kpis.carbonPaybackTime?.value)
      && kpis.carbonPaybackTime.value > 0
      ? kpis.avoidedEmissions.value * (kpis.carbonPaybackTime.value / 12)
      : null);
  const p2pSurplusPercent = p2pSurplus == null ? null : p2pSurplus * 100;
  const otherSurplusPercent = p2pSurplusPercent == null ? null : 100 - p2pSurplusPercent;

  const displayPeriods = periods.filter(item => item.id !== "annual");
  const coverageData = displayPeriods.map(item => {
    const periodKpis = item.kpis ?? {};
    const periodGrid = (periodKpis.gridDependency?.value ?? 0) * 100;
    const periodOwn = (periodKpis.selfSufficiency?.value ?? 0) * 100;
    const periodP2p = Math.max(0, 100 - periodGrid - periodOwn);
    const periodLoad = periodKpis.totalLoad?.value;

    return {
      id: item.id,
      label: item.label,
      totalLoad: periodLoad,
      grid: periodGrid,
      own: periodOwn,
      p2p: periodP2p,
      gridKwh: periodLoad != null ? (periodLoad * periodGrid) / 100 : null,
      ownKwh: periodLoad != null ? (periodLoad * periodOwn) / 100 : null,
      p2pKwh: periodLoad != null ? (periodLoad * periodP2p) / 100 : null
    };
  });

  const coverageTickCount = 5;
  const getNiceCoverageStep = value => {
    if (value <= 0) return 1;
    const magnitude = 10 ** Math.floor(Math.log10(value));
    const fraction = value / magnitude;
    const niceFraction = [1, 2, 2.5, 5, 10].find(step => step >= fraction) ?? 10;
    return niceFraction * magnitude;
  };

  const maxTotalLoad = Math.max(0, ...coverageData.map(item => item.totalLoad ?? 0));
  const hasTotalLoad = coverageData.some(item => item.totalLoad != null);
  const coverageTickSize = getNiceCoverageStep(maxTotalLoad / coverageTickCount);
  const coverageTickIntervals = maxTotalLoad > 0
    ? Math.ceil(maxTotalLoad / coverageTickSize)
    : coverageTickCount;
  const chartScale = coverageTickSize * coverageTickIntervals;
  const coverageTickFractionDigits = coverageTickSize < 0.1
    ? 3
    : coverageTickSize < 1 ? 2 : 0;
  const coverageTicks = Array.from({ length: coverageTickIntervals + 1 }, (_, index) => ({
    value: coverageTickSize * index,
    position: 100 - (index / coverageTickIntervals) * 100
  }));

  const selectedCoverage = coverageData.find(item => item.id === selectedCoveragePeriodId);

  const monthIndex = label => MONTH_ORDER.indexOf(String(label).trim().slice(0, 3).toLowerCase());

  const billRows = displayPeriods
    .map(item => {
      const billWith = item.kpis?.totalFinalBill?.value;
      const saved = item.kpis?.totalSaved?.value;
      const billWithout = billWith != null && saved != null ? billWith + saved : null;
      return [item.label, billWithout, billWith ?? null, saved ?? null];
    })
    .filter(row => periodType !== "month" || MONTH_ORDER.includes(String(row[0]).trim().slice(0, 3).toLowerCase()));

  const sortedMonthlyBills = [...billRows].sort((a, b) => {
    let result = 0;
    if (billSort.key === null || billSort.key === 0) {
      if (periodType === "month") {
        result = monthIndex(a[0]) - monthIndex(b[0]);
      } else if (billSort.key === 0) {
        result = String(a[0]).localeCompare(String(b[0]), undefined, { numeric: true });
      }
    } else {
      const av = a[billSort.key];
      const bv = b[billSort.key];
      if (av == null || bv == null) {
        result = av == null ? (bv == null ? 0 : 1) : -1;
      } else {
        result = av - bv;
      }
    }

    return billSort.key === null || billSort.direction === "asc" ? result : -result;
  });

  const sumBillColumn = column => (
    billRows.length > 0 && billRows.every(row => Number.isFinite(row[column]))
      ? billRows.reduce((total, row) => total + row[column], 0)
      : null
  );

  const totalBillWithCommunity = sumBillColumn(2);
  const totalSaved = sumBillColumn(3);
  const totalBillWithoutCommunity = (
    totalBillWithCommunity != null && totalSaved != null
      ? totalBillWithCommunity + totalSaved
      : null
  );

  const hasFullYear = periodType === "month"
    && billRows.length === MONTH_ORDER.length
    && MONTH_ORDER.every(month => billRows.some(row => monthIndex(row[0]) === MONTH_ORDER.indexOf(month)));
  const billTotalLabel = hasFullYear ? "Annual total" : "Total for displayed periods";

  const toggleBillSort = key => {
    setBillSort(current => {
      if (current.key !== key) return { key, direction: "asc" };
      if (current.direction === "asc") return { key, direction: "desc" };
      return { key: null, direction: "asc" };
    });
  };

  const showCoverageTooltip = (event, item, segment) => {
    const column = event.currentTarget.closest(".stack-column");
    const rect = column.getBoundingClientRect();
    setHoveredCoverage({
      periodId: item.id,
      periodLabel: item.label,
      totalLoad: item.totalLoad,
      activeLabel: segment.label,
      color: segment.color,
      segments: [
        { label: "Own resources", value: item.own, quantity: item.ownKwh, color: colors.own },
        { label: "P2P exchange", value: item.p2p, quantity: item.p2pKwh, color: colors.p2p },
        { label: "Grid", value: item.grid, quantity: item.gridKwh, color: colors.grid }
      ]
    });
    setCoverageMousePosition({
      x: event.clientX - rect.left,
      y: event.clientY - rect.top
    });
  };

  return (
    <main className="page-width results-page community-results-page">
      <ResultsPageHeader
        period={period}
        onPeriodChange={setPeriod}
        alternative={alternative}
        onAlternativeChange={setAlternative}
        experiments={experiments}
        loadingExperiments={loadingExperiments}
        simulationId={simulationId}
        simulationName={simulationName}
        periods={periods}
      />
      <ResultsTabs />

      {loading && (
        <div className="results-status" role="status">
          <span className="results-status-spinner" aria-hidden="true" />
          <span>Loading scenario results...</span>
        </div>
      )}
      {error && <p className="results-error" role="alert">{error}</p>}

      {!loading && !error && (
        <>
          <div className="jump-links">
            <span>Go to</span>
            {[
              { label: "Energy", id: "energy", color: colors.energy },
              { label: "Economics", id: "economics", color: colors.economic },
              { label: "Social", id: "social", color: colors.social },
              { label: "Environmental", id: "environmental", color: colors.environmental }
            ].map(section => (
              <button
                key={section.id}
                type="button"
                style={{ "--section-color": section.color }}
                onClick={() => scrollTo(section.id)}
              >
                {section.label}
              </button>
            ))}
          </div>

          <section className="summary-grid">
            <IndicatorCard
              section="energy"
              title="Self-sufficiency"
              description="Own-generation coverage"
              value={kpis.selfSufficiency ? `${(kpis.selfSufficiency.value * 100).toFixed(1)} %` : "—"}
              className="summary-card"
              icon={<BatteryCharging size={14} strokeWidth={2} />}
              info={
                <>
                  <p>Total community demand covered by locally generated energy, either consumed directly or stored in batteries.</p>
                  <p>Higher values mean less dependence on external electricity.</p>
                </>
              }
            />
            <IndicatorCard
              section="economics"
              title="Total saved"
              description={`${periodDisplayLabel} community savings`}
              value={kpis.totalSaved ? `${kpis.totalSaved.value.toFixed(0)} €` : "—"}
              className="summary-card"
              icon={<CircleDollarSign size={14} strokeWidth={2} />}
              info="Savings achieved by the community compared with purchasing all consumed electricity from the grid."
            />
            <IndicatorCard
              section="social"
              title="Fairness index"
              description="Savings distribution equity"
              value={kpis.fairness ? kpis.fairness.value.toFixed(3) : "—"}
              className="summary-card"
              icon={<Users size={14} strokeWidth={2} />}
              info={
                <>
                  <p>Compares members' savings per unit of generation.</p>
                  <p>Values closer to 1 indicate a more even distribution, while lower values indicate greater differences.</p>
                </>
              }
            />
            <IndicatorCard
              section="environmental"
              title="Avoided emissions"
              description={period === "annual"
                ? "Net annual CO₂-eq reduction"
                : `Net CO₂-eq reduction in ${selectedPeriodLabel || "the selected period"}`}
              value={kpis.avoidedEmissions ? `${kpis.avoidedEmissions.value.toFixed(0)} kg` : "—"}
              className="summary-card"
              icon={<Leaf size={14} strokeWidth={2} />}
              info={
                <p>Net CO₂-equivalent emissions avoided after accounting for grid imports and equipment emissions.</p>
              }
            />
          </section>

          <section id="energy" className="result-section">
            <SectionHeading title="Energy" color={colors.energy} />
            <div className="energy-cards">
              <IndicatorCard
                section="energy"
                title="Community electricity consumption"
                description={`${selectedPeriodLabel} consumption coverage by energy source`}
                info={
                  <p>Shows how total community electricity demand is covered by own resources, grid imports and P2P energy exchanges.</p>
                }
              >
                <div className="donut-card-content">
                  <DonutChart
                    totalConsumption={formatNumber(totalLoad, 1)}
                    label="TOTAL kWh"
                    segments={[
                      {
                        label: "Own resources",
                        value: ownResources,
                        quantity: formatNumber(totalLoad != null ? (totalLoad * ownResources) / 100 : null, 1),
                        color: colors.own
                      },
                      {
                        label: "Grid",
                        value: grid,
                        quantity: formatNumber(totalLoad != null ? (totalLoad * grid) / 100 : null, 1),
                        color: colors.grid
                      },
                      {
                        label: "P2P exchange",
                        value: p2p,
                        quantity: formatNumber(totalLoad != null ? (totalLoad * p2p) / 100 : null, 1),
                        color: colors.p2p
                      }
                    ]}
                  />

                  <Legend items={[
                    {
                      label: "Own resources",
                      value: `${ownResources.toFixed(1)} %`,
                      color: colors.own
                    },
                    {
                      label: "Grid",
                      value: `${grid.toFixed(1)} %`,
                      color: colors.grid
                    },
                    {
                      label: "P2P exchange",
                      value: `${p2p.toFixed(1)} %`,
                      color: colors.p2p
                    }
                  ]} />
                </div>
              </IndicatorCard>

              <IndicatorCard
                section="energy"
                title="Community direct self-consumption"
                description="Generated energy consumed directly by its owners"
                className="direct-self-consumption-card"
                value={kpis.selfConsumption?.value != null
                  ? `${(kpis.selfConsumption.value * 100).toFixed(1)} %`
                  : "—"}
                info={
                  <>
                    <p>Share of community generation consumed directly, without battery storage.</p>
                    <p>Higher values mean more generated energy is used locally.</p>
                  </>
                }
              >
                <div className="meter">
                  <span
                    style={{
                      width: kpis.selfConsumption?.value != null
                        ? `${Math.min(100, Math.max(0, kpis.selfConsumption.value * 100)).toFixed(1)}%`
                        : "0%"
                    }}
                  />
                </div>
              </IndicatorCard>

              <IndicatorCard
                section="energy"
                title="Community surplus distribution"
                description="Distribution of excess generated electricity"
                info="Shows how the community's surplus electricity is distributed between P2P energy exchanges and exports to the grid."
              >
                <div className="donut-card-content">
                  <DonutChart
                    totalConsumption={formatNumber(totalEnergySurplus, 1)}
                    label="SURPLUS kWh"
                    segments={[
                      {
                        label: "P2P exchange",
                        value: p2pSurplusPercent,
                        quantity: formatNumber(
                          totalEnergySurplus != null && p2pSurplus != null
                            ? totalEnergySurplus * p2pSurplus
                            : null,
                          1
                        ),
                        color: colors.p2p
                      },
                      {
                        label: "Grid export",
                        value: otherSurplusPercent,
                        quantity: formatNumber(
                          totalEnergySurplus != null && p2pSurplus != null
                            ? totalEnergySurplus * (1 - p2pSurplus)
                            : null,
                          1
                        ),
                        color: colors.grid
                      }
                    ]}
                  />

                  <Legend items={[
                    {
                      label: "P2P exchange",
                      value: p2pSurplusPercent != null ? `${p2pSurplusPercent.toFixed(1)} %` : "—",
                      color: colors.p2p
                    },
                    {
                      label: "Grid export",
                      value: otherSurplusPercent != null ? `${otherSurplusPercent.toFixed(1)} %` : "—",
                      color: colors.grid
                    }
                  ]} />
                </div>
              </IndicatorCard>
            </div>

            {period === "annual" && coverageData.length > 0 && (
              <IndicatorCard
                section="energy"
                title="Monthly consumption coverage"
                description="Share of community consumption covered by each energy source in every month"
                className="chart-card"
                info="Hover over a bar to inspect its full breakdown. Click a period to pin its consumption details below."
              >
                <div className="chart-heading">
                  <Legend items={[
                    { label: "Own resources", color: colors.own },
                    { label: "P2P exchange", color: colors.p2p },
                    { label: "Grid", color: colors.grid }
                  ]} />
                </div>
                <div className="coverage-chart-layout" role="group" aria-label="Consumption coverage by period">
                  <div className="coverage-y-axis-title">Total demand (kWh)</div>
                  <div className="coverage-y-axis" aria-label="Total load in kilowatt-hours">
                    {coverageTicks.map(tick => (
                      <span
                        className="coverage-y-tick"
                        key={tick.position}
                        style={{ top: `${tick.position}%` }}
                      >
                        {hasTotalLoad
                          ? tick.value.toLocaleString("en-GB", {
                            maximumFractionDigits: coverageTickFractionDigits
                          })
                          : "—"}
                      </span>
                    ))}
                  </div>
                  <div className="coverage-chart-main">
                    <div className="coverage-plot">
                      <div className="coverage-gridlines" aria-hidden="true">
                        {coverageTicks.map(tick => (
                          <span
                            className="coverage-gridline"
                            key={tick.position}
                            style={{ top: `${tick.position}%` }}
                          />
                        ))}
                      </div>
                      {coverageData.map((item, index) => {
                        const segments = [
                          { label: "Own resources", value: item.own, quantity: item.ownKwh, color: colors.own },
                          { label: "P2P exchange", value: item.p2p, quantity: item.p2pKwh, color: colors.p2p },
                          { label: "Grid", value: item.grid, quantity: item.gridKwh, color: colors.grid }
                        ];
                        const isRightAligned = index >= coverageData.length / 2;
                        const barHeight = item.totalLoad != null && chartScale > 0
                          ? Math.max(0, (item.totalLoad / chartScale) * 100)
                          : 0;
                        const isSelected = selectedCoveragePeriodId === item.id;

                        return (
                          <div
                            className={`stack-column${hoveredCoverage?.periodId === item.id ? " is-hovered" : ""}${isSelected ? " is-selected" : ""}`}
                            key={item.id}
                            role="button"
                            tabIndex={0}
                            aria-pressed={isSelected}
                            aria-label={`Select ${item.label}; total consumption ${formatNumber(item.totalLoad, 1)} kWh`}
                            onClick={() => setSelectedCoveragePeriodId(prev => (prev === item.id ? null : item.id))}
                            onKeyDown={event => {
                              if (event.key === "Enter" || event.key === " ") {
                                event.preventDefault();
                                setSelectedCoveragePeriodId(prev => (prev === item.id ? null : item.id));
                              }
                            }}
                          >
                            <div className="stack-bars" style={{ height: `${barHeight}%` }}>
                              {segments.map(segment => (
                                <i
                                  key={segment.label}
                                  style={{ height: `${segment.value}%`, background: segment.color }}
                                  onMouseEnter={event => showCoverageTooltip(event, item, segment)}
                                  onMouseMove={event => showCoverageTooltip(event, item, segment)}
                                  onMouseLeave={() => setHoveredCoverage(null)}
                                />
                              ))}
                            </div>

                            {hoveredCoverage?.periodId === item.id && (
                              <div
                                className={`donut-tooltip coverage-tooltip coverage-rich-tooltip${isRightAligned ? " is-right-aligned" : ""}`}
                                style={{
                                  "--tooltip-color": hoveredCoverage.color,
                                  left: isRightAligned ? "auto" : `${coverageMousePosition.x}px`,
                                  right: isRightAligned ? ".75rem" : "auto",
                                  top: `${coverageMousePosition.y}px`
                                }}
                              >
                                <div className="coverage-tooltip-header">
                                  <strong>{hoveredCoverage.periodLabel}</strong>
                                  <span>{formatNumber(hoveredCoverage.totalLoad, 1)} kWh</span>
                                </div>
                                <div className="coverage-tooltip-list">
                                  {hoveredCoverage.segments.map(seg => (
                                    <div
                                      key={seg.label}
                                      className={`coverage-tooltip-row${seg.label === hoveredCoverage.activeLabel ? " is-active" : ""}`}
                                    >
                                      <i style={{ background: seg.color }} />
                                      <span>{seg.label}</span>
                                      <b>
                                        {seg.value.toFixed(1)}% ({formatNumber(seg.quantity, 1)} kWh)
                                      </b>
                                    </div>
                                  ))}
                                </div>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                    <div
                      className="coverage-period-labels"
                      style={{ gridTemplateColumns: `repeat(${Math.max(coverageData.length, 1)}, minmax(0, 1fr))` }}
                    >
                      {coverageData.map(item => (
                        <span
                          className={selectedCoveragePeriodId === item.id ? "is-selected" : ""}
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
                {selectedCoverage && (
                  <div className="coverage-selected-bar" role="status">
                    <div className="coverage-selected-metrics">
                      <span>
                        <strong>{selectedCoverage.label}:</strong>{" "}
                        {formatNumber(selectedCoverage.totalLoad, 1)} kWh total
                      </span>
                      <span className="coverage-selected-pill">
                        <i style={{ background: colors.own }} />
                        Own {selectedCoverage.own.toFixed(1)}% ({formatNumber(selectedCoverage.ownKwh, 1)} kWh)
                      </span>
                      <span className="coverage-selected-pill">
                        <i style={{ background: colors.p2p }} />
                        P2P {selectedCoverage.p2p.toFixed(1)}% ({formatNumber(selectedCoverage.p2pKwh, 1)} kWh)
                      </span>
                      <span className="coverage-selected-pill">
                        <i style={{ background: colors.grid }} />
                        Grid {selectedCoverage.grid.toFixed(1)}% ({formatNumber(selectedCoverage.gridKwh, 1)} kWh)
                      </span>
                    </div>
                    <button
                      type="button"
                      className="coverage-inspect-btn"
                      onClick={() => setPeriod(selectedCoverage.id)}
                    >
                      View {selectedCoverage.label}
                      <ArrowUpRight size={14} strokeWidth={2} />
                    </button>
                  </div>
                )}
              </IndicatorCard>
            )}
          </section>

          <section id="economics" className="result-section">
            <SectionHeading title="Economics" color={colors.economic} />
            <div className="economics-summary-grid">
              <IndicatorCard
                section="economics"
                title="Community final electricity bill"
                className="bill-comparison-card"
                description={period === "annual"
                  ? "Total net electricity cost for the community over the year"
                  : `Total net electricity cost for the community in ${selectedPeriodLabel || "the selected period"}`}
                value={formatEuro(communityFinalBill)}
                info="Community's net electricity cost accounting for grid and P2P electricity purchases minus revenue from electricity sold."
              >
                {communitySavingsPercent != null && (
                  <div className="bill-savings-section">
                    <hr />
                    <strong className="bill-savings-result">
                      {Math.abs(communitySavingsPercent) < 0.05
                        ? "About the same as without the community"
                        : `${Math.abs(communitySavingsPercent).toFixed(1)}% ${communitySaved < 0 ? "higher" : "lower"} than without the community`}
                    </strong>
                  </div>
                )}
              </IndicatorCard>

              <IndicatorCard
                section="economics"
                title="Total saved"
                description={`${periodDisplayLabel} community savings`}
                value={formatEuro(kpis.totalSaved?.value)}
                info="Savings achieved by the community compared with purchasing all consumed electricity from the grid."
              >
                <hr />
                <div className="households-equivalence">
                  <span className="households-icon" aria-hidden="true">
                    <Home size={18} strokeWidth={2} />
                  </span>
                  <div className="households-copy">
                    <p className="card-description">Equivalent to the grid-only electricity costs for</p>
                    <strong className="households-number">
                      {kpis.baselinePovertyHelp?.value != null
                        ? `${kpis.baselinePovertyHelp.value.toFixed(1)} average households`
                        : "—"}
                    </strong>
                  </div>
                </div>
              </IndicatorCard>
            </div>

            {period === "annual" && billRows.length > 0 && (
              <IndicatorCard
                section="economics"
                title="Monthly electricity bill comparison"
                description="Comparison of electricity costs with and without the community across each month."
                className="table-card"
                info="Compares the estimated electricity costs without the community with the actual costs under the community energy-sharing model. The difference represents the savings achieved in each period."
              >
                <div className="table-scroll">
                  <table className="results-table bill-comparison-table">
                    <thead>
                      <tr>
                        {[
                          { label: periodType === "month" ? "Month" : periodType === "season" ? "Season" : "Period", key: 0 },
                          { label: "Bill without community", key: 1 },
                          { label: "Bill with community", key: 2 },
                          { label: "Saved", key: 3 }
                        ].map(col => {
                          const isAsc = billSort.key === col.key && billSort.direction === "asc";
                          const isDesc = billSort.key === col.key && billSort.direction === "desc";
                          return (
                            <th
                              key={col.key}
                              aria-sort={isAsc ? "ascending" : isDesc ? "descending" : "none"}
                            >
                              <button
                                type="button"
                                className="table-sort-heading-btn"
                                onClick={() => toggleBillSort(col.key)}
                                title={`Sort by ${col.label}`}
                              >
                                <span>{col.label}</span>
                                <span className="table-sort-triangles" aria-hidden="true">
                                  <span className={`table-sort-triangle${isAsc ? " is-active" : ""}`}>▲</span>
                                  <span className={`table-sort-triangle${isDesc ? " is-active" : ""}`}>▼</span>
                                </span>
                              </button>
                            </th>
                          );
                        })}
                      </tr>
                    </thead>
                    <tbody>
                      {sortedMonthlyBills.map((row, index) => {
                        const isNegativeSaving = Number.isFinite(row[3]) && row[3] < 0;
                        return (
                          <tr key={`${row[0]}-${index}`}>
                            <td>{row[0]}</td>
                            <td>{formatEuro(row[1])}</td>
                            <td>{formatEuro(row[2])}</td>
                            <td className={`saving-cell${isNegativeSaving ? " is-negative" : ""}`}>
                              {formatEuro(row[3])}
                            </td>
                          </tr>
                        );
                      })}
                      <tr className="total-row">
                        <td>{billTotalLabel}</td>
                        <td>{formatEuro(totalBillWithoutCommunity)}</td>
                        <td>{formatEuro(totalBillWithCommunity)}</td>
                        <td className={`saving-cell${Number.isFinite(totalSaved) && totalSaved < 0 ? " is-negative" : ""}`}>
                          {formatEuro(totalSaved)}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </IndicatorCard>
            )}

            <div className="economics-subsection">
              <div className="economics-subsection-heading">
                <h3>Return on investment</h3>
              </div>

              <div className="economics-summary-grid roi-summary-grid">
                <IndicatorCard
                  section="economics"
                  title="Total invested"
                  description="Total investment in community energy assets"
                  value={formatEuro(kpis.totalInvested?.value)}
                  info="Upfront cost of installed generation and battery capacity."
                />

                <IndicatorCard
                  section="economics"
                  title="Community profit"
                  description={`Return on the community investment for ${periodReference}`}
                  value={kpis.profit?.value != null
                    ? `${(kpis.profit.value * 100).toFixed(1)} %`
                    : "—"}
                  info="Indicates how much financial benefit the community generates from its investment."
                />

                <IndicatorCard
                  section="economics"
                  title="Community payback time"
                  description="Estimated time to recover the community investment"
                  value={kpis.payback?.value != null
                    ? `${(period === "annual" ? kpis.payback.value : kpis.payback.value / 12).toFixed(1)} years`
                    : "—"}
                  info="Estimates how long it takes for the community to recover its initial investment, based on the profit generated over the selected period."
                />
              </div>
            </div>
          </section>

          <section id="social" className="result-section">
            <SectionHeading title="Social" color={colors.social} />
            <div className="two-cards">
              <IndicatorCard
                section="social"
                title="Fairness index"
                description="Equity in the distribution of community savings"
                value={kpis.fairness?.value != null
                  ? kpis.fairness.value.toFixed(3)
                  : "—"}
                info={
                  <>
                    <p>Compares members' savings per unit of generation.</p>
                    <p>Values closer to 1 indicate a more even distribution, while lower values indicate greater differences.</p>
                  </>
                }
              >
                <div className="meter">
                  <span
                    style={{
                      width: kpis.fairness?.value != null
                        ? `${Math.min(100, Math.max(0, kpis.fairness.value * 100)).toFixed(1)}%`
                        : "0%"
                    }}
                  />
                </div>
              </IndicatorCard>

              <IndicatorCard
                section="social"
                title="Self-sufficiency gap"
                description="Difference between the most and least self-sufficient participant"
                value={kpis.selfSufficiencyGap?.value != null
                  ? `${(kpis.selfSufficiencyGap.value * 100).toFixed(1)} pp`
                  : "—"}
                info="Gap between the highest and lowest member self-sufficiency. Smaller gaps mean more similar self-sufficiency."
              />
            </div>
          </section>

          <section id="environmental" className="result-section">
            <SectionHeading title="Environmental" color={colors.environmental} />
            <div className="two-cards">
              <IndicatorCard
                section="environmental"
                title="Avoided emissions"
                description={period === "annual"
                  ? "Net annual CO₂-equivalent reduction"
                  : `Net CO₂-equivalent reduction in ${selectedPeriodLabel || "the selected period"}`}
                className="emissions-card"
                value={kpis.avoidedEmissions?.value != null
                  ? `${kpis.avoidedEmissions.value.toLocaleString("en-GB", { maximumFractionDigits: 0 })} kg`
                  : "—"}
                info={
                  <p>Net CO₂-equivalent emissions avoided after accounting for grid imports and equipment emissions.</p>
                }
              >
                <div className="emissions-explainer">
                  <strong>
                    {emissionsReductionPercent != null
                      ? `${emissionsReductionPercent.toFixed(0)}% fewer emissions than without the community.`
                      : "—"}
                  </strong>
                  <p>
                    {kpis.environmentalImpact?.value != null
                      ? `Equivalent to ${(kpis.environmentalImpact.value * 100).toFixed(0)}% of the emissions generated by purchasing all energy from the grid.`
                      : "—"}
                  </p>
                </div>
              </IndicatorCard>

              <IndicatorCard
                section="environmental"
                title="Carbon payback time"
                description="Time to offset installation emissions"
                value={kpis.carbonPaybackTime?.value != null
                  ? `${(kpis.carbonPaybackTime.value / 12).toFixed(1)} years`
                  : "—"}
                info="Estimates how long it takes for avoided emissions to offset the initial emissions generated by the equipment installation."
              >
                <div className="carbon-payback-section">
                  <hr />
                  <strong className="bill-savings-result">
                    {communityCarbonDebt != null
                      ? `To offset an upfront carbon debt of ${formatNumber(communityCarbonDebt, 0)} kg CO₂-eq`
                      : "—"}
                  </strong>
                </div>
              </IndicatorCard>
            </div>
          </section>
        </>
      )}
    </main>
  );
}