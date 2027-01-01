import { useState } from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { ArrowLeft, Download, Loader2 } from "lucide-react";
import { api } from "../api/api";
import CustomDropdown, {
  formatPeriodLabel,
  formatRuleLabel,
} from "./CustomDropdown";

export default function ResultsPageHeader({
  eyebrow,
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
  const { t } = useTranslation();
  const [exporting, setExporting] = useState(false);

  const resolvedEyebrow = eyebrow === undefined ? t("results.eyebrow") : eyebrow;
  const scenarioList = scenarios ?? experiments;
  const isLoadingRules = loadingScenarios ?? loadingExperiments;
  const activeRuleId = scenario ?? alternative ?? "";
  const handleRuleChange = onScenarioChange ?? onAlternativeChange;

  const hasExplicitBaseline = scenarioList.some((item) =>
    Boolean(item?.is_baseline ?? item?.isBaseline)
  );

  const ruleOptions = scenarioList.map((item, index) => ({
    id: item.id,
    label: formatRuleLabel(item, t),
    isCommunity: hasExplicitBaseline
      ? Boolean(item?.is_baseline ?? item?.isBaseline)
      : index === 0,
  }));

  const periodOptions = [
    ...periods.filter((item) => item.id === "annual"),
    ...periods.filter((item) => item.id !== "annual"),
  ].map((item) => ({
    id: item.id,
    label: formatPeriodLabel(item, t),
  }));

  const hasSelectors =
    isLoadingRules || ruleOptions.length > 0 || periodOptions.length > 0;

  const handleExport = async () => {
    if (!simulationId || exporting) return;
    try {
      setExporting(true);
      await api.downloadSimulationExcel(simulationId, simulationName || simulationId);
    } catch (err) {
      console.error("Error exporting simulation Excel:", err);
      window.alert(err.message || t("results.errors.exportFailed"));
    } finally {
      setExporting(false);
    }
  };

  return (
    <>
      <div className="results-header-top">
        <Link className="results-back-link" to="/results">
          <ArrowLeft size={14} aria-hidden="true" />
          <span>{t("common.changeSimulation")}</span>
        </Link>

        <button
          type="button"
          className="download-button"
          disabled={!simulationId || exporting}
          onClick={handleExport}
        >
          {exporting ? (
            <Loader2 size={14} className="sim-spin" aria-hidden="true" />
          ) : (
            <Download size={14} aria-hidden="true" />
          )}
          <span>{exporting ? t("common.exporting") : t("common.exportExcel")}</span>
        </button>
      </div>

      <div className="results-heading">
        <div className="results-title-block">
          {resolvedEyebrow && <span className="eyebrow">{resolvedEyebrow}</span>}
          <h1>{simulationName || simulationId}</h1>
          {subtitle && <p>{subtitle}</p>}
        </div>

        {hasSelectors && (
          <div className="results-selectors">
            {(isLoadingRules || ruleOptions.length > 0) && (
              <CustomDropdown
                id="results-rule-select"
                label={t("common.sharingRule")}
                options={ruleOptions}
                value={activeRuleId}
                onChange={handleRuleChange}
                disabled={isLoadingRules}
                placeholder={isLoadingRules ? t("common.loading") : t("common.select")}
              />
            )}

            {periodOptions.length > 0 && (
              <CustomDropdown
                id="results-period-select"
                label={t("common.period")}
                options={periodOptions}
                value={period ?? ""}
                onChange={onPeriodChange}
                placeholder={t("common.select")}
              />
            )}
          </div>
        )}
      </div>
    </>
  );
}
