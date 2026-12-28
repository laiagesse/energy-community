import { useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import {
  ArrowUpRight,
  BatteryCharging,
  Check,
  ChevronDown,
  CircleDollarSign,
  Leaf,
  Users
} from "lucide-react";
import ResultsTabs from "../components/ResultsTabs";
import ResultsPageHeader from "../components/ResultsPageHeader";
import SectionHeading from "../components/SectionHeading";
import DonutChart from "../components/DonutChart";
import IndicatorCard from "../components/IndicatorCard";
import { formatKpiValue } from "../utils/formatKpi";
import { api } from "../api/api";

const MONTH_ORDER = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

const SECTION_COLORS = {
  energy: "var(--color-energy)",
  economics: "var(--color-economic)",
  social: "var(--color-social)",
  environmental: "var(--color-environmental)"
};

const SERIES_COLORS = {
  own: "var(--color-series-own)",
  p2p: "var(--color-series-p2p)",
  grid: "var(--color-series-grid)"
};

const formatNumber = (val, maximumFractionDigits = 1) => (
  Number.isFinite(val)
    ? val.toLocaleString("en-GB", {
      minimumFractionDigits: maximumFractionDigits,
      maximumFractionDigits
    })
    : "—"
);

const formatEuro = amount => (
  Number.isFinite(amount)
    ? `${amount.toLocaleString("en-GB", { maximumFractionDigits: 0 })} €`
    : "—"
);

function getCoverageShares(own, grid) {
  const ownPercent = Math.max(0, own * 100);
  const gridPercent = Math.max(0, grid * 100);
  const p2pPercent = Math.max(0, 100 - ownPercent - gridPercent);
  const total = ownPercent + gridPercent + p2pPercent;

  return total > 0
    ? {
      own: (ownPercent / total) * 100,
      grid: (gridPercent / total) * 100,
      p2p: (p2pPercent / total) * 100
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
      role: null
    };
  }

  const total = Number.isFinite(p2pParticipation) ? Math.max(0, p2pParticipation) : 0;
  const net = Number.isFinite(netP2p) ? netP2p : 0;
  const shared = Math.max(0, (total + net) / 2);
  const received = Math.max(0, (total - net) / 2);
  const sum = shared + received;

  const threshold = 0.05;
  const role = net > threshold
    ? { label: "Net producer", variant: "producer" }
    : net < -threshold
      ? { label: "Net consumer", variant: "consumer" }
      : { label: "Balanced", variant: "balanced" };

  return {
    total,
    net,
    shared,
    received,
    sharedPercent: sum > 0 ? (shared / sum) * 100 : 0,
    receivedPercent: sum > 0 ? (received / sum) * 100 : 0,
    role
  };
}

function getRoleConclusion(role) {
  if (!role) return null;
  if (role.variant === "balanced") {
    return <>This prosumer is <strong>balanced</strong></>;
  }
  return <>This prosumer is a <strong>{role.label.toLowerCase()}</strong></>;
}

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

function ProsumerDropdown({ prosumerIds, selectedProsumer, onChange }) {
  const [open, setOpen] = useState(false);
  const dropdownRef = useRef(null);

  useEffect(() => {
    if (!open) return;
    const handleClickOutside = event => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setOpen(false);
      }
    };
    const handleKeyDown = event => {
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
        aria-label="Select a prosumer"
        disabled={!prosumerIds.length}
        onClick={() => setOpen(current => !current)}
      >
        <span className="results-dropdown-text">
          <span className="results-dropdown-label">Prosumer</span>
          <span className="results-dropdown-value">
            {selectedProsumer || "Select a prosumer..."}
          </span>
        </span>
        <ChevronDown size={15} className="results-dropdown-chevron" aria-hidden="true" />
      </button>

      {open && prosumerIds.length > 0 && (
        <ul className="results-dropdown-menu" role="listbox" aria-label="Prosumers">
          {prosumerIds.map(id => {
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
          setError("No simulation selected.");
          setLoading(false);
          return;
        }
        const result = await api.getExperiments(selectedSimulation);
        if (!active) return;
        setSimulationName(result.simulation_name || "");
        setSimulationId(selectedSimulation);
        setExperiments(result.experiments ?? []);
        setAlternative(current => result.experiments?.some(item => item.id === current)
          ? current
          : result.experiments?.[0]?.id ?? "");
      } catch (err) {
        if (active) {
          setError(err.message);
          setLoading(false);
        }
      }
    }
    loadExperiments();
    return () => { active = false; };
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
        setPeriod(current => available.some(item => item.id === current)
          ? current
          : available.find(item => item.id === "annual")?.id ?? available[0]?.id ?? "");
      } catch (err) {
        if (active) setError(err.message);
      } finally {
        if (active) setLoading(false);
      }
    }
    loadResults();
    return () => { active = false; };
  }, [simulationId, alternative]);

  const periods = useMemo(() => (data?.periods ?? [])
    .map(item => ({ id: item.id, label: item.label })), [data]);
  const selectedPeriod = data?.periods?.find(item => item.id === period);
  const prosumers = selectedPeriod?.prosumers ?? {};
  const prosumerIds = Object.keys(prosumers).sort((a, b) => a.localeCompare(b));
  const prosumerKpis = selectedProsumer ? prosumers[selectedProsumer] : null;
  const resultPeriods = data?.periods ?? [];
  const periodType = data?.period_type ?? "month";
  const selectedPeriodLabel = selectedPeriod?.label ?? "";
  const periodReference = period === "annual"
    ? "the year"
    : selectedPeriodLabel || "the selected period";
  const periodDisplayLabel = period === "annual"
    ? "Annual"
    : selectedPeriodLabel || "Selected-period";

  const kpis = prosumerKpis ?? {};
  const value = key => kpis[key]?.value ?? null;
  const totalLoad = value("totalLoad");
  const totalEnergySurplus = value("energySurplus");
  const energyShares = getCoverageShares(value("selfSufficiency") ?? 0, value("gridDependency") ?? 0);
  const p2pSurplusPercent = value("p2pSurplus") == null ? null : value("p2pSurplus") * 100;
  const otherSurplusPercent = p2pSurplusPercent == null ? null : 100 - p2pSurplusPercent;
  const p2pBreakdown = getP2pBreakdown(value("netP2p"), value("p2pParticipation"));
  const gridBalance = value("sharedEnergy");
  const gridRole = Number.isFinite(gridBalance)
    ? gridBalance < -0.05
      ? { label: "Net exporter", variant: "exporter" }
      : gridBalance > 0.05
        ? { label: "Net importer", variant: "importer" }
        : { label: "Balanced", variant: "balanced" }
    : null;

  const investmentContribution = value("investmentContribution");
  const savingsShare = value("savingsAppropriation");
  const socialComparisonMessage = Number.isFinite(savingsShare) && Number.isFinite(investmentContribution)
    ? (() => {
      const diffPp = (savingsShare - investmentContribution) * 100;
      if (Math.abs(diffPp) < 1) {
        return "Aligned with its investment contribution.";
      }
      return diffPp > 0
        ? "Receives a larger share of savings than its investment contribution."
        : "Receives a smaller share of savings than its investment contribution.";
    })()
    : null;

  const baselineBill = Number.isFinite(value("finalBill")) && Number.isFinite(value("saved"))
    ? value("finalBill") + value("saved")
    : null;
  const savingsPercent = baselineBill > 0 ? (value("saved") / baselineBill) * 100 : null;
  const emissionsReductionPercent = value("environmentalImpact") == null
    ? null
    : (1 - value("environmentalImpact")) * 100;

  const displayPeriods = resultPeriods.filter(item => item.id !== "annual");
  const coverageData = displayPeriods.map(item => {
    const itemKpis = item.prosumers?.[selectedProsumer] ?? {};
    const own = itemKpis.selfSufficiency?.value ?? 0;
    const grid = itemKpis.gridDependency?.value ?? 0;
    const shares = getCoverageShares(own, grid);
    const periodLoad = itemKpis.totalLoad?.value ?? null;

    return {
      id: item.id,
      label: item.label,
      totalLoad: periodLoad,
      ...shares,
      ownKwh: periodLoad != null ? (periodLoad * shares.own) / 100 : null,
      gridKwh: periodLoad != null ? (periodLoad * shares.grid) / 100 : null,
      p2pKwh: periodLoad != null ? (periodLoad * shares.p2p) / 100 : null
    };
  });

  const maxTotalLoad = Math.max(0, ...coverageData.map(item => item.totalLoad ?? 0));
  const hasTotalLoad = coverageData.some(item => item.totalLoad != null);
  const coverageTickSize = (() => {
    if (maxTotalLoad <= 0) return 1;
    const target = maxTotalLoad / 5;
    const magnitude = 10 ** Math.floor(Math.log10(target));
    const fraction = target / magnitude;
    const niceFraction = [1, 2, 2.5, 5, 10].find(step => step >= fraction) ?? 10;
    return niceFraction * magnitude;
  })();
  const coverageTickIntervals = maxTotalLoad > 0
    ? Math.ceil(maxTotalLoad / coverageTickSize)
    : 5;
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
      const itemKpis = item.prosumers?.[selectedProsumer] ?? {};
      const billWith = itemKpis.finalBill?.value ?? null;
      const saved = itemKpis.saved?.value ?? null;
      const billWithout = billWith != null && saved != null ? billWith + saved : null;
      return [item.label, billWithout, billWith, saved];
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
        { label: "Own resources", value: item.own, quantity: item.ownKwh, color: SERIES_COLORS.own },
        { label: "P2P exchange", value: item.p2p, quantity: item.p2pKwh, color: SERIES_COLORS.p2p },
        { label: "Grid", value: item.grid, quantity: item.gridKwh, color: SERIES_COLORS.grid }
      ]
    });
    setCoverageMousePosition({
      x: event.clientX - rect.left,
      y: event.clientY - rect.top
    });
  };

  const scrollTo = id => document.getElementById(id)?.scrollIntoView({
    behavior: "smooth",
    block: "start"
  });

  const handleProsumerChange = nextProsumer => {
    setSelectedProsumer(nextProsumer);
    setSelectedCoveragePeriodId(null);
    const next = new URLSearchParams(searchParams);
    if (nextProsumer) next.set("prosumer", nextProsumer);
    else next.delete("prosumer");
    if (simulationId) next.set("simulation", simulationId);
    setSearchParams(next, { replace: true });
  };

  if (loading && !data) {
    return (
      <main className="page-width results-page prosumer-detail-results-page">
        <div className="results-status" role="status" aria-live="polite">
          <span className="results-status-spinner" aria-hidden="true" />
          <span>Loading scenario results...</span>
        </div>
      </main>
    );
  }

  if (error) {
    return (
      <main className="page-width results-page prosumer-detail-results-page">
        <p className="results-error" role="alert">{error}</p>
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
          <h1>{selectedProsumer || "Select a prosumer to view its individual results."}</h1>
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
          <span>Go to</span>
          {[
            { label: "Energy", id: "energy", color: SECTION_COLORS.energy },
            { label: "Economics", id: "economics", color: SECTION_COLORS.economics },
            { label: "Social", id: "social", color: SECTION_COLORS.social },
            { label: "Environmental", id: "environmental", color: SECTION_COLORS.environmental }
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
      )}

      {selectedProsumer && !prosumerKpis && (
        <p className="results-error">No results were found for prosumer “{selectedProsumer}” in this period.</p>
      )}

      {prosumerKpis && (
        <>
          <section className="summary-grid">
            <IndicatorCard
              section="energy"
              title="Self-sufficiency"
              description="Own-generation coverage"
              value={formatKpiValue(value("selfSufficiency"), "selfSufficiency", period)}
              className="summary-card"
              icon={<BatteryCharging size={14} strokeWidth={2} />}
              info={
                <>
                  <p>Total prosumer demand covered by locally generated energy, either consumed directly or stored in batteries.</p>
                  <p>Higher values mean less dependence on external electricity.</p>
                </>
              }
            />
            <IndicatorCard
              section="economics"
              title="Total saved"
              description={`${periodDisplayLabel} prosumer savings`}
              value={formatKpiValue(value("saved"), "saved", period)}
              className="summary-card"
              icon={<CircleDollarSign size={14} strokeWidth={2} />}
              info="Savings achieved by the prosumer compared with purchasing all consumed electricity from the grid."
            />
            <IndicatorCard
              section="social"
              title="Investment contribution"
              description="Share of total community investment"
              value={formatKpiValue(investmentContribution, "investmentContribution", period)}
              className="summary-card"
              icon={<Users size={14} strokeWidth={2} />}
              info={
                <>
                  <p>Share of the community's total upfront investment contributed by this prosumer.</p>
                  <p>Reflects each member's relative capital contribution to shared energy assets.</p>
                </>
              }
            />
            <IndicatorCard
              section="environmental"
              title="Avoided emissions"
              description={period === "annual"
                ? "Net annual CO₂-eq reduction"
                : `Net CO₂-eq reduction in ${selectedPeriodLabel || "the selected period"}`}
              value={value("avoidedEmissions") != null
                ? `${value("avoidedEmissions").toLocaleString("en-GB", { maximumFractionDigits: 0 })} kg`
                : "—"}
              className="summary-card"
              icon={<Leaf size={14} strokeWidth={2} />}
              info={
                <p>Net CO₂-equivalent emissions avoided after accounting for grid imports and equipment emissions.</p>
              }
            />
          </section>

          <section id="energy" className="result-section">
            <SectionHeading title="Energy" color={SECTION_COLORS.energy} />
            <div className="energy-cards">
              <IndicatorCard
                section="energy"
                title="Prosumer electricity consumption"
                description={`${selectedPeriodLabel} consumption coverage by energy source`}
                info={
                  <>
                    <p>Shows how total prosumer electricity demand is covered by own resources, grid imports and P2P energy exchanges.</p>
                    {value("p2pDeficit") != null && (
                      <p>
                        P2P covers <strong>{formatKpiValue(value("p2pDeficit"), "p2pDeficit", period)}</strong> of the energy deficit (demand not met by own resources).
                      </p>
                    )}
                  </>
                }
              >
                <div className="donut-card-content">
                  <DonutChart
                    totalConsumption={formatNumber(totalLoad, 1)}
                    label="TOTAL kWh"
                    segments={[
                      {
                        label: "Own resources",
                        value: energyShares.own,
                        quantity: formatNumber(totalLoad != null ? (totalLoad * energyShares.own) / 100 : null, 1),
                        color: SERIES_COLORS.own
                      },
                      {
                        label: "Grid",
                        value: energyShares.grid,
                        quantity: formatNumber(totalLoad != null ? (totalLoad * energyShares.grid) / 100 : null, 1),
                        color: SERIES_COLORS.grid
                      },
                      {
                        label: "P2P exchange",
                        value: energyShares.p2p,
                        quantity: formatNumber(totalLoad != null ? (totalLoad * energyShares.p2p) / 100 : null, 1),
                        color: SERIES_COLORS.p2p
                      }
                    ]}
                  />

                  <Legend items={[
                    {
                      label: "Own resources",
                      value: `${energyShares.own.toFixed(1)} %`,
                      color: SERIES_COLORS.own
                    },
                    {
                      label: "Grid",
                      value: `${energyShares.grid.toFixed(1)} %`,
                      color: SERIES_COLORS.grid
                    },
                    {
                      label: "P2P exchange",
                      value: `${energyShares.p2p.toFixed(1)} %`,
                      color: SERIES_COLORS.p2p
                    }
                  ]} />
                </div>
              </IndicatorCard>

              <IndicatorCard
                section="energy"
                title="Prosumer direct self-consumption"
                description="Generated energy consumed directly by its owner"
                className="direct-self-consumption-card"
                value={formatKpiValue(value("selfConsumption"), "selfConsumption", period)}
                info={
                  <>
                    <p>Share of prosumer generation consumed directly, without battery storage.</p>
                    <p>Higher values mean more generated energy is used locally.</p>
                  </>
                }
              >
                <div className="meter">
                  <span
                    style={{
                      width: value("selfConsumption") != null
                        ? `${Math.min(100, Math.max(0, value("selfConsumption") * 100)).toFixed(1)}%`
                        : "0%"
                    }}
                  />
                </div>
              </IndicatorCard>

              <IndicatorCard
                section="energy"
                title="Prosumer surplus distribution"
                description="Distribution of excess generated electricity"
                info="Shows how the prosumer's surplus electricity is distributed between P2P energy exchanges and exports to the grid."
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
                          totalEnergySurplus != null && p2pSurplusPercent != null
                            ? (totalEnergySurplus * p2pSurplusPercent) / 100
                            : null,
                          1
                        ),
                        color: SERIES_COLORS.p2p
                      },
                      {
                        label: "Grid export",
                        value: otherSurplusPercent,
                        quantity: formatNumber(
                          totalEnergySurplus != null && otherSurplusPercent != null
                            ? (totalEnergySurplus * otherSurplusPercent) / 100
                            : null,
                          1
                        ),
                        color: SERIES_COLORS.grid
                      }
                    ]}
                  />

                  <Legend items={[
                    {
                      label: "P2P exchange",
                      value: p2pSurplusPercent != null ? `${p2pSurplusPercent.toFixed(1)} %` : "—",
                      color: SERIES_COLORS.p2p
                    },
                    {
                      label: "Grid export",
                      value: otherSurplusPercent != null ? `${otherSurplusPercent.toFixed(1)} %` : "—",
                      color: SERIES_COLORS.grid
                    }
                  ]} />
                </div>
              </IndicatorCard>
            </div>

            <div className="energy-balance-grid">
              <IndicatorCard
                section="energy"
                title="P2P exchange summary"
                description="Total energy shared with and received from the community"
                className="p2p-summary-card"
                info={
                  <>
                    <p>Breaks down total P2P participation into energy shared (sold) and received (bought) within the community.</p>
                    <p>Positive net balance means more energy was shared than received.</p>
                  </>
                }
              >
                <div className="p2p-summary-layout">
                  <div className="p2p-summary-main">
                    <div className="p2p-summary-total">
                      <span className="p2p-summary-label">Total P2P exchanged</span>
                      <strong>{formatKpiValue(p2pBreakdown.total, "p2pParticipation", period)}</strong>
                    </div>

                    <div className="p2p-split-bar" role="img" aria-label="P2P shared versus received energy">
                      <span
                        className="p2p-split-shared"
                        style={{ width: `${p2pBreakdown.sharedPercent}%` }}
                      />
                      <span
                        className="p2p-split-received"
                        style={{ width: `${p2pBreakdown.receivedPercent}%` }}
                      />
                    </div>

                    <div className="p2p-summary-metrics">
                      <div className="p2p-metric">
                        <i className="p2p-dot is-shared" />
                        <span>Shared (sold)</span>
                        <strong>{p2pBreakdown.shared != null ? `${formatNumber(p2pBreakdown.shared, 1)} kWh` : "—"}</strong>
                      </div>
                      <div className="p2p-metric">
                        <i className="p2p-dot is-received" />
                        <span>Received (bought)</span>
                        <strong>{p2pBreakdown.received != null ? `${formatNumber(p2pBreakdown.received, 1)} kWh` : "—"}</strong>
                      </div>
                    </div>
                  </div>

                  {p2pBreakdown.net != null && (
                    <div className="p2p-summary-side">
                      <span className="p2p-summary-label">Net P2P balance</span>
                      <strong className="p2p-net-value">
                        {p2pBreakdown.net > 0 ? "+" : ""}{formatNumber(p2pBreakdown.net, 1)} kWh
                      </strong>
                      {p2pBreakdown.role && (
                        <span className="energy-role-text">
                          {getRoleConclusion(p2pBreakdown.role)}
                        </span>
                      )}
                    </div>
                  )}
                </div>
              </IndicatorCard>

              <IndicatorCard
                section="energy"
                title="Net grid balance"
                description="Grid purchases minus energy exported"
                className="grid-balance-card"
                value={formatKpiValue(gridBalance, "sharedEnergy", period)}
                info="Shows the net balance with the external grid. Negative values mean more energy was exported than purchased."
              >
                {gridRole && (
                  <div className="grid-balance-conclusion">
                    <hr />
                    <span className="energy-role-text">
                      {getRoleConclusion(gridRole)}
                    </span>
                  </div>
                )}
              </IndicatorCard>
            </div>

            {period === "annual" && coverageData.length > 0 && (
              <IndicatorCard
                section="energy"
                title={`${periodType === "season" ? "Seasonal" : "Monthly"} consumption coverage`}
                description={`Share of prosumer consumption covered by each energy source in every ${periodType === "season" ? "season" : "month"}`}
                className="chart-card"
                info="Hover over a bar to inspect its full breakdown. Click a period to pin its consumption details below."
              >
                <div className="chart-heading">
                  <Legend items={[
                    { label: "Own resources", color: SERIES_COLORS.own },
                    { label: "P2P exchange", color: SERIES_COLORS.p2p },
                    { label: "Grid", color: SERIES_COLORS.grid }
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
                          { label: "Own resources", value: item.own, quantity: item.ownKwh, color: SERIES_COLORS.own },
                          { label: "P2P exchange", value: item.p2p, quantity: item.p2pKwh, color: SERIES_COLORS.p2p },
                          { label: "Grid", value: item.grid, quantity: item.gridKwh, color: SERIES_COLORS.grid }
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
                        <i style={{ background: SERIES_COLORS.own }} />
                        Own {selectedCoverage.own.toFixed(1)}% ({formatNumber(selectedCoverage.ownKwh, 1)} kWh)
                      </span>
                      <span className="coverage-selected-pill">
                        <i style={{ background: SERIES_COLORS.p2p }} />
                        P2P {selectedCoverage.p2p.toFixed(1)}% ({formatNumber(selectedCoverage.p2pKwh, 1)} kWh)
                      </span>
                      <span className="coverage-selected-pill">
                        <i style={{ background: SERIES_COLORS.grid }} />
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
            <SectionHeading title="Economics" color={SECTION_COLORS.economics} />
            <div className="economics-summary-grid">
              <IndicatorCard
                section="economics"
                title="Prosumer final electricity bill"
                className="bill-comparison-card"
                description={period === "annual"
                  ? "Total net electricity cost for the prosumer over the year"
                  : `Total net electricity cost for the prosumer in ${selectedPeriodLabel || "the selected period"}`}
                value={formatKpiValue(value("finalBill"), "finalBill", period)}
                info="Prosumer's net electricity cost accounting for grid and P2P electricity purchases minus revenue from electricity sold."
              >
                {savingsPercent != null && (
                  <div className="bill-savings-section">
                    <hr />
                    <strong className="bill-savings-result">
                      {Math.abs(savingsPercent) < 0.05
                        ? "About the same as without the community"
                        : `${Math.abs(savingsPercent).toFixed(1)}% ${value("saved") < 0 ? "higher" : "lower"} than without the community`}
                    </strong>
                  </div>
                )}
              </IndicatorCard>

              <IndicatorCard
                section="economics"
                title="Total saved"
                description={`${periodDisplayLabel} prosumer savings`}
                value={formatKpiValue(value("saved"), "saved", period)}
                info="Savings achieved by the prosumer compared with purchasing all consumed electricity from the grid."
              />
            </div>

            {period === "annual" && billRows.length > 0 && (
              <IndicatorCard
                section="economics"
                title={`${periodType === "season" ? "Seasonal" : "Monthly"} electricity bill comparison`}
                description={`Comparison of electricity costs with and without the community across each ${periodType === "season" ? "season" : "month"}.`}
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
                  description="Total investment in prosumer energy assets"
                  value={formatKpiValue(value("totalInvested"), "totalInvested", period)}
                  info="Upfront cost of installed generation and battery capacity allocated to the prosumer."
                />

                <IndicatorCard
                  section="economics"
                  title="Prosumer profit"
                  description={`Return on the prosumer investment for ${periodReference}`}
                  value={formatKpiValue(value("annualProfit"), "annualProfit", period)}
                  info="Indicates how much financial benefit the prosumer generates from its investment."
                />

                <IndicatorCard
                  section="economics"
                  title="Prosumer payback time"
                  description="Estimated time to recover the prosumer investment"
                  value={formatKpiValue(value("payback"), "payback", period)}
                  info="Estimates how long it takes for the prosumer to recover its initial investment, based on the profit generated over the selected period."
                />
              </div>
            </div>
          </section>

          <section id="social" className="result-section">
            <SectionHeading title="Social" color={SECTION_COLORS.social} />
            <div className="two-cards">
              <IndicatorCard
                section="social"
                title="Investment contribution"
                description="Share of total community investment"
                className="social-share-card"
                value={formatKpiValue(investmentContribution, "investmentContribution", period)}
                info="This prosumer's share of the community's total upfront investment in shared energy assets."
              >
                <div className="meter">
                  <span
                    style={{
                      width: investmentContribution != null
                        ? `${Math.min(100, Math.max(0, investmentContribution * 100)).toFixed(1)}%`
                        : "0%"
                    }}
                  />
                </div>
              </IndicatorCard>

              <IndicatorCard
                section="social"
                title="Community savings share"
                description="Share of total community savings"
                className="social-share-card"
                value={formatKpiValue(savingsShare, "savingsAppropriation", period)}
                info="This prosumer's share of the community's total savings compared with purchasing all electricity from the grid."
              >
                <div className="meter">
                  <span
                    style={{
                      width: savingsShare != null
                        ? `${Math.min(100, Math.max(0, savingsShare * 100)).toFixed(1)}%`
                        : "0%"
                    }}
                  />
                </div>
                {socialComparisonMessage && (
                  <div className="social-conclusion-section">
                    <hr />
                    <strong className="social-conclusion-text">
                      {socialComparisonMessage}
                    </strong>
                  </div>
                )}
              </IndicatorCard>
            </div>
          </section>

          <section id="environmental" className="result-section">
            <SectionHeading title="Environmental" color={SECTION_COLORS.environmental} />
            <div className="two-cards">
              <IndicatorCard
                section="environmental"
                title="Avoided emissions"
                description={period === "annual"
                  ? "Net annual CO₂-equivalent reduction"
                  : `Net CO₂-equivalent reduction in ${selectedPeriodLabel || "the selected period"}`}
                className="emissions-card"
                value={value("avoidedEmissions") != null
                  ? `${value("avoidedEmissions").toLocaleString("en-GB", { maximumFractionDigits: 0 })} kg`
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
                    {value("environmentalImpact") != null
                      ? `Equivalent to ${(value("environmentalImpact") * 100).toFixed(0)}% of the emissions generated by purchasing all energy from the grid.`
                      : "—"}
                  </p>
                </div>
              </IndicatorCard>

              <IndicatorCard
                section="environmental"
                title="Carbon payback time"
                description="Time to offset installation emissions"
                value={formatKpiValue(value("carbonPayback"), "carbonPayback", period)}
                info="Estimates how long it takes for avoided emissions to offset the initial emissions generated by the equipment installation."
              >
                <div className="carbon-payback-section">
                  <hr />
                  <strong className="bill-savings-result">
                    {value("carbonDebt") != null
                      ? `To offset an upfront carbon debt of ${formatNumber(value("carbonDebt"), 0)} kg CO₂-eq`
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