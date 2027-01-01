import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Lock } from "lucide-react";
import { useWizard } from "../context/WizardContext";
import { SectionCard, DataFooter, DataHeader } from "../components/WizardUI";
import StepProgress from "../components/StepProgress";

const MONTH_IDS = [
  "january", "february", "march", "april", "may", "june",
  "july", "august", "september", "october", "november", "december",
];

const RULE_IDS = ["market", "one-price", "social", "environmental"];

function formatDuration(totalMinutes) {
  if (totalMinutes === 0) return "0 min";
  if (totalMinutes < 60) return `${totalMinutes} min`;
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return minutes === 0 ? `${hours} h` : `${hours} h ${minutes} min`;
}

export default function AlternativesPage() {
  const { t } = useTranslation();
  const { alternatives, setAlternatives, community } = useWizard();
  const [showErrors, setShowErrors] = useState(false);

  const selectedMonths = alternatives.selectedMonths ?? MONTH_IDS;
  const selectedP2P = alternatives.selectedP2P ?? [];
  const communityRule = community.p2pRule;

  const effectiveSelectedP2P =
    communityRule && !selectedP2P.includes(communityRule)
      ? [communityRule, ...selectedP2P]
      : selectedP2P;

  const updateSelection = (key, value) => {
    setAlternatives((previous) => ({
      ...previous,
      [key]: value,
    }));
  };

  useEffect(() => {
    if (communityRule && !selectedP2P.includes(communityRule)) {
      updateSelection("selectedP2P", [communityRule, ...selectedP2P]);
    }
  }, [communityRule]);

  const toggleItem = (key, item) => {
    if (key === "selectedP2P" && item === communityRule) return;

    const current = key === "selectedMonths" ? selectedMonths : effectiveSelectedP2P;
    updateSelection(
      key,
      current.includes(item)
        ? current.filter((value) => value !== item)
        : [...current, item]
    );
  };

  const allMonthsSelected = selectedMonths.length === MONTH_IDS.length;
  const totalScenarios = selectedMonths.length * effectiveSelectedP2P.length;
  const estimatedMinutes = totalScenarios * 2;
  const canContinue = selectedMonths.length > 0 && effectiveSelectedP2P.length > 0;

  const next = () => {
    setShowErrors(true);
    return canContinue;
  };

  return (
    <main className="page-width alternatives-page">
      <DataHeader
        step={4}
        title={t("wizard.alternatives.title")}
        description={t("wizard.alternatives.description")}
      />

      <StepProgress current={4} />

      <div className="alternatives-sections">
        <SectionCard
          title={t("wizard.alternatives.monthsTitle")}
          description={t("wizard.alternatives.monthsDesc")}
          action={
            <div className="quiet-toggle-group">
              <button
                type="button"
                className="quiet-toggle-btn"
                onClick={() => updateSelection("selectedMonths", MONTH_IDS)}
                disabled={allMonthsSelected}
              >
                {t("common.selectAll")}
              </button>
              <span className="quiet-toggle-sep">·</span>
              <button
                type="button"
                className="quiet-toggle-btn"
                onClick={() => updateSelection("selectedMonths", [])}
                disabled={selectedMonths.length === 0}
              >
                {t("common.deselectAll")}
              </button>
            </div>
          }
        >
          <div className="month-pill-grid">
            {MONTH_IDS.map((monthId) => {
              const selected = selectedMonths.includes(monthId);

              return (
                <button
                  key={monthId}
                  type="button"
                  aria-pressed={selected}
                  className={`month-pill ${selected ? "selected" : ""}`}
                  onClick={() => toggleItem("selectedMonths", monthId)}
                >
                  {t(`months.${monthId}`)}
                </button>
              );
            })}
          </div>
        </SectionCard>

        <SectionCard
          title={t("common.sharingRules")}
          description={t("wizard.alternatives.rulesDesc")}
        >
          <div className="rule-grid">
            {RULE_IDS.map((ruleId) => {
              const isFixed = ruleId === communityRule;
              const selected = isFixed || effectiveSelectedP2P.includes(ruleId);

              return (
                <button
                  key={ruleId}
                  type="button"
                  aria-pressed={selected}
                  disabled={isFixed}
                  className={`rule-option ${selected ? "selected" : ""} ${isFixed ? "locked" : ""}`}
                  onClick={() => toggleItem("selectedP2P", ruleId)}
                >
                  <span className="rule-option-header">
                    <strong>{t(`rules.${ruleId}.label`)}</strong>
                    {isFixed && (
                      <span className="baseline-badge">
                        <Lock size={11} />
                        {t("common.baseline")}
                      </span>
                    )}
                  </span>
                  <span className="rule-option-desc">{t(`rules.${ruleId}.description`)}</span>
                </button>
              );
            })}
          </div>
        </SectionCard>
      </div>

      <section className="scenario-matrix-bar">
        <div className="scenario-metric">
          <span className="scenario-metric-label">{t("wizard.alternatives.monthsTitle")}</span>
          <div className="scenario-metric-value">
            <strong>{selectedMonths.length}</strong>
            <span>{t("wizard.alternatives.ofMonths", { total: MONTH_IDS.length })}</span>
          </div>
        </div>

        <div className="scenario-metric">
          <span className="scenario-metric-label">{t("common.sharingRules")}</span>
          <div className="scenario-metric-value">
            <strong>{effectiveSelectedP2P.length}</strong>
            <span>{t("wizard.alternatives.ofRules", { total: RULE_IDS.length })}</span>
          </div>
        </div>

        <div className="scenario-metric">
          <span className="scenario-metric-label">{t("steps.scenarios")}</span>
          <div className="scenario-metric-value">
            <strong>{totalScenarios}</strong>
            <span>
              {t("wizard.alternatives.combinations", {
                months: selectedMonths.length,
                rules: effectiveSelectedP2P.length,
              })}
            </span>
          </div>
        </div>

        <div className="scenario-metric">
          <span className="scenario-metric-label">{t("wizard.alternatives.estimatedRuntime")}</span>
          <div className="scenario-metric-value">
            <strong>{formatDuration(estimatedMinutes)}</strong>
          </div>
        </div>
      </section>

      {showErrors && !canContinue && (
        <p className="validation-summary">{t("wizard.alternatives.validationError")}</p>
      )}

      <DataFooter
        step={4}
        status={t("wizard.alternatives.configured", { count: totalScenarios })}
        detail={
          canContinue
            ? t("wizard.alternatives.nextStep")
            : t("wizard.alternatives.validationError")
        }
        nextTo="/configure/review"
        previousTo="/configure/prosumers"
        onNext={next}
      />
    </main>
  );
}
