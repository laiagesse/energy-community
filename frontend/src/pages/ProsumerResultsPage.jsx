import { useState, useEffect, useMemo } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { Search, X, ChevronDown, ChevronUp } from "lucide-react";
import ResultsTabs from "../components/ResultsTabs";
import ResultsPageHeader from "../components/ResultsPageHeader";
import SectionHeading from "../components/SectionHeading";
import KpiTable from "../components/KpiTable";
import KpiChartExplorer from "../components/KpiChartExplorer";
import { api } from "../api/api";
import { PROSUMER_COLUMNS, PROSUMER_SECTIONS } from "../utils/prosumerKpiMeta";

const COVERAGE_KEYS = ["selfSufficiency", "gridDependency"];

const SECTION_COLORS = {
  energy: "var(--color-energy)",
  economics: "var(--color-economic)",
  social: "var(--color-social)",
  environmental: "var(--color-environmental)",
};

function comparable(value) {
  if (value === null || value === undefined || value === "") return null;
  const numeric = Number(value);
  if (Number.isFinite(numeric)) return numeric;
  return String(value).toLocaleLowerCase();
}

function sortProsumerRows(rows, sort) {
  if (!sort?.key) return rows;

  return [...rows].sort((a, b) => {
    const av = comparable(a[sort.key]);
    const bv = comparable(b[sort.key]);
    if (av === null && bv === null) return 0;
    if (av === null) return 1;
    if (bv === null) return -1;

    const result =
      typeof av === "number" && typeof bv === "number"
        ? av - bv
        : String(av).localeCompare(String(bv), undefined, { numeric: true });

    return sort.direction === "asc" ? result : -result;
  });
}

export default function ProsumerResultsPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const simulationId = searchParams.get("simulation");

  const [period, setPeriod] = useState("");
  const [simulationName, setSimulationName] = useState("");
  const [resolvedSimulationId, setResolvedSimulationId] = useState(simulationId || "");
  const [alternative, setAlternative] = useState("");
  const [experiments, setExperiments] = useState([]);
  const [prosumerData, setProsumerData] = useState(null);
  const [loadingExperiments, setLoadingExperiments] = useState(true);
  const [loadingResults, setLoadingResults] = useState(false);
  const [error, setError] = useState(null);

  const [selectedKpis, setSelectedKpis] = useState({});
  const [sectionSorts, setSectionSorts] = useState({});
  const [selectedProsumerNames, setSelectedProsumerNames] = useState(null);
  const [prosumerSearch, setProsumerSearch] = useState("");
  const [selectorOpen, setSelectorOpen] = useState(true);

  useEffect(() => {
    let active = true;
    const fetchExperiments = async () => {
      setLoadingExperiments(true);
      setError(null);
      try {
        if (!simulationId) {
          setSimulationName("");
          setResolvedSimulationId("");
          setExperiments([]);
          setAlternative("");
          setError("No simulation selected.");
          return;
        }
        const data = await api.getExperiments(simulationId);
        if (!active) return;
        setSimulationName(data.simulation_name || "");
        setResolvedSimulationId(simulationId);
        setExperiments(data.experiments ?? []);
        setAlternative((current) =>
          data.experiments?.some((item) => item.id === current)
            ? current
            : data.experiments?.[0]?.id ?? ""
        );
      } catch (err) {
        if (active) setError(err.message);
      } finally {
        if (active) setLoadingExperiments(false);
      }
    };
    fetchExperiments();
    return () => {
      active = false;
    };
  }, [simulationId]);

  useEffect(() => {
    if (!alternative || !resolvedSimulationId) return;
    let active = true;
    const fetchProsumerResults = async () => {
      setLoadingResults(true);
      setError(null);
      try {
        const data = await api.getProsumerKpis(resolvedSimulationId, alternative);
        if (!active) return;
        setProsumerData(data);
        const available = data.periods ?? [];
        setPeriod((current) =>
          available.some((item) => item.id === current)
            ? current
            : available.find((item) => item.id === "annual")?.id ?? available[0]?.id ?? ""
        );
      } catch (err) {
        if (active) setError(err.message);
      } finally {
        if (active) setLoadingResults(false);
      }
    };
    fetchProsumerResults();
    return () => {
      active = false;
    };
  }, [alternative, resolvedSimulationId]);

  const periods = useMemo(
    () => (prosumerData?.periods ?? []).map((item) => ({ id: item.id, label: item.label })),
    [prosumerData]
  );

  const selectedPeriodData = prosumerData?.periods?.find((item) => item.id === period);
  const prosumers = selectedPeriodData?.prosumers ?? {};

  const prosumerRows = useMemo(
    () =>
      Object.entries(prosumers).map(([prosumer, kpis]) => {
        const row = { prosumer };
        Object.entries(kpis).forEach(([key, result]) => {
          row[key] = result?.value ?? null;
        });
        return row;
      }),
    [prosumers]
  );

  const prosumerNames = useMemo(
    () =>
      Object.keys(prosumers).sort((a, b) =>
        a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" })
      ),
    [prosumers]
  );

  useEffect(() => {
    if (!prosumerData) return;
    setSelectedProsumerNames((current) => {
      if (current === null) return prosumerNames;
      const valid = current.filter((name) => prosumerNames.includes(name));
      return valid.length > 0 ? valid : prosumerNames;
    });
  }, [prosumerData, prosumerNames]);

  const activeProsumerNames = selectedProsumerNames ?? prosumerNames;

  const filteredProsumerRows = useMemo(
    () => prosumerRows.filter((row) => activeProsumerNames.includes(row.prosumer)),
    [prosumerRows, activeProsumerNames]
  );

  const matchingSelectorNames = useMemo(() => {
    const query = prosumerSearch.trim().toLowerCase();
    if (!query) return prosumerNames;
    return prosumerNames.filter((name) => name.toLowerCase().includes(query));
  }, [prosumerNames, prosumerSearch]);

  const toggleProsumer = (name) => {
    setSelectedProsumerNames((current) => {
      const selected = current ?? prosumerNames;
      return selected.includes(name)
        ? selected.filter((item) => item !== name)
        : [...selected, name];
    });
  };

  const handleKpiToggle = (sectionId, key) => {
    setSelectedKpis((current) => {
      const currentKeys = current[sectionId] ?? [];

      if (COVERAGE_KEYS.includes(key)) {
        const bothSelected = COVERAGE_KEYS.every((item) => currentKeys.includes(item));
        const newKeys = bothSelected
          ? currentKeys.filter((item) => !COVERAGE_KEYS.includes(item))
          : [
              ...currentKeys,
              ...COVERAGE_KEYS.filter((item) => !currentKeys.includes(item)),
            ];
        return { ...current, [sectionId]: newKeys };
      }

      if (currentKeys.includes(key)) {
        return {
          ...current,
          [sectionId]: currentKeys.filter((item) => item !== key),
        };
      }

      return { ...current, [sectionId]: [...currentKeys, key] };
    });
  };

  const handleClearSectionCharts = (sectionId) => {
    setSelectedKpis((current) => ({ ...current, [sectionId]: [] }));
  };

  const handleSectionSort = (sectionId, sort) => {
    setSectionSorts((current) => ({ ...current, [sectionId]: sort }));
  };

  const openProsumer = (prosumer) => {
    const params = new URLSearchParams(searchParams.toString());
    params.set("prosumer", prosumer);
    navigate(`/results/prosumer-detail?${params.toString()}`);
  };

  if (loadingExperiments) {
    return (
      <main className="page-width results-page prosumer-results-page">
        <div className="results-status" role="status">
          <span className="results-status-spinner" aria-hidden="true" />
          <span>Loading experiments...</span>
        </div>
      </main>
    );
  }

  if (error && !experiments.length) {
    return (
      <main className="page-width results-page prosumer-results-page">
        <p className="results-error" role="alert">
          Error: {error}
        </p>
      </main>
    );
  }

  if (!experiments.length) {
    return (
      <main className="page-width results-page prosumer-results-page">
        <div className="results-status">
          <span>No experiments available for this simulation.</span>
        </div>
      </main>
    );
  }

  return (
    <main className="page-width results-page prosumer-results-page">
      <ResultsPageHeader
        simulationId={resolvedSimulationId}
        simulationName={simulationName}
        experiments={experiments}
        loadingExperiments={loadingExperiments}
        period={period}
        onPeriodChange={setPeriod}
        alternative={alternative}
        onAlternativeChange={setAlternative}
        periods={periods}
      />
      <ResultsTabs />

      {loadingResults && !prosumerData ? (
        <div className="results-status" role="status">
          <span className="results-status-spinner" aria-hidden="true" />
          <span>Loading prosumer results...</span>
        </div>
      ) : error && !prosumerData ? (
        <p className="results-error" role="alert">
          Error: {error}
        </p>
      ) : !prosumerData ? (
        <div className="results-status">
          <span>No prosumer results available.</span>
        </div>
      ) : (
        <div className={loadingResults ? "prosumer-content is-reloading" : "prosumer-content"}>
          <nav className="jump-links" aria-label="Jump to section">
            <span>Go to</span>
            {PROSUMER_SECTIONS.map((section) => {
              const sectionColor = SECTION_COLORS[section.id] || section.color;
              return (
                <button
                  key={section.id}
                  type="button"
                  style={{ "--section-color": sectionColor }}
                  onClick={() =>
                    document.getElementById(section.id)?.scrollIntoView({ behavior: "smooth" })
                  }
                >
                  <i style={{ backgroundColor: sectionColor }} aria-hidden="true" />
                  <span>{section.title}</span>
                </button>
              );
            })}
            {loadingResults && (
              <span className="prosumer-reloading-badge" role="status">
                Updating…
              </span>
            )}
          </nav>

          <p className="prosumer-table-intro">
            Select the chart icon in any indicator column to compare prosumers visually, or click a
            prosumer name to open its full breakdown in <strong>Prosumer details</strong>.
          </p>

          <section className="prosumer-selector" aria-label="Filter prosumers">
            <div className="prosumer-selector-header">
              <div className="prosumer-selector-title">
                <strong>Filter prosumers</strong>
                <span className="prosumer-selector-count">
                  {activeProsumerNames.length} of {prosumerNames.length} selected
                </span>
              </div>

              <button
                type="button"
                className="prosumer-selector-toggle"
                onClick={() => setSelectorOpen((open) => !open)}
                aria-expanded={selectorOpen}
              >
                <span>{selectorOpen ? "Hide" : "Show"}</span>
                {selectorOpen ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
              </button>
            </div>

            {selectorOpen && (
              <>
                <div className="prosumer-selector-toolbar">
                  <div className="prosumer-search-box">
                    <Search size={14} className="prosumer-search-icon" aria-hidden="true" />
                    <input
                      type="text"
                      aria-label="Search for a prosumer"
                      placeholder="Search for a prosumer..."
                      value={prosumerSearch}
                      onChange={(event) => setProsumerSearch(event.target.value)}
                    />
                    {prosumerSearch && (
                      <button
                        type="button"
                        className="prosumer-search-clear"
                        onClick={() => setProsumerSearch("")}
                        aria-label="Clear search"
                      >
                        <X size={13} />
                      </button>
                    )}
                  </div>

                  <div className="prosumer-selector-actions">
                    <button
                      type="button"
                      onClick={() => setSelectedProsumerNames(prosumerNames)}
                      disabled={activeProsumerNames.length === prosumerNames.length}
                    >
                      Select all
                    </button>
                    <span className="quiet-toggle-sep" aria-hidden="true">
                      |
                    </span>
                    <button
                      type="button"
                      onClick={() => setSelectedProsumerNames([])}
                      disabled={activeProsumerNames.length === 0}
                    >
                      Deselect all
                    </button>
                  </div>
                </div>

                <div className="prosumer-selector-list">
                  {matchingSelectorNames.length > 0 ? (
                    matchingSelectorNames.map((name) => (
                      <label key={name}>
                        <input
                          type="checkbox"
                          checked={activeProsumerNames.includes(name)}
                          onChange={() => toggleProsumer(name)}
                        />
                        <span>{name}</span>
                      </label>
                    ))
                  ) : (
                    <p className="prosumer-selector-empty">
                      No prosumers match "{prosumerSearch}".
                    </p>
                  )}
                </div>
              </>
            )}
          </section>

          {activeProsumerNames.length === 0 ? (
            <div className="result-card prosumer-empty-selection">
              <p>No prosumers selected. Select at least one prosumer above to display indicators.</p>
              <button
                type="button"
                className="button-secondary"
                onClick={() => setSelectedProsumerNames(prosumerNames)}
              >
                Select all prosumers
              </button>
            </div>
          ) : (
            PROSUMER_SECTIONS.map((section) => {
              const sectionColor = SECTION_COLORS[section.id] || section.color;
              const sectionColumns = PROSUMER_COLUMNS[section.id].map(([key, label]) => ({
                key,
                label,
              }));
              const sectionSelected = selectedKpis[section.id] ?? [];
              const sectionSort = sectionSorts[section.id] ?? { key: null, direction: "asc" };
              const sortedRows = sortProsumerRows(filteredProsumerRows, sectionSort);

              return (
                <section
                  className="result-section"
                  key={section.id}
                  id={section.id}
                  style={{ "--section-color": sectionColor }}
                >
                  <SectionHeading
                    title={section.title}
                    description={section.description}
                    color={sectionColor}
                  />
                  <KpiTable
                    columns={sectionColumns}
                    rows={sortedRows}
                    sort={sectionSort}
                    onSortChange={(sort) => handleSectionSort(section.id, sort)}
                    label={`${section.title} by prosumer`}
                    selectedKpis={sectionSelected}
                    onKpiToggle={(key) => handleKpiToggle(section.id, key)}
                    onProsumerClick={openProsumer}
                    period={period}
                  />
                  <KpiChartExplorer
                    columns={sectionColumns}
                    rows={sortedRows}
                    color={sectionColor}
                    selectedKpis={sectionSelected}
                    onKpiToggle={(key) => handleKpiToggle(section.id, key)}
                    onClearAll={() => handleClearSectionCharts(section.id)}
                    onProsumerClick={openProsumer}
                    period={period}
                  />
                </section>
              );
            })
          )}
        </div>
      )}
    </main>
  );
}