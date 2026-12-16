import { Link } from "react-router-dom";
import { ArrowLeft, Download } from "lucide-react";
import CustomDropdown, {
  formatPeriodLabel,
  formatRuleLabel,
} from "./CustomDropdown";

export default function ResultsPageHeader({
  eyebrow = "RESULTS",
  subtitle,
  simulationId,
  simulationName,
  scenarios,
  experiments = [],
  loadingScenarios,
  loadingExperiments = false,
  scenario,
  alternative,
  onScenarioChange,
  onAlternativeChange,
  period,
  onPeriodChange,
  periods = [],
}) {
  const scenarioList = scenarios ?? experiments;
  const isLoadingRules = loadingScenarios ?? loadingExperiments;
  const activeRuleId = scenario ?? alternative ?? "";
  const handleRuleChange = onScenarioChange ?? onAlternativeChange;

  const hasExplicitBaseline = scenarioList.some((item) =>
    Boolean(item?.is_baseline ?? item?.isBaseline)
  );

  const ruleOptions = scenarioList.map((item, index) => ({
    id: item.id,
    label: formatRuleLabel(item),
    isCommunity: hasExplicitBaseline
      ? Boolean(item?.is_baseline ?? item?.isBaseline)
      : index === 0,
  }));

  const periodOptions = [
    ...periods.filter((item) => item.id === "annual"),
    ...periods.filter((item) => item.id !== "annual"),
  ].map((item) => ({
    id: item.id,
    label: formatPeriodLabel(item),
  }));

  const hasSelectors =
    isLoadingRules || ruleOptions.length > 0 || periodOptions.length > 0;

  return (
    <>
      <div className="results-header-top">
        <Link className="results-back-link" to="/results">
          <ArrowLeft size={14} aria-hidden="true" />
          <span>Change simulation</span>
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

      <div className="results-heading">
        <div className="results-title-block">
          {eyebrow && <span className="eyebrow">{eyebrow}</span>}
          <h1>{simulationName || simulationId}</h1>
          {subtitle && <p>{subtitle}</p>}
        </div>

        {hasSelectors && (
          <div className="results-selectors">
            {(isLoadingRules || ruleOptions.length > 0) && (
              <CustomDropdown
                id="results-rule-select"
                label="Energy sharing rule"
                options={ruleOptions}
                value={activeRuleId}
                onChange={handleRuleChange}
                disabled={isLoadingRules}
                placeholder={isLoadingRules ? "Loading..." : "Select rule"}
              />
            )}

            {periodOptions.length > 0 && (
              <CustomDropdown
                id="results-period-select"
                label="Period"
                options={periodOptions}
                value={period ?? ""}
                onChange={onPeriodChange}
                placeholder="Select period"
              />
            )}
          </div>
        )}
      </div>
    </>
  );
}