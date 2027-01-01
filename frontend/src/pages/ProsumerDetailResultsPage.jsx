import { useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Trans, useTranslation } from "react-i18next";
import {
  ArrowUpRight,
  BatteryCharging,
  Check,
  ChevronDown,
  CircleDollarSign,
  Leaf,
  Users,
} from "lucide-react";
import ResultsTabs from "../components/ResultsTabs";
import ResultsPageHeader from "../components/ResultsPageHeader";
import SectionHeading from "../components/SectionHeading";
import DonutChart from "../components/DonutChart";
import IndicatorCard from "../components/IndicatorCard";
import { formatPeriodLabel } from "../components/CustomDropdown";
import {
  formatCurrency,
  formatEmissions,
  formatEnergy,
  formatKpiValue,
  formatNumber,
  formatPercent,
  formatRatioPercent,
} from "../utils/formatKpi";
import { api } from "../api/api";

const MONTH_ORDER = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

const SECTION_COLORS = {
  energy: "var(--color-energy)",
  economics: "var(--color-economic)",
  social: "var(--color-social)",
  environmental: "var(--color-environmental)",
};

const SERIES_COLORS = {
  own: "var(--color-series-own)",
  p2p: "var(--color-series-p2p)",
  grid: "var(--color-series-grid)",
};

function getCoverageShares(own, grid) {
  const ownPercent = Math.max(0, own * 100);
  const gridPercent = Math.max(0, grid * 100);
  const p2pPercent = Math.max(0, 100 - ownPercent - gridPercent);
  const total = ownPercent + gridPercent + p2pPercent;

  return total > 0
    ? {
        own: (ownPercent / total) * 100,
        grid: (gridPercent / total) * 100,
        p2p: (p2pPercent / total) * 100,
      }
    : { own: 0, grid: 0, p2p: 0 };
}

function getP2pBreakdown(netP2p, p2pParticipation) {
  if (!Number.isFinite(p2pParticipation) && !Number.isFinite(netP2p)) {
    return {
      total: null,
      net: null,
      shared: null,
      received: null,
      sharedPercent: 0,
      receivedPercent: 0,
      roleKey: null,
    };
  }

  const total = Number.isFinite(p2pParticipation) ? Math.max(0, p2pParticipation) : 0;
  const net = Number.isFinite(netP2p) ? netP2p : 0;
  const shared = Math.max(0, (total + net) / 2);
  const received = Math.max(0, (total - net) / 2);
  const sum = shared + received;

  const threshold = 0.05;
  const roleKey =
    net > threshold ? "netProducer" : net < -threshold ? "netConsumer" : "balanced";

  return {
    total,
    net,
    shared,
    received,
    sharedPercent: sum > 0 ? (shared / sum) * 100 : 0,
    receivedPercent: sum > 0 ? (received / sum) * 100 : 0,
    roleKey,
  };
}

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

function ProsumerDropdown({ prosumerIds, selectedProsumer, onChange }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const dropdownRef = useRef(null);

  useEffect(() => {
    if (!open) return;
    const handleClickOutside = (event) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setOpen(false);
      }
    };
    const handleKeyDown = (event) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  return (
    <div className="results-dropdown" ref={dropdownRef}>
      <button
        type="button"
        className={`results-dropdown-button${open ? " open" : ""}`}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={t("results.prosumerDetail.selectPlaceholder")}
        disabled={!prosumerIds.length}
        onClick={() => setOpen((current) => !current)}
      >
        <span className="results-dropdown-text">
          <span className="results-dropdown-label">{t("results.prosumerDetail.prosumer")}</span>
          <span className="results-dropdown-value">
            {selectedProsumer || t("results.prosumerDetail.selectPlaceholder")}
          </span>
        </span>
        <ChevronDown size={15} className="results-dropdown-chevron" aria-hidden="true" />
      </button>

      {open && prosumerIds.length > 0 && (
        <ul className="results-dropdown-menu" role="listbox" aria-label={t("results.tabs.prosumers")}>
          {prosumerIds.map((id) => {
            const isSelected = id === selectedProsumer;
            return (
              <li key={id} role="option" aria-selected={isSelected}>
                <button
                  type="button"
                  className={`results-dropdown-option${isSelected ? " selected" : ""}`}
                  onClick={() => {
                    onChange(id);
                    setOpen(false);
                  }}
                >
                  <span className="results-dropdown-option-main">
                    <span className="results-dropdown-option-label">{id}</span>
                  </span>
                  {isSelected && <Check size={14} className="results-dropdown-check" aria-hidden="true" />}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

export default function ProsumerDetailResultsPage() {
  const { t, i18n } = useTranslation();
  const lang = i18n.language;
  const [searchParams, setSearchParams] = useSearchParams();
  const simulationFromUrl = searchParams.get("simulation");
  const prosumerFromUrl = searchParams.get("prosumer") ?? "";
  const [simulationId, setSimulationId] = useState(simulationFromUrl || "");
  const [simulationName, setSimulationName] = useState("");
  const [experiments, setExperiments] = useState([]);
  const [alternative, setAlternative] = useState("");
  const [period, setPeriod] = useState("");
  const [selectedProsumer, setSelectedProsumer] = useState(prosumerFromUrl);
  const [selectedCoveragePeriodId, setSelectedCoveragePeriodId] = useState(null);
  const [hoveredCoverage, setHoveredCoverage] = useState(null);
  const [coverageMousePosition, setCoverageMousePosition] = useState({ x: 0, y: 0 });
  const [billSort, setBillSort] = useState({ key: null, direction: "asc" });
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    setSelectedProsumer(prosumerFromUrl);
  }, [prosumerFromUrl]);

  useEffect(() => {
    let active = true;
    async function loadExperiments() {
      setLoading(true);
      setError(null);
      try {
        const selectedSimulation = simulationFromUrl;
        if (!selectedSimulation) {
          setSimulationName("");
          setSimulationId("");
          setExperiments([]);
          setAlternative("");
          setError("results.errors.noSimulation");
          setLoading(false);
          return;
        }
        const result = await api.getExperiments(selectedSimulation);
        if (!active) return;
        setSimulationName(result.simulation_name || "");
        setSimulationId(selectedSimulation);
        setExperiments(result.experiments ?? []);
        setAlternative((current) =>
          result.experiments?.some((item) => item.id === current)
            ? current
            : result.experiments?.[0]?.id ?? ""
        );
      } catch (err) {
        if (active) {
          setError(err.message);
          setLoading(false);
        }
      }
    }
    loadExperiments();
    return () => {
      active = false;
    };
  }, [simulationFromUrl]);

  useEffect(() => {
    if (!simulationId || !alternative) return;
    let active = true;
    async function loadResults() {
      setLoading(true);
      setError(null);
      setSelectedCoveragePeriodId(null);
      try {
        const result = await api.getProsumerKpis(simulationId, alternative);
        if (!active) return;
        setData(result);
        const available = result.periods ?? [];
        setPeriod((current) =>
          available.some((item) => item.id === current)
            ? current
            : available.find((item) => item.id === "annual")?.id ?? available[0]?.id ?? ""
        );
      } catch (err) {
        if (active) setError(err.message);
      } finally {
        if (active) setLoading(false);
      }
    }
    loadResults();
    return () => {
      active = false;
    };
  }, [simulationId, alternative]);

  const periods = useMemo(
    () => (data?.periods ?? []).map((item) => ({ id: item.id, label: item.label })),
    [data]
  );
  const selectedPeriod = data?.periods?.find((item) => item.id === period);
  const prosumers = selectedPeriod?.prosumers ?? {};
  const prosumerIds = Object.keys(prosumers).sort((a, b) => a.localeCompare(b));
  const prosumerKpis = selectedProsumer ? prosumers[selectedProsumer] : null;
  const resultPeriods = data?.periods ?? [];
  const periodType = data?.period_type ?? "month";
  const selectedPeriodLabel = selectedPeriod ? formatPeriodLabel(selectedPeriod, t) : "";
  const periodReference =
    period === "annual" ? t("common.theYear") : selectedPeriodLabel || t("common.theSelectedPeriod");
  const periodDisplayLabel =
    period === "annual" ? t("common.annual") : selectedPeriodLabel || t("common.selectedPeriod");

  const ownLabel = t("common.ownResources");
  const p2pLabel = t("common.p2pExchange");
  const gridLabel = t("common.grid");
  const gridExportLabel = t("common.gridExport");

  const kpis = prosumerKpis ?? {};
  const value = (key) => kpis[key]?.value ?? null;
  const totalLoad = value("totalLoad");
  const totalEnergySurplus = value("energySurplus");
  const energyShares = getCoverageShares(value("selfSufficiency") ?? 0, value("gridDependency") ?? 0);
  const p2pSurplusPercent = value("p2pSurplus") == null ? null : value("p2pSurplus") * 100;
  const otherSurplusPercent = p2pSurplusPercent == null ? null : 100 - p2pSurplusPercent;
  const p2pBreakdown = getP2pBreakdown(value("netP2p"), value("p2pParticipation"));
  const gridBalance = value("sharedEnergy");
  const gridRoleKey = Number.isFinite(gridBalance)
    ? gridBalance < -0.05
      ? "netExporter"
      : gridBalance > 0.05
        ? "netImporter"
        : "balanced"
    : null;

  const investmentContribution = value("investmentContribution");
  const savingsShare = value("savingsAppropriation");
  const socialComparisonMessage =
    Number.isFinite(savingsShare) && Number.isFinite(investmentContribution)
      ? (() => {
          const diffPp = (savingsShare - investmentContribution) * 100;
          if (Math.abs(diffPp) < 1) return t("results.prosumerDetail.socialAligned");
          return diffPp > 0
            ? t("results.prosumerDetail.socialHigher")
            : t("results.prosumerDetail.socialLower");
        })()
      : null;

  const baselineBill =
    Number.isFinite(value("finalBill")) && Number.isFinite(value("saved"))
      ? value("finalBill") + value("saved")
      : null;
  const savingsPercent = baselineBill > 0 ? (value("saved") / baselineBill) * 100 : null;
  const emissionsReductionPercent =
    value("environmentalImpact") == null ? null : (1 - value("environmentalImpact")) * 100;

  const displayPeriods = resultPeriods.filter((item) => item.id !== "annual");
  const coverageData = displayPeriods.map((item) => {
    const itemKpis = item.prosumers?.[selectedProsumer] ?? {};
    const own = itemKpis.selfSufficiency?.value ?? 0;
    const grid = itemKpis.gridDependency?.value ?? 0;
    const shares = getCoverageShares(own, grid);
    const periodLoad = itemKpis.totalLoad?.value ?? null;
    const localizedLabel = formatPeriodLabel(item, t);
    const shortLabel = periodType === "month" ? formatPeriodLabel(item, t, true) : localizedLabel;

    return {
      id: item.id,
      rawLabel: item.label,
      label: localizedLabel,
      shortLabel,
      totalLoad: periodLoad,
      ...shares,
      ownKwh: periodLoad != null ? (periodLoad * shares.own) / 100 : null,
      gridKwh: periodLoad != null ? (periodLoad * shares.grid) / 100 : null,
      p2pKwh: periodLoad != null ? (periodLoad * shares.p2p) / 100 : null,
    };
  });

  const maxTotalLoad = Math.max(0, ...coverageData.map((item) => item.totalLoad ?? 0));
  const hasTotalLoad = coverageData.some((item) => item.totalLoad != null);
  const coverageTickSize = (() => {
    if (maxTotalLoad <= 0) return 1;
    const target = maxTotalLoad / 5;
    const magnitude = 10 ** Math.floor(Math.log10(target));
    const fraction = target / magnitude;
    const niceFraction = [1, 2, 2.5, 5, 10].find((step) => step >= fraction) ?? 10;
    return niceFraction * magnitude;
  })();
  const coverageTickIntervals = maxTotalLoad > 0 ? Math.ceil(maxTotalLoad / coverageTickSize) : 5;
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
      const itemKpis = item.prosumers?.[selectedProsumer] ?? {};
      const billWith = itemKpis.finalBill?.value ?? null;
      const saved = itemKpis.saved?.value ?? null;
      const billWithout = billWith != null && saved != null ? billWith + saved : null;
      return {
        rawLabel: item.label,
        label: formatPeriodLabel(item, t),
        values: [billWithout, billWith, saved],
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
        { label: ownLabel, value: item.own, quantity: item.ownKwh, color: SERIES_COLORS.own },
        { label: p2pLabel, value: item.p2p, quantity: item.p2pKwh, color: SERIES_COLORS.p2p },
        { label: gridLabel, value: item.grid, quantity: item.gridKwh, color: SERIES_COLORS.grid },
      ],
    });
    setCoverageMousePosition({
      x: event.clientX - rect.left,
      y: event.clientY - rect.top,
    });
  };

  const scrollTo = (id) =>
    document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });

  const handleProsumerChange = (nextProsumer) => {
    setSelectedProsumer(nextProsumer);
    setSelectedCoveragePeriodId(null);
    const next = new URLSearchParams(searchParams);
    if (nextProsumer) next.set("prosumer", nextProsumer);
    else next.delete("prosumer");
    if (simulationId) next.set("simulation", simulationId);
    setSearchParams(next, { replace: true });
  };

  const renderRoleText = (roleKey) => {
    if (!roleKey) return null;
    if (roleKey === "balanced") {
      return <Trans i18nKey="results.prosumerDetail.roleBalanced" components={{ strong: <strong /> }} />;
    }
    return (
      <Trans
        i18nKey="results.prosumerDetail.roleIs"
        values={{ role: t(`results.prosumerDetail.${roleKey}`) }}
        components={{ strong: <strong /> }}
      />
    );
  };

  const renderedError = error ? (error.startsWith("results.") ? t(error) : error) : null;

  if (loading && !data) {
    return (
      <main className="page-width results-page prosumer-detail-results-page">
        <div className="results-status" role="status" aria-live="polite">
          <span className="results-status-spinner" aria-hidden="true" />
          <span>{t("results.loading.scenarioResults")}</span>
        </div>
      </main>
    );
  }

  if (renderedError) {
    return (
      <main className="page-width results-page prosumer-detail-results-page">
        <p className="results-error" role="alert">
          {renderedError}
        </p>
      </main>
    );
  }

  return (
    <main className="page-width results-page prosumer-detail-results-page">
      <ResultsPageHeader
        simulationId={simulationId}
        simulationName={simulationName}
        experiments={experiments}
        period={period}
        onPeriodChange={setPeriod}
        alternative={alternative}
        onAlternativeChange={setAlternative}
        periods={periods}
      />
      <ResultsTabs />

      <div className="results-heading prosumer-detail-heading">
        <div className="results-title-block">
          <h1>{selectedProsumer || t("results.prosumerDetail.selectPrompt")}</h1>
        </div>
        <div className="results-actions">
          <ProsumerDropdown
            prosumerIds={prosumerIds}
            selectedProsumer={selectedProsumer}
            onChange={handleProsumerChange}
          />
        </div>
      </div>

      {prosumerKpis && (
        <div className="jump-links">
          <span>{t("common.goTo")}</span>
          {[
            { label: t("sections.energy.title"), id: "energy", color: SECTION_COLORS.energy },
            { label: t("sections.economics.title"), id: "economics", color: SECTION_COLORS.economics },
            { label: t("sections.social.title"), id: "social", color: SECTION_COLORS.social },
            { label: t("sections.environmental.title"), id: "environmental", color: SECTION_COLORS.environmental },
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
      )}

      {selectedProsumer && !prosumerKpis && (
        <p className="results-error">
          {t("results.errors.prosumerNotFound", { name: selectedProsumer })}
        </p>
      )}

      {prosumerKpis && (
        <>
          <section className="summary-grid">
            <IndicatorCard
              section="energy"
              title={t("kpis.selfSufficiency.label")}
              description={t("results.community.selfSufficiencyDesc")}
              value={formatKpiValue(value("selfSufficiency"), "selfSufficiency", period, lang)}
              className="summary-card"
              icon={<BatteryCharging size={14} strokeWidth={2} />}
              info={t("kpis.selfSufficiency.info")}
            />
            <IndicatorCard
              section="economics"
              title={t("kpis.saved.label")}
              description={t("results.prosumerDetail.totalSavedDesc", { period: periodDisplayLabel })}
              value={formatKpiValue(value("saved"), "saved", period, lang)}
              className="summary-card"
              icon={<CircleDollarSign size={14} strokeWidth={2} />}
              info={t("kpis.saved.info")}
            />
            <IndicatorCard
              section="social"
              title={t("kpis.investmentContribution.label")}
              description={t("results.prosumerDetail.investmentContributionDesc")}
              value={formatKpiValue(investmentContribution, "investmentContribution", period, lang)}
              className="summary-card"
              icon={<Users size={14} strokeWidth={2} />}
              info={t("kpis.investmentContribution.info")}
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
              value={
                value("avoidedEmissions") != null
                  ? formatEmissions(value("avoidedEmissions"), lang)
                  : "—"
              }
              className="summary-card"
              icon={<Leaf size={14} strokeWidth={2} />}
              info={t("kpis.avoidedEmissions.info")}
            />
          </section>

          <section id="energy" className="result-section">
            <SectionHeading title={t("sections.energy.title")} color={SECTION_COLORS.energy} />
            <div className="energy-cards">
              <IndicatorCard
                section="energy"
                title={t("kpis.totalLoad.label")}
                description={t("results.community.consumptionDesc", { period: selectedPeriodLabel })}
                info={
                  <>
                    <p>{t("kpis.totalLoad.info")}</p>
                    {value("p2pDeficit") != null && (
                      <p>
                        <Trans
                          i18nKey="results.prosumerDetail.p2pDeficitNote"
                          values={{ value: formatKpiValue(value("p2pDeficit"), "p2pDeficit", period, lang) }}
                          components={{ strong: <strong /> }}
                        />
                      </p>
                    )}
                  </>
                }
              >
                <div className="donut-card-content">
                  <DonutChart
                    totalConsumption={formatNumber(totalLoad, 1, lang)}
                    label={t("results.charts.totalKwh")}
                    segments={[
                      {
                        label: ownLabel,
                        value: energyShares.own,
                        quantity: formatNumber(totalLoad != null ? (totalLoad * energyShares.own) / 100 : null, 1, lang),
                        color: SERIES_COLORS.own,
                      },
                      {
                        label: gridLabel,
                        value: energyShares.grid,
                        quantity: formatNumber(totalLoad != null ? (totalLoad * energyShares.grid) / 100 : null, 1, lang),
                        color: SERIES_COLORS.grid,
                      },
                      {
                        label: p2pLabel,
                        value: energyShares.p2p,
                        quantity: formatNumber(totalLoad != null ? (totalLoad * energyShares.p2p) / 100 : null, 1, lang),
                        color: SERIES_COLORS.p2p,
                      },
                    ]}
                  />

                  <Legend
                    items={[
                      { label: ownLabel, value: formatPercent(energyShares.own, lang), color: SERIES_COLORS.own },
                      { label: gridLabel, value: formatPercent(energyShares.grid, lang), color: SERIES_COLORS.grid },
                      { label: p2pLabel, value: formatPercent(energyShares.p2p, lang), color: SERIES_COLORS.p2p },
                    ]}
                  />
                </div>
              </IndicatorCard>

              <IndicatorCard
                section="energy"
                title={t("kpis.selfConsumption.label")}
                description={t("results.community.directSelfConsumptionDesc")}
                className="direct-self-consumption-card"
                value={formatKpiValue(value("selfConsumption"), "selfConsumption", period, lang)}
                info={t("kpis.selfConsumption.info")}
              >
                <div className="meter">
                  <span
                    style={{
                      width:
                        value("selfConsumption") != null
                          ? `${Math.min(100, Math.max(0, value("selfConsumption") * 100)).toFixed(1)}%`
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
                          totalEnergySurplus != null && p2pSurplusPercent != null
                            ? (totalEnergySurplus * p2pSurplusPercent) / 100
                            : null,
                          1,
                          lang
                        ),
                        color: SERIES_COLORS.p2p,
                      },
                      {
                        label: gridExportLabel,
                        value: otherSurplusPercent,
                        quantity: formatNumber(
                          totalEnergySurplus != null && otherSurplusPercent != null
                            ? (totalEnergySurplus * otherSurplusPercent) / 100
                            : null,
                          1,
                          lang
                        ),
                        color: SERIES_COLORS.grid,
                      },
                    ]}
                  />

                  <Legend
                    items={[
                      {
                        label: p2pLabel,
                        value: p2pSurplusPercent != null ? formatPercent(p2pSurplusPercent, lang) : "—",
                        color: SERIES_COLORS.p2p,
                      },
                      {
                        label: gridExportLabel,
                        value: otherSurplusPercent != null ? formatPercent(otherSurplusPercent, lang) : "—",
                        color: SERIES_COLORS.grid,
                      },
                    ]}
                  />
                </div>
              </IndicatorCard>
            </div>

            <div className="energy-balance-grid">
              <IndicatorCard
                section="energy"
                title={t("results.prosumerDetail.p2pSummaryTitle")}
                description={t("results.prosumerDetail.p2pSummaryDesc")}
                className="p2p-summary-card"
                info={t("kpis.p2pParticipation.info")}
              >
                <div className="p2p-summary-layout">
                  <div className="p2p-summary-main">
                    <div className="p2p-summary-total">
                      <span className="p2p-summary-label">{t("kpis.p2pParticipation.label")}</span>
                      <strong>{formatKpiValue(p2pBreakdown.total, "p2pParticipation", period, lang)}</strong>
                    </div>

                    <div className="p2p-split-bar" role="img" aria-label={t("results.prosumerDetail.p2pSummaryTitle")}>
                      <span className="p2p-split-shared" style={{ width: `${p2pBreakdown.sharedPercent}%` }} />
                      <span className="p2p-split-received" style={{ width: `${p2pBreakdown.receivedPercent}%` }} />
                    </div>

                    <div className="p2p-summary-metrics">
                      <div className="p2p-metric">
                        <i className="p2p-dot is-shared" />
                        <span>{t("common.sharedSold")}</span>
                        <strong>{p2pBreakdown.shared != null ? formatEnergy(p2pBreakdown.shared, lang) : "—"}</strong>
                      </div>
                      <div className="p2p-metric">
                        <i className="p2p-dot is-received" />
                        <span>{t("common.receivedBought")}</span>
                        <strong>{p2pBreakdown.received != null ? formatEnergy(p2pBreakdown.received, lang) : "—"}</strong>
                      </div>
                    </div>
                  </div>

                  {p2pBreakdown.net != null && (
                    <div className="p2p-summary-side">
                      <span className="p2p-summary-label">{t("kpis.netP2p.label")}</span>
                      <strong className="p2p-net-value">
                        {p2pBreakdown.net > 0 ? "+" : ""}
                        {formatEnergy(p2pBreakdown.net, lang)}
                      </strong>
                      {p2pBreakdown.roleKey && (
                        <span className="energy-role-text">{renderRoleText(p2pBreakdown.roleKey)}</span>
                      )}
                    </div>
                  )}
                </div>
              </IndicatorCard>

              <IndicatorCard
                section="energy"
                title={t("kpis.sharedEnergy.label")}
                description={t("results.prosumerDetail.gridBalanceDesc")}
                className="grid-balance-card"
                value={formatKpiValue(gridBalance, "sharedEnergy", period, lang)}
                info={t("kpis.sharedEnergy.info")}
              >
                {gridRoleKey && (
                  <div className="grid-balance-conclusion">
                    <hr />
                    <span className="energy-role-text">{renderRoleText(gridRoleKey)}</span>
                  </div>
                )}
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
                      { label: ownLabel, color: SERIES_COLORS.own },
                      { label: p2pLabel, color: SERIES_COLORS.p2p },
                      { label: gridLabel, color: SERIES_COLORS.grid },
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
                          { label: ownLabel, value: item.own, quantity: item.ownKwh, color: SERIES_COLORS.own },
                          { label: p2pLabel, value: item.p2p, quantity: item.p2pKwh, color: SERIES_COLORS.p2p },
                          { label: gridLabel, value: item.grid, quantity: item.gridKwh, color: SERIES_COLORS.grid },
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
                        <i style={{ background: SERIES_COLORS.own }} />
                        {ownLabel} {formatPercent(selectedCoverage.own, lang)} ({formatEnergy(selectedCoverage.ownKwh, lang)})
                      </span>
                      <span className="coverage-selected-pill">
                        <i style={{ background: SERIES_COLORS.p2p }} />
                        P2P {formatPercent(selectedCoverage.p2p, lang)} ({formatEnergy(selectedCoverage.p2pKwh, lang)})
                      </span>
                      <span className="coverage-selected-pill">
                        <i style={{ background: SERIES_COLORS.grid }} />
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
            <SectionHeading title={t("sections.economics.title")} color={SECTION_COLORS.economics} />
            <div className="economics-summary-grid">
              <IndicatorCard
                section="economics"
                title={t("kpis.finalBill.label")}
                className="bill-comparison-card"
                description={
                  period === "annual"
                    ? t("results.prosumerDetail.finalBillAnnualDesc")
                    : t("results.prosumerDetail.finalBillPeriodDesc", {
                        period: selectedPeriodLabel || t("common.theSelectedPeriod"),
                      })
                }
                value={formatKpiValue(value("finalBill"), "finalBill", period, lang)}
                info={t("kpis.finalBill.info")}
              >
                {savingsPercent != null && (
                  <div className="bill-savings-section">
                    <hr />
                    <strong className="bill-savings-result">
                      {Math.abs(savingsPercent) < 0.05
                        ? t("results.community.sameAsWithout")
                        : t("results.community.diffVsWithout", {
                            pct: formatPercent(Math.abs(savingsPercent), lang),
                            direction:
                              value("saved") < 0
                                ? t("results.community.higher")
                                : t("results.community.lower"),
                          })}
                    </strong>
                  </div>
                )}
              </IndicatorCard>

              <IndicatorCard
                section="economics"
                title={t("kpis.saved.label")}
                description={t("results.prosumerDetail.totalSavedDesc", { period: periodDisplayLabel })}
                value={formatKpiValue(value("saved"), "saved", period, lang)}
                info={t("kpis.saved.info")}
              />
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
                  description={t("results.prosumerDetail.totalInvestedDesc")}
                  value={formatKpiValue(value("totalInvested"), "totalInvested", period, lang)}
                  info={t("kpis.totalInvested.info")}
                />

                <IndicatorCard
                  section="economics"
                  title={t("kpis.annualProfit.label")}
                  description={t("results.prosumerDetail.profitDesc", { period: periodReference })}
                  value={formatKpiValue(value("annualProfit"), "annualProfit", period, lang)}
                  info={t("kpis.annualProfit.info")}
                />

                <IndicatorCard
                  section="economics"
                  title={t("kpis.payback.label")}
                  description={t("results.prosumerDetail.paybackDesc")}
                  value={formatKpiValue(value("payback"), "payback", period, lang)}
                  info={t("kpis.payback.info")}
                />
              </div>
            </div>
          </section>

          <section id="social" className="result-section">
            <SectionHeading title={t("sections.social.title")} color={SECTION_COLORS.social} />
            <div className="two-cards">
              <IndicatorCard
                section="social"
                title={t("kpis.investmentContribution.label")}
                description={t("results.prosumerDetail.investmentContributionDesc")}
                className="social-share-card"
                value={formatKpiValue(investmentContribution, "investmentContribution", period, lang)}
                info={t("kpis.investmentContribution.info")}
              >
                <div className="meter">
                  <span
                    style={{
                      width:
                        investmentContribution != null
                          ? `${Math.min(100, Math.max(0, investmentContribution * 100)).toFixed(1)}%`
                          : "0%",
                    }}
                  />
                </div>
              </IndicatorCard>

              <IndicatorCard
                section="social"
                title={t("kpis.savingsAppropriation.label")}
                description={t("results.prosumerDetail.savingsShareDesc")}
                className="social-share-card"
                value={formatKpiValue(savingsShare, "savingsAppropriation", period, lang)}
                info={t("kpis.savingsAppropriation.info")}
              >
                <div className="meter">
                  <span
                    style={{
                      width:
                        savingsShare != null
                          ? `${Math.min(100, Math.max(0, savingsShare * 100)).toFixed(1)}%`
                          : "0%",
                    }}
                  />
                </div>
                {socialComparisonMessage && (
                  <div className="social-conclusion-section">
                    <hr />
                    <strong className="social-conclusion-text">{socialComparisonMessage}</strong>
                  </div>
                )}
              </IndicatorCard>
            </div>
          </section>

          <section id="environmental" className="result-section">
            <SectionHeading title={t("sections.environmental.title")} color={SECTION_COLORS.environmental} />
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
                  value("avoidedEmissions") != null
                    ? formatEmissions(value("avoidedEmissions"), lang)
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
                    {value("environmentalImpact") != null
                      ? t("results.community.emissionsEquivalent", {
                          pct: formatRatioPercent(value("environmentalImpact"), lang),
                        })
                      : "—"}
                  </p>
                </div>
              </IndicatorCard>

              <IndicatorCard
                section="environmental"
                title={t("kpis.carbonPayback.label")}
                description={t("results.community.carbonPaybackDesc")}
                value={formatKpiValue(value("carbonPayback"), "carbonPayback", period, lang)}
                info={t("kpis.carbonPayback.info")}
              >
                <div className="carbon-payback-section">
                  <hr />
                  <strong className="bill-savings-result">
                    {value("carbonDebt") != null
                      ? t("results.community.carbonDebtNote", {
                          value: formatEmissions(value("carbonDebt"), lang),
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
