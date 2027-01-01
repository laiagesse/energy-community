import { useState, useEffect } from "react";
import { useSearchParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import ResultsTabs from "../components/ResultsTabs";
import ResultsPageHeader from "../components/ResultsPageHeader";
import SectionHeading from "../components/SectionHeading";
import DonutChart from "../components/DonutChart";
import IndicatorCard from "../components/IndicatorCard";
import { formatPeriodLabel } from "../components/CustomDropdown";
import { api } from "../api/api";
import {
  formatCurrency,
  formatEmissions,
  formatEnergy,
  formatNumber,
  formatPercent,
  formatRatioPercent,
  formatYears,
} from "../utils/formatKpi";
import { ArrowUpRight, BatteryCharging, CircleDollarSign, Home, Leaf, Users } from "lucide-react";

const MONTH_ORDER = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

const colors = {
  energy: "var(--color-energy)",
  economic: "var(--color-economic)",
  social: "var(--color-social)",
  environmental: "var(--color-environmental)",
  own: "var(--color-series-own)",
  p2p: "var(--color-series-p2p)",
  grid: "var(--color-series-grid)",
};

function Legend({ items }) {
  return (
    <div className="chart-legend">
      {items.map((item) => (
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
  const { t, i18n } = useTranslation();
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
  const [coverageMousePosition, setCoverageMousePosition] = useState({ x: 0, y: 0 });

  useEffect(() => {
    let cancelled = false;

    const fetchExperiments = async () => {
      if (!simulationId) {
        setSimulationName("");
        setExperiments([]);
        setAlternative("");
        setLoadingExperiments(false);
        setLoading(false);
        setError("results.errors.noSimulation");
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
          setError("results.errors.noScenarios");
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
            setPeriod((current) =>
              data.periods.some((item) => item.id === current)
                ? current
                : data.periods.find((item) => item.id === "annual")?.id ?? data.periods[0].id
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

  const lang = i18n.language;
  const periodType = communityData?.period_type ?? null;
  const periods = communityData?.periods ?? [];
  const selectedPeriodData = periods.find((item) => item.id === period);
  const selectedPeriodLabel = selectedPeriodData ? formatPeriodLabel(selectedPeriodData, t) : "";
  const periodReference =
    period === "annual" ? t("common.theYear") : selectedPeriodLabel || t("common.theSelectedPeriod");
  const periodDisplayLabel =
    period === "annual" ? t("common.annual") : selectedPeriodLabel || t("common.selectedPeriod");
  const kpis = selectedPeriodData?.kpis ?? {};

  const scrollTo = (id) =>
    document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });

  const ownResources = (kpis.selfSufficiency?.value ?? 0) * 100;
  const grid = (kpis.gridDependency?.value ?? 0) * 100;
  const p2p = Math.max(0, 100 - ownResources - grid);
  const totalLoad = kpis.totalLoad?.value;
  const totalEnergySurplus = kpis.energySurplus?.value;
  const p2pSurplus = kpis.p2pSurplus?.value;
  const gridExport = p2pSurplus == null ? null : Math.max(0, 1 - p2pSurplus);
  const p2pSurplusPercent = p2pSurplus == null ? null : p2pSurplus * 100;
  const otherSurplusPercent = gridExport == null ? null : gridExport * 100;

  const communityFinalBill = kpis.totalFinalBill?.value;
  const communitySaved = kpis.totalSaved?.value;
  const billWithoutCommunity =
    Number.isFinite(communityFinalBill) && Number.isFinite(communitySaved)
      ? communityFinalBill + communitySaved
      : null;
  const communitySavingsPercent =
    billWithoutCommunity > 0 ? (communitySaved / billWithoutCommunity) * 100 : null;
  const emissionsReductionPercent =
    kpis.environmentalImpact?.value != null
      ? (1 - kpis.environmentalImpact.value) * 100
      : null;
  const communityCarbonDebt = kpis.carbonDebt?.value ?? null;

  const ownLabel = t("common.ownResources");
  const p2pLabel = t("common.p2pExchange");
  const gridLabel = t("common.grid");
  const gridExportLabel = t("common.gridExport");

  const displayPeriods = periods.filter((item) => item.id !== "annual");
  const coverageData = displayPeriods.map((item) => {
    const periodKpis = item.kpis ?? {};
    const periodGrid = (periodKpis.gridDependency?.value ?? 0) * 100;
    const periodOwn = (periodKpis.selfSufficiency?.value ?? 0) * 100;
    const periodP2p = Math.max(0, 100 - periodGrid - periodOwn);
    const periodLoad = periodKpis.totalLoad?.value;
    const localizedLabel = formatPeriodLabel(item, t);
    const shortLabel = periodType === "month" ? formatPeriodLabel(item, t, true) : localizedLabel;

    return {
      id: item.id,
      rawLabel: item.label,
      label: localizedLabel,
      shortLabel,
      totalLoad: periodLoad,
      grid: periodGrid,
      own: periodOwn,
      p2p: periodP2p,
      gridKwh: periodLoad != null ? (periodLoad * periodGrid) / 100 : null,
      ownKwh: periodLoad != null ? (periodLoad * periodOwn) / 100 : null,
      p2pKwh: periodLoad != null ? (periodLoad * periodP2p) / 100 : null,
    };
  });

  const coverageTickCount = 5;
  const getNiceCoverageStep = (value) => {
    if (value <= 0) return 1;
    const magnitude = 10 ** Math.floor(Math.log10(value));
    const fraction = value / magnitude;
    const niceFraction = [1, 2, 2.5, 5, 10].find((step) => step >= fraction) ?? 10;
    return niceFraction * magnitude;
  };

  const maxTotalLoad = Math.max(0, ...coverageData.map((item) => item.totalLoad ?? 0));
  const hasTotalLoad = coverageData.some((item) => item.totalLoad != null);
  const coverageTickSize = getNiceCoverageStep(maxTotalLoad / coverageTickCount);
  const coverageTickIntervals =
    maxTotalLoad > 0 ? Math.ceil(maxTotalLoad / coverageTickSize) : coverageTickCount;
  const chartScale = coverageTickSize * coverageTickIntervals;
  const coverageTickFractionDigits = coverageTickSize < 0.1 ? 2 : coverageTickSize < 1 ? 1 : 0;
  const coverageTicks = Array.from({ length: coverageTickIntervals + 1 }, (_, index) => ({
    value: coverageTickSize * index,
    position: 100 - (index / coverageTickIntervals) * 100,
  }));

  const selectedCoverage = coverageData.find((item) => item.id === selectedCoveragePeriodId);
  const monthIndex = (label) => MONTH_ORDER.indexOf(String(label).trim().slice(0, 3).toLowerCase());

  const billRows = displayPeriods
    .map((item) => {
      const billWith = item.kpis?.totalFinalBill?.value;
      const saved = item.kpis?.totalSaved?.value;
      const billWithout = billWith != null && saved != null ? billWith + saved : null;
      return {
        rawLabel: item.label,
        label: formatPeriodLabel(item, t),
        values: [billWithout, billWith ?? null, saved ?? null],
      };
    })
    .filter(
      (row) => periodType !== "month" || MONTH_ORDER.includes(String(row.rawLabel).trim().slice(0, 3).toLowerCase())
    );

  const sortedMonthlyBills = [...billRows].sort((a, b) => {
    let result = 0;
    if (billSort.key === null || billSort.key === 0) {
      if (periodType === "month") {
        result = monthIndex(a.rawLabel) - monthIndex(b.rawLabel);
      } else if (billSort.key === 0) {
        result = String(a.label).localeCompare(String(b.label), undefined, { numeric: true });
      }
    } else {
      const av = a.values[billSort.key - 1];
      const bv = b.values[billSort.key - 1];
      if (av == null || bv == null) {
        result = av == null ? (bv == null ? 0 : 1) : -1;
      } else {
        result = av - bv;
      }
    }

    return billSort.key === null || billSort.direction === "asc" ? result : -result;
  });

  const sumBillColumn = (idx) =>
    billRows.length > 0 && billRows.every((row) => Number.isFinite(row.values[idx]))
      ? billRows.reduce((total, row) => total + row.values[idx], 0)
      : null;

  const totalBillWithCommunity = sumBillColumn(1);
  const totalSaved = sumBillColumn(2);
  const totalBillWithoutCommunity =
    totalBillWithCommunity != null && totalSaved != null
      ? totalBillWithCommunity + totalSaved
      : null;

  const hasFullYear =
    periodType === "month" &&
    billRows.length === MONTH_ORDER.length &&
    MONTH_ORDER.every((month) => billRows.some((row) => monthIndex(row.rawLabel) === MONTH_ORDER.indexOf(month)));
  const billTotalLabel = hasFullYear ? t("results.community.annualTotal") : t("results.community.displayedTotal");

  const toggleBillSort = (key) => {
    setBillSort((current) => {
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
        { label: ownLabel, value: item.own, quantity: item.ownKwh, color: colors.own },
        { label: p2pLabel, value: item.p2p, quantity: item.p2pKwh, color: colors.p2p },
        { label: gridLabel, value: item.grid, quantity: item.gridKwh, color: colors.grid },
      ],
    });
    setCoverageMousePosition({
      x: event.clientX - rect.left,
      y: event.clientY - rect.top,
    });
  };

  const renderedError = error ? (error.startsWith("results.") ? t(error) : error) : null;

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
          <span>{t("results.loading.scenarioResults")}</span>
        </div>
      )}
      {renderedError && (
        <p className="results-error" role="alert">
          {renderedError}
        </p>
      )}

      {!loading && !renderedError && (
        <>
          <div className="jump-links">
            <span>{t("common.goTo")}</span>
            {[
              { label: t("sections.energy.title"), id: "energy", color: colors.energy },
              { label: t("sections.economics.title"), id: "economics", color: colors.economic },
              { label: t("sections.social.title"), id: "social", color: colors.social },
              { label: t("sections.environmental.title"), id: "environmental", color: colors.environmental },
            ].map((section) => (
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
              title={t("kpis.selfSufficiency.label")}
              description={t("results.community.selfSufficiencyDesc")}
              value={kpis.selfSufficiency ? formatRatioPercent(kpis.selfSufficiency.value, lang) : "—"}
              className="summary-card"
              icon={<BatteryCharging size={14} strokeWidth={2} />}
              info={t("kpis.selfSufficiency.info")}
            />
            <IndicatorCard
              section="economics"
              title={t("kpis.totalSaved.label")}
              description={t("results.community.totalSavedDesc", { period: periodDisplayLabel })}
              value={kpis.totalSaved ? formatCurrency(kpis.totalSaved.value, lang) : "—"}
              className="summary-card"
              icon={<CircleDollarSign size={14} strokeWidth={2} />}
              info={t("kpis.totalSaved.info")}
            />
            <IndicatorCard
              section="social"
              title={t("kpis.fairness.label")}
              description={t("results.community.fairnessDesc")}
              value={kpis.fairness ? formatNumber(kpis.fairness.value, 3, lang) : "—"}
              className="summary-card"
              icon={<Users size={14} strokeWidth={2} />}
              info={t("kpis.fairness.info")}
            />
            <IndicatorCard
              section="environmental"
              title={t("kpis.avoidedEmissions.label")}
              description={
                period === "annual"
                  ? t("results.community.avoidedEmissionsAnnualDesc")
                  : t("results.community.avoidedEmissionsPeriodDesc", {
                      period: selectedPeriodLabel || t("common.theSelectedPeriod"),
                    })
              }
              value={kpis.avoidedEmissions ? formatEmissions(kpis.avoidedEmissions.value, lang) : "—"}
              className="summary-card"
              icon={<Leaf size={14} strokeWidth={2} />}
              info={t("kpis.avoidedEmissions.info")}
            />
          </section>

          <section id="energy" className="result-section">
            <SectionHeading title={t("sections.energy.title")} color={colors.energy} />
            <div className="energy-cards">
              <IndicatorCard
                section="energy"
                title={t("kpis.totalLoad.label")}
                description={t("results.community.consumptionDesc", { period: selectedPeriodLabel })}
                info={t("kpis.totalLoad.info")}
              >
                <div className="donut-card-content">
                  <DonutChart
                    totalConsumption={formatNumber(totalLoad, 1, lang)}
                    label={t("results.charts.totalKwh")}
                    segments={[
                      {
                        label: ownLabel,
                        value: ownResources,
                        quantity: formatNumber(totalLoad != null ? (totalLoad * ownResources) / 100 : null, 1, lang),
                        color: colors.own,
                      },
                      {
                        label: gridLabel,
                        value: grid,
                        quantity: formatNumber(totalLoad != null ? (totalLoad * grid) / 100 : null, 1, lang),
                        color: colors.grid,
                      },
                      {
                        label: p2pLabel,
                        value: p2p,
                        quantity: formatNumber(totalLoad != null ? (totalLoad * p2p) / 100 : null, 1, lang),
                        color: colors.p2p,
                      },
                    ]}
                  />

                  <Legend
                    items={[
                      { label: ownLabel, value: formatPercent(ownResources, lang), color: colors.own },
                      { label: gridLabel, value: formatPercent(grid, lang), color: colors.grid },
                      { label: p2pLabel, value: formatPercent(p2p, lang), color: colors.p2p },
                    ]}
                  />
                </div>
              </IndicatorCard>

              <IndicatorCard
                section="energy"
                title={t("kpis.selfConsumption.label")}
                description={t("results.community.directSelfConsumptionDesc")}
                className="direct-self-consumption-card"
                value={
                  kpis.selfConsumption?.value != null
                    ? formatRatioPercent(kpis.selfConsumption.value, lang)
                    : "—"
                }
                info={t("kpis.selfConsumption.info")}
              >
                <div className="meter">
                  <span
                    style={{
                      width:
                        kpis.selfConsumption?.value != null
                          ? `${Math.min(100, Math.max(0, kpis.selfConsumption.value * 100)).toFixed(1)}%`
                          : "0%",
                    }}
                  />
                </div>
              </IndicatorCard>

              <IndicatorCard
                section="energy"
                title={t("kpis.energySurplus.label")}
                description={t("results.community.surplusDesc")}
                info={t("kpis.p2pSurplus.info")}
              >
                <div className="donut-card-content">
                  <DonutChart
                    totalConsumption={formatNumber(totalEnergySurplus, 1, lang)}
                    label={t("results.charts.surplusKwh")}
                    segments={[
                      {
                        label: p2pLabel,
                        value: p2pSurplusPercent,
                        quantity: formatNumber(
                          totalEnergySurplus != null && p2pSurplus != null
                            ? totalEnergySurplus * p2pSurplus
                            : null,
                          1,
                          lang
                        ),
                        color: colors.p2p,
                      },
                      {
                        label: gridExportLabel,
                        value: otherSurplusPercent,
                        quantity: formatNumber(
                          totalEnergySurplus != null && gridExport != null
                            ? totalEnergySurplus * gridExport
                            : null,
                          1,
                          lang
                        ),
                        color: colors.grid,
                      },
                    ]}
                  />

                  <Legend
                    items={[
                      {
                        label: p2pLabel,
                        value: p2pSurplusPercent != null ? formatPercent(p2pSurplusPercent, lang) : "—",
                        color: colors.p2p,
                      },
                      {
                        label: gridExportLabel,
                        value: otherSurplusPercent != null ? formatPercent(otherSurplusPercent, lang) : "—",
                        color: colors.grid,
                      },
                    ]}
                  />
                </div>
              </IndicatorCard>
            </div>

            {period === "annual" && coverageData.length > 0 && (
              <IndicatorCard
                section="energy"
                title={
                  periodType === "season"
                    ? t("results.community.seasonalCoverageTitle")
                    : t("results.community.monthlyCoverageTitle")
                }
                description={
                  periodType === "season"
                    ? t("results.community.seasonalCoverageDesc")
                    : t("results.community.monthlyCoverageDesc")
                }
                className="chart-card"
                info={t("results.charts.coverageInfo")}
              >
                <div className="chart-heading">
                  <Legend
                    items={[
                      { label: ownLabel, color: colors.own },
                      { label: p2pLabel, color: colors.p2p },
                      { label: gridLabel, color: colors.grid },
                    ]}
                  />
                </div>
                <div className="coverage-chart-layout" role="group" aria-label={t("results.charts.coverageAria")}>
                  <div className="coverage-y-axis-title">{t("results.charts.totalDemand")}</div>
                  <div className="coverage-y-axis" aria-label={t("results.charts.totalDemand")}>
                    {coverageTicks.map((tick) => (
                      <span
                        className="coverage-y-tick"
                        key={tick.position}
                        style={{ top: `${tick.position}%` }}
                      >
                        {hasTotalLoad ? formatNumber(tick.value, coverageTickFractionDigits, lang) : "—"}
                      </span>
                    ))}
                  </div>
                  <div className="coverage-chart-main">
                    <div className="coverage-plot">
                      <div className="coverage-gridlines" aria-hidden="true">
                        {coverageTicks.map((tick) => (
                          <span
                            className="coverage-gridline"
                            key={tick.position}
                            style={{ top: `${tick.position}%` }}
                          />
                        ))}
                      </div>
                      {coverageData.map((item, index) => {
                        const segments = [
                          { label: ownLabel, value: item.own, quantity: item.ownKwh, color: colors.own },
                          { label: p2pLabel, value: item.p2p, quantity: item.p2pKwh, color: colors.p2p },
                          { label: gridLabel, value: item.grid, quantity: item.gridKwh, color: colors.grid },
                        ];
                        const isRightAligned = index >= coverageData.length / 2;
                        const barHeight =
                          item.totalLoad != null && chartScale > 0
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
                            aria-label={`${item.label}: ${formatEnergy(item.totalLoad, lang)}`}
                            onClick={() =>
                              setSelectedCoveragePeriodId((prev) => (prev === item.id ? null : item.id))
                            }
                            onKeyDown={(event) => {
                              if (event.key === "Enter" || event.key === " ") {
                                event.preventDefault();
                                setSelectedCoveragePeriodId((prev) => (prev === item.id ? null : item.id));
                              }
                            }}
                          >
                            <div className="stack-bars" style={{ height: `${barHeight}%` }}>
                              {segments.map((segment) => (
                                <i
                                  key={segment.label}
                                  style={{ height: `${segment.value}%`, background: segment.color }}
                                  onMouseEnter={(event) => showCoverageTooltip(event, item, segment)}
                                  onMouseMove={(event) => showCoverageTooltip(event, item, segment)}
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
                                  top: `${coverageMousePosition.y}px`,
                                }}
                              >
                                <div className="coverage-tooltip-header">
                                  <strong>{hoveredCoverage.periodLabel}</strong>
                                  <span>{formatEnergy(hoveredCoverage.totalLoad, lang)}</span>
                                </div>
                                <div className="coverage-tooltip-list">
                                  {hoveredCoverage.segments.map((seg) => (
                                    <div
                                      key={seg.label}
                                      className={`coverage-tooltip-row${seg.label === hoveredCoverage.activeLabel ? " is-active" : ""}`}
                                    >
                                      <i style={{ background: seg.color }} />
                                      <span>{seg.label}</span>
                                      <b>
                                        {formatPercent(seg.value, lang)} ({formatEnergy(seg.quantity, lang)})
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
                      style={{
                        gridTemplateColumns: `repeat(${Math.max(coverageData.length, 1)}, minmax(0, 1fr))`,
                      }}
                    >
                      {coverageData.map((item) => (
                        <span
                          className={selectedCoveragePeriodId === item.id ? "is-selected" : ""}
                          key={item.id}
                          title={item.label}
                        >
                          {item.shortLabel}
                        </span>
                      ))}
                    </div>
                    <div className="coverage-x-axis-title">{t("results.charts.period")}</div>
                  </div>
                </div>
                {selectedCoverage && (
                  <div className="coverage-selected-bar" role="status">
                    <div className="coverage-selected-metrics">
                      <span>
                        <strong>{selectedCoverage.label}:</strong> {formatEnergy(selectedCoverage.totalLoad, lang)}
                      </span>
                      <span className="coverage-selected-pill">
                        <i style={{ background: colors.own }} />
                        {ownLabel} {formatPercent(selectedCoverage.own, lang)} ({formatEnergy(selectedCoverage.ownKwh, lang)})
                      </span>
                      <span className="coverage-selected-pill">
                        <i style={{ background: colors.p2p }} />
                        P2P {formatPercent(selectedCoverage.p2p, lang)} ({formatEnergy(selectedCoverage.p2pKwh, lang)})
                      </span>
                      <span className="coverage-selected-pill">
                        <i style={{ background: colors.grid }} />
                        {gridLabel} {formatPercent(selectedCoverage.grid, lang)} ({formatEnergy(selectedCoverage.gridKwh, lang)})
                      </span>
                    </div>
                    <button
                      type="button"
                      className="coverage-inspect-btn"
                      onClick={() => setPeriod(selectedCoverage.id)}
                    >
                      {t("results.charts.viewPeriod", { period: selectedCoverage.label })}
                      <ArrowUpRight size={14} strokeWidth={2} />
                    </button>
                  </div>
                )}
              </IndicatorCard>
            )}
          </section>

          <section id="economics" className="result-section">
            <SectionHeading title={t("sections.economics.title")} color={colors.economic} />
            <div className="economics-summary-grid">
              <IndicatorCard
                section="economics"
                title={t("kpis.totalFinalBill.label")}
                className="bill-comparison-card"
                description={
                  period === "annual"
                    ? t("results.community.finalBillAnnualDesc")
                    : t("results.community.finalBillPeriodDesc", {
                        period: selectedPeriodLabel || t("common.theSelectedPeriod"),
                      })
                }
                value={formatCurrency(communityFinalBill, lang)}
                info={t("kpis.totalFinalBill.info")}
              >
                {communitySavingsPercent != null && (
                  <div className="bill-savings-section">
                    <hr />
                    <strong className="bill-savings-result">
                      {Math.abs(communitySavingsPercent) < 0.05
                        ? t("results.community.sameAsWithout")
                        : t("results.community.diffVsWithout", {
                            pct: formatPercent(Math.abs(communitySavingsPercent), lang),
                            direction:
                              communitySaved < 0
                                ? t("results.community.higher")
                                : t("results.community.lower"),
                          })}
                    </strong>
                  </div>
                )}
              </IndicatorCard>

              <IndicatorCard
                section="economics"
                title={t("kpis.totalSaved.label")}
                description={t("results.community.totalSavedDesc", { period: periodDisplayLabel })}
                value={formatCurrency(kpis.totalSaved?.value, lang)}
                info={t("kpis.totalSaved.info")}
              >
                <hr />
                <div className="households-equivalence">
                  <span className="households-icon" aria-hidden="true">
                    <Home size={18} strokeWidth={2} />
                  </span>
                  <div className="households-copy">
                    <p className="card-description">{t("results.community.householdsLead")}</p>
                    <strong className="households-number">
                      {kpis.baselinePovertyHelp?.value != null
                        ? `${formatNumber(kpis.baselinePovertyHelp.value, 1, lang)} ${t("common.averageHouseholds")}`
                        : "—"}
                    </strong>
                  </div>
                </div>
              </IndicatorCard>
            </div>

            {period === "annual" && billRows.length > 0 && (
              <IndicatorCard
                section="economics"
                title={
                  periodType === "season"
                    ? t("results.community.billTableSeasonalTitle")
                    : t("results.community.billTableMonthlyTitle")
                }
                description={
                  periodType === "season"
                    ? t("results.community.billTableSeasonalDesc")
                    : t("results.community.billTableMonthlyDesc")
                }
                className="table-card"
                info={t("results.community.billTableInfo")}
              >
                <div className="table-scroll">
                  <table className="results-table bill-comparison-table">
                    <thead>
                      <tr>
                        {[
                          {
                            label:
                              periodType === "month"
                                ? t("common.month")
                                : periodType === "season"
                                  ? t("common.season")
                                  : t("common.period"),
                            key: 0,
                          },
                          { label: t("results.community.billWithout"), key: 1 },
                          { label: t("results.community.billWith"), key: 2 },
                          { label: t("results.community.saved"), key: 3 },
                        ].map((col) => {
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
                                title={t("results.community.sortBy", { label: col.label })}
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
                        const isNegativeSaving = Number.isFinite(row.values[2]) && row.values[2] < 0;
                        return (
                          <tr key={`${row.rawLabel}-${index}`}>
                            <td>{row.label}</td>
                            <td>{formatCurrency(row.values[0], lang)}</td>
                            <td>{formatCurrency(row.values[1], lang)}</td>
                            <td className={`saving-cell${isNegativeSaving ? " is-negative" : ""}`}>
                              {formatCurrency(row.values[2], lang)}
                            </td>
                          </tr>
                        );
                      })}
                      <tr className="total-row">
                        <td>{billTotalLabel}</td>
                        <td>{formatCurrency(totalBillWithoutCommunity, lang)}</td>
                        <td>{formatCurrency(totalBillWithCommunity, lang)}</td>
                        <td
                          className={`saving-cell${Number.isFinite(totalSaved) && totalSaved < 0 ? " is-negative" : ""}`}
                        >
                          {formatCurrency(totalSaved, lang)}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </IndicatorCard>
            )}

            <div className="economics-subsection">
              <div className="economics-subsection-heading">
                <h3>{t("results.community.roiHeading")}</h3>
              </div>

              <div className="economics-summary-grid roi-summary-grid">
                <IndicatorCard
                  section="economics"
                  title={t("kpis.totalInvested.label")}
                  description={t("results.community.totalInvestedDesc")}
                  value={formatCurrency(kpis.totalInvested?.value, lang)}
                  info={t("kpis.totalInvested.info")}
                />

                <IndicatorCard
                  section="economics"
                  title={t("kpis.profit.label")}
                  description={t("results.community.profitDesc", { period: periodReference })}
                  value={kpis.profit?.value != null ? formatRatioPercent(kpis.profit.value, lang) : "—"}
                  info={t("kpis.profit.info")}
                />

                <IndicatorCard
                  section="economics"
                  title={t("kpis.payback.label")}
                  description={t("results.community.paybackDesc")}
                  value={
                    kpis.payback?.value != null
                      ? formatYears(
                          period === "annual" ? kpis.payback.value : kpis.payback.value / 12,
                          lang
                        )
                      : "—"
                  }
                  info={t("kpis.payback.info")}
                />
              </div>
            </div>
          </section>

          <section id="social" className="result-section">
            <SectionHeading title={t("sections.social.title")} color={colors.social} />
            <div className="two-cards">
              <IndicatorCard
                section="social"
                title={t("kpis.fairness.label")}
                description={t("results.community.fairnessDesc")}
                value={kpis.fairness?.value != null ? formatNumber(kpis.fairness.value, 3, lang) : "—"}
                info={t("kpis.fairness.info")}
              >
                <div className="meter">
                  <span
                    style={{
                      width:
                        kpis.fairness?.value != null
                          ? `${Math.min(100, Math.max(0, kpis.fairness.value * 100)).toFixed(1)}%`
                          : "0%",
                    }}
                  />
                </div>
              </IndicatorCard>

              <IndicatorCard
                section="social"
                title={t("kpis.selfSufficiencyGap.label")}
                description={t("results.community.selfSufficiencyGapDesc")}
                value={
                  kpis.selfSufficiencyGap?.value != null
                    ? `${formatNumber(kpis.selfSufficiencyGap.value * 100, 1, lang)} pp`
                    : "—"
                }
                info={t("kpis.selfSufficiencyGap.info")}
              />
            </div>
          </section>

          <section id="environmental" className="result-section">
            <SectionHeading title={t("sections.environmental.title")} color={colors.environmental} />
            <div className="two-cards">
              <IndicatorCard
                section="environmental"
                title={t("kpis.avoidedEmissions.label")}
                description={
                  period === "annual"
                    ? t("results.community.avoidedEmissionsAnnualDesc")
                    : t("results.community.avoidedEmissionsPeriodDesc", {
                        period: selectedPeriodLabel || t("common.theSelectedPeriod"),
                      })
                }
                className="emissions-card"
                value={
                  kpis.avoidedEmissions?.value != null
                    ? formatEmissions(kpis.avoidedEmissions.value, lang)
                    : "—"
                }
                info={t("kpis.avoidedEmissions.info")}
              >
                <div className="emissions-explainer">
                  <strong>
                    {emissionsReductionPercent != null
                      ? t("results.community.emissionsFewer", {
                          pct: formatPercent(emissionsReductionPercent, lang),
                        })
                      : "—"}
                  </strong>
                  <p>
                    {kpis.environmentalImpact?.value != null
                      ? t("results.community.emissionsEquivalent", {
                          pct: formatRatioPercent(kpis.environmentalImpact.value, lang),
                        })
                      : "—"}
                  </p>
                </div>
              </IndicatorCard>

              <IndicatorCard
                section="environmental"
                title={t("kpis.carbonPaybackTime.label")}
                description={t("results.community.carbonPaybackDesc")}
                value={
                  kpis.carbonPaybackTime?.value != null
                    ? formatYears(
                        period === "annual"
                          ? kpis.carbonPaybackTime.value
                          : kpis.carbonPaybackTime.value / 12,
                        lang
                      )
                    : "—"
                }
                info={t("kpis.carbonPaybackTime.info")}
              >
                <div className="carbon-payback-section">
                  <hr />
                  <strong className="bill-savings-result">
                    {communityCarbonDebt != null
                      ? t("results.community.carbonDebtNote", {
                          value: formatEmissions(communityCarbonDebt, lang),
                        })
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
