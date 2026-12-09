import { useState, useEffect } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import ResultsTabs from "../components/ResultsTabs";
import ResultsPageHeader from "../components/ResultsPageHeader";
import SectionHeading from "../components/SectionHeading";
import KpiTable from "../components/KpiTable";
import KpiChartExplorer from "../components/KpiChartExplorer";
import { api } from "../api/api";
import { PROSUMER_COLUMNS, PROSUMER_SECTIONS } from "../utils/prosumerKpiMeta";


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

    const result = typeof av === "number" && typeof bv === "number"
      ? av - bv
      : String(av).localeCompare(String(bv), undefined, { numeric: true });

    return sort.direction === "asc" ? result : -result;
  });
}

export default function ProsumerResultsPage() {
  const COVERAGE_KEYS = ["selfSufficiency", "gridDependency"];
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

  useEffect(() => {
    let active = true;
    const fetchExperiments = async () => {
      setLoadingExperiments(true);
      setError(null);
      try {
        let selectedSimulation = simulationId;
        if (!selectedSimulation) {
          setSimulationName("");
          setResolvedSimulationId("");
          setExperiments([]);
          setAlternative("");
          setError("No hi ha cap simulació seleccionada.");
          return;
        }
        const data = await api.getExperiments(selectedSimulation);
        if (!active) return;
        setSimulationName(data.simulation_name || "");
        setResolvedSimulationId(selectedSimulation);
        setExperiments(data.experiments ?? []);
        setAlternative(current =>
          data.experiments?.some(item => item.id === current)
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
    return () => { active = false; };
  }, [simulationId]);

  useEffect(() => {
    if (!alternative || !resolvedSimulationId) return;
    let active = true;
    const fetchProsumerResults = async () => {
      setLoadingResults(true);
      setError(null);
      setProsumerData(null);
      try {
        const data = await api.getProsumerKpis(resolvedSimulationId, alternative);
        if (!active) return;
        setProsumerData(data);
        const available = data.periods ?? [];
        setPeriod(current => available.some(item => item.id === current)
          ? current
          : available.find(item => item.id === "annual")?.id ?? available[0]?.id ?? "");
      } catch (err) {
        if (active) setError(err.message);
      } finally {
        if (active) setLoadingResults(false);
      }
    };
    fetchProsumerResults();
    return () => { active = false; };
  }, [alternative, resolvedSimulationId]);

  const periods = (prosumerData?.periods ?? [])
    .map(item => ({ id: item.id, label: item.label }));
  const selectedPeriodData = prosumerData?.periods?.find(item => item.id === period);
  const prosumers = selectedPeriodData?.prosumers ?? {};
  const prosumerRows = Object.entries(prosumers).map(([prosumer, kpis]) => {
    const row = { prosumer };
    Object.entries(kpis).forEach(([key, result]) => { row[key] = result?.value ?? null; });
    return row;
  });

  const prosumerNames = Object.keys(prosumers);

  // Quan canvia el període, l'alternativa o les dades,
  // tornem a seleccionar tots els prosumidors.
  useEffect(() => {
    setSelectedProsumerNames(prosumerNames);
  }, [period, alternative, prosumerData]);

  const activeProsumerNames = selectedProsumerNames ?? prosumerNames;

  const filteredProsumerRows = prosumerRows.filter(row =>
    activeProsumerNames.includes(row.prosumer)
  );

  const toggleProsumer = name => {
    setSelectedProsumerNames(current => {
      const selected = current ?? prosumerNames;

      return selected.includes(name)
        ? selected.filter(item => item !== name)
        : [...selected, name];
    });
  };

  const handleKpiToggle = (sectionId, key) => {
    setSelectedKpis(current => {
      const currentKeys = current[sectionId] ?? [];

      // Self-Sufficiency and Grid Dependency form one combined chart.
      if (COVERAGE_KEYS.includes(key)) {
        const bothSelected = COVERAGE_KEYS.every(item => currentKeys.includes(item));
        const newKeys = bothSelected
          ? currentKeys.filter(item => !COVERAGE_KEYS.includes(item))
          : [
              ...currentKeys,
              ...COVERAGE_KEYS.filter(item => !currentKeys.includes(item))
            ];
        return { ...current, [sectionId]: newKeys };
      }

      if (currentKeys.includes(key)) {
        return {
          ...current,
          [sectionId]: currentKeys.filter(item => item !== key)
        };
      }

      // Add the new chart at the end without removing previously selected charts.
      return { ...current, [sectionId]: [...currentKeys, key] };
    });
  };

  const handleSectionSort = (sectionId, sort) => {
    setSectionSorts(current => ({ ...current, [sectionId]: sort }));
  };

  const openProsumer = prosumer => {
    const query = searchParams.toString();
    const params = new URLSearchParams(query);
    params.set("prosumer", prosumer);
    navigate(`/results/prosumer-detail?${params.toString()}`);
  };

  if (loadingExperiments) return <p>Loading experiments...</p>;
  if (error && !prosumerData) return <p role="alert">Error: {error}</p>;
  if (!experiments.length) return <p>No experiments available.</p>;
  if (loadingResults) return <p>Loading prosumer results...</p>;
  if (error) return <p role="alert">Error: {error}</p>;
  if (!prosumerData) return <p>No prosumer results available.</p>;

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
      <div className="prosumer-table-intro">
        <p>Select the chart icon in an indicator heading to compare prosumers. Select a prosumer name to open its details in the Prosumer details tab.</p>
      </div>
      <div className="prosumer-selector">
        <div className="prosumer-selector-header">
          <strong>Select prosumers</strong>

          <span>
            {activeProsumerNames.length} of {prosumerNames.length} selected
          </span>
        </div>

        <input
          type="text"
          placeholder="Search for a prosumer..."
          value={prosumerSearch}
          onChange={event => setProsumerSearch(event.target.value)}
        />

        <div className="prosumer-selector-actions">
          <button
            type="button"
            onClick={() => setSelectedProsumerNames(prosumerNames)}
          >
            Select all
          </button>

          <button
            type="button"
            onClick={() => setSelectedProsumerNames([])}
          >
            Deselect all
          </button>
        </div>

        <div className="prosumer-selector-list">
          {prosumerNames
            .filter(name =>
              name.toLowerCase().includes(prosumerSearch.toLowerCase())
            )
            .map(name => (
              <label key={name}>
                <input
                  type="checkbox"
                  checked={activeProsumerNames.includes(name)}
                  onChange={() => toggleProsumer(name)}
                />
                {name}
              </label>
            ))}
        </div>
      </div>
      {PROSUMER_SECTIONS.map(section => {
        const sectionColumns = PROSUMER_COLUMNS[section.id].map(([key, label]) => ({ key, label }));
        const sectionSelected = selectedKpis[section.id] ?? [];
        const sectionSort = sectionSorts[section.id] ?? { key: null, direction: "asc" };
        const sortedRows = sortProsumerRows(filteredProsumerRows, sectionSort);
        return (
          <section className="result-section" key={section.id}>
            <SectionHeading title={section.title} description={section.description} color={section.color} />
            <KpiTable
              columns={sectionColumns}
              rows={sortedRows}
              sort={sectionSort}
              onSortChange={sort => handleSectionSort(section.id, sort)}
              label={`${section.title} by prosumer`}
              selectedKpis={sectionSelected}
              onKpiToggle={key => handleKpiToggle(section.id, key)}
              onProsumerClick={openProsumer}
              period={period}
            />
            <KpiChartExplorer
              columns={sectionColumns}
              rows={sortedRows}
              color={section.color}
              selectedKpis={sectionSelected}
              onKpiToggle={key => handleKpiToggle(section.id, key)}
              period={period}
            />
          </section>
        );
      })}
    </main>
  );
}
