import { useEffect, useState } from "react";
import { Lock } from "lucide-react";
import { useWizard } from "../context/WizardContext";
import { SectionCard, DataFooter, DataHeader } from "../components/WizardUI";
import StepProgress from "../components/StepProgress";

const MONTHS = [
  { id: "january", label: "January" },
  { id: "february", label: "February" },
  { id: "march", label: "March" },
  { id: "april", label: "April" },
  { id: "may", label: "May" },
  { id: "june", label: "June" },
  { id: "july", label: "July" },
  { id: "august", label: "August" },
  { id: "september", label: "September" },
  { id: "october", label: "October" },
  { id: "november", label: "November" },
  { id: "december", label: "December" },
];

const P2P_RULES = [
  {
    id: "market",
    name: "Market price",
    desc: "Members set their own selling prices, and energy is purchased from the cheapest available offer first.",
  },
  {
    id: "one-price",
    name: "Single price",
    desc: "All energy exchanges use the same price, determined by supply and demand.",
  },
  {
    id: "social",
    name: "Social priority",
    desc: "Priority is given to members who have achieved the lowest savings so far.",
  },
  {
    id: "environmental",
    name: "Environmental priority",
    desc: "Surplus energy is traded with other community members before being exported to the grid.",
  },
];

function formatDuration(totalMinutes) {
  if (totalMinutes === 0) return "0 min";
  if (totalMinutes < 60) return `${totalMinutes} min`;
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return minutes === 0 ? `${hours} h` : `${hours} h ${minutes} min`;
}

export default function AlternativesPage() {
  const { alternatives, setAlternatives, community } = useWizard();
  const [showErrors, setShowErrors] = useState(false);

  const selectedMonths = alternatives.selectedMonths ?? MONTHS.map((month) => month.id);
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

  const allMonthsSelected = selectedMonths.length === MONTHS.length;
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
        title="Scenarios"
        description="Choose the evaluation months and energy-sharing rules to compare in the simulation."
      />

      <StepProgress current={4} />

      <div className="alternatives-sections">
        <SectionCard
          title="Evaluation months"
          description="Select the months you want to include in the comparison."
          action={
            <div className="quiet-toggle-group">
              <button
                type="button"
                className="quiet-toggle-btn"
                onClick={() =>
                  updateSelection(
                    "selectedMonths",
                    MONTHS.map((month) => month.id)
                  )
                }
                disabled={allMonthsSelected}
              >
                Select all
              </button>
              <span className="quiet-toggle-sep">·</span>
              <button
                type="button"
                className="quiet-toggle-btn"
                onClick={() => updateSelection("selectedMonths", [])}
                disabled={selectedMonths.length === 0}
              >
                Deselect all
              </button>
            </div>
          }
        >
          <div className="month-pill-grid">
            {MONTHS.map((month) => {
              const selected = selectedMonths.includes(month.id);

              return (
                <button
                  key={month.id}
                  type="button"
                  aria-pressed={selected}
                  className={`month-pill ${selected ? "selected" : ""}`}
                  onClick={() => toggleItem("selectedMonths", month.id)}
                >
                  {month.label}
                </button>
              );
            })}
          </div>
        </SectionCard>

        <SectionCard
          title="Energy sharing rules"
          description="Select the rules to compare against the community baseline."
        >
          <div className="rule-grid">
            {P2P_RULES.map((rule) => {
              const isFixed = rule.id === communityRule;
              const selected = isFixed || effectiveSelectedP2P.includes(rule.id);

              return (
                <button
                  key={rule.id}
                  type="button"
                  aria-pressed={selected}
                  disabled={isFixed}
                  className={`rule-option ${selected ? "selected" : ""} ${isFixed ? "locked" : ""}`}
                  onClick={() => toggleItem("selectedP2P", rule.id)}
                >
                  <span className="rule-option-header">
                    <strong>{rule.name}</strong>
                    {isFixed && (
                      <span className="baseline-badge">
                        <Lock size={11} />
                        Baseline
                      </span>
                    )}
                  </span>
                  <span className="rule-option-desc">{rule.desc}</span>
                </button>
              );
            })}
          </div>
        </SectionCard>
      </div>

      <section className="scenario-matrix-bar">
        <div className="scenario-metric">
          <span className="scenario-metric-label">Evaluation months</span>
          <div className="scenario-metric-value">
            <strong>{selectedMonths.length}</strong>
            <span>of {MONTHS.length} months</span>
          </div>
        </div>

        <div className="scenario-metric">
          <span className="scenario-metric-label">Sharing rules</span>
          <div className="scenario-metric-value">
            <strong>{effectiveSelectedP2P.length}</strong>
            <span>of {P2P_RULES.length} rules</span>
          </div>
        </div>

        <div className="scenario-metric">
          <span className="scenario-metric-label">Scenarios</span>
          <div className="scenario-metric-value">
            <strong>{totalScenarios}</strong>
            <span>
              {selectedMonths.length} × {effectiveSelectedP2P.length} combinations
            </span>
          </div>
        </div>

        <div className="scenario-metric">
          <span className="scenario-metric-label">Estimated runtime</span>
          <div className="scenario-metric-value">
            <strong>{formatDuration(estimatedMinutes)}</strong>
          </div>
        </div>
      </section>

      {showErrors && !canContinue && (
        <p className="validation-summary">
          Select at least one month to continue.
        </p>
      )}

      <DataFooter
        step={4}
        status={
          totalScenarios === 1
            ? "1 scenario configured"
            : `${totalScenarios} scenarios configured`
        }
        detail={
          canContinue
            ? "Next step: Review"
            : "Select at least one month to continue."
        }
        nextTo="/configure/review"
        previousTo="/configure/prosumers"
        onNext={next}
      />
    </main>
  );
}