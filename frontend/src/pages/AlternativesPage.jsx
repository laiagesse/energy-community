import { Check, CheckCheck, X, Lock } from "lucide-react";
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
    desc: "Each member sells at their own price.",
  },
  {
    id: "one-price",
    name: "Single price",
    desc: "One price for everyone.",
  },
  {
    id: "social",
    name: "Social priority",
    desc: "Priority for those who have saved the least.",
  },
  {
    id: "environmental",
    name: "Environmental priority",
    desc: "Surplus energy goes to other members first.",
  },
];

export default function AlternativesPage() {
  const { alternatives, setAlternatives, community } = useWizard();
  const selectedMonths = alternatives.selectedMonths ?? MONTHS.map((month) => month.id);
  const selectedP2P = alternatives.selectedP2P ?? [];

  const communityRule = community.p2pRule;

  const updateSelection = (key, value) => {
    setAlternatives((previous) => ({
      ...previous,
      [key]: value,
    }));
  };

  const toggleItem = (key, item) => {
    if (key === "selectedP2P" && item === communityRule) return;

    const current = key === "selectedMonths" ? selectedMonths : selectedP2P;
    updateSelection(
      key,
      current.includes(item)
        ? current.filter((value) => value !== item)
        : [...current, item]
    );
  };

  const allMonthsSelected = selectedMonths.length === MONTHS.length;
  const totalSimulations = selectedMonths.length * selectedP2P.length;
  const estimatedHours = (totalSimulations * 2) / 60;
  const isDisabled = selectedMonths.length === 0 || selectedP2P.length === 0;

  return (
    <main className="page-width alternatives-page">
      <DataHeader
        step={4}
        title="Alternatives to compare"
        description="Choose the months and energy-sharing approaches you want to compare in the simulation."
      />

      <StepProgress current={4} />

      <div className="alternatives-sections">
        <SectionCard
          title="Months"
          description="Select the months you want to include in the comparison. You can select all months or clear the selection."
          action={
            <div className="month-selection-actions">
              <button
                type="button"
                className="button-secondary icon-text-button"
                onClick={() =>
                  updateSelection(
                    "selectedMonths",
                    MONTHS.map((month) => month.id)
                  )
                }
                disabled={allMonthsSelected}
              >
                <CheckCheck size={14} />
                Select all
              </button>

              <button
                type="button"
                className="button-secondary icon-text-button"
                onClick={() => updateSelection("selectedMonths", [])}
                disabled={selectedMonths.length === 0}
              >
                <X size={14} />
                Deselect all
              </button>
            </div>
          }
        >
          <div className="check-chip-grid">
            {MONTHS.map((month) => {
              const selected = selectedMonths.includes(month.id);

              return (
                <label
                  key={month.id}
                  className={`check-chip ${selected ? "selected" : ""}`}
                >
                  <input
                    type="checkbox"
                    checked={selected}
                    onChange={() =>
                      toggleItem("selectedMonths", month.id)
                    }
                  />

                  <span className="factor-checkbox" aria-hidden="true">
                    {selected && <Check size={11} strokeWidth={3} />}
                  </span>

                  <span>{month.label}</span>
                </label>
              );
            })}
          </div>
        </SectionCard>

        <SectionCard
          title="Community energy-sharing approach"
          description="Select the energy-sharing approaches you want to compare. The approach configured for your community is automatically included."
        >
          <div className="rule-grid">
            {P2P_RULES.map((rule) => {
              const isFixed = rule.id === communityRule;
              const selected =
                isFixed || selectedP2P.includes(rule.id);

              return (
                <label
                  key={rule.id}
                  className={`rule-option ${
                    selected ? "selected" : ""
                  } ${isFixed ? "locked" : ""}`}
                >
                  <input
                    type="checkbox"
                    checked={selected}
                    disabled={isFixed}
                    onChange={() =>
                      toggleItem("selectedP2P", rule.id)
                    }
                  />

                  <span className="factor-checkbox" aria-hidden="true">
                    {selected && <Check size={11} strokeWidth={3} />}
                  </span>

                  <span className="rule-option-content">
                    <strong>{rule.name}</strong>
                    <span>{rule.desc}</span>

                    {isFixed && (
                      <span className="locked-note">
                        <Lock size={12} />
                        Required: selected in Community configuration
                      </span>
                    )}
                  </span>
                </label>
              );
            })}
          </div>
        </SectionCard>
      </div>

      <div className="alternatives-overview">
        <SectionCard
          title="Comparison summary"
          description="The simulation will evaluate every combination of the selected months and sharing approaches."
          className="overview-summary-card"
        >
          <div className="simulation-count">
            <strong>{totalSimulations}</strong>
            <span>
              {totalSimulations === 1 ? "simulation" : "simulations"}
            </span>
          </div>

          <p className="combination-summary">
            {selectedMonths.length}{" "}
            {selectedMonths.length === 1 ? "month" : "months"}
            {" × "}
            {selectedP2P.length}{" "}
            {selectedP2P.length === 1
              ? "sharing approach"
              : "sharing approaches"}
          </p>

          <p className="combination-summary">
            Estimated time: {estimatedHours.toFixed(1)} hours
          </p>

          {isDisabled && (
            <p className="field-error" role="alert">
              Select at least one month to continue.
            </p>
          )}
        </SectionCard>
      </div>

      <DataFooter
        step={4}
        status={`${totalSimulations} simulations ready`}
        detail="Next step: review your configuration"
        nextTo="/configure/review"
        previousTo="/configure/prosumers"
        disabled={isDisabled}
      />
    </main>
  );
}
