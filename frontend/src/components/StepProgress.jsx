import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";

const DEFAULT_STEPS = [
  { labelKey: "steps.data", path: "/configure/data" },
  { labelKey: "steps.community", path: "/configure/community" },
  { labelKey: "steps.prosumers", path: "/configure/prosumers" },
  { labelKey: "steps.scenarios", path: "/configure/alternatives" },
  { labelKey: "steps.review", path: "/configure/review" },
];

export default function StepProgress({
  currentStep,
  current,
  step,
  steps = DEFAULT_STEPS,
  onStepClick,
}) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const activeStep = currentStep ?? current ?? step ?? 1;

  const handleStepSelect = (item, stepNumber) => {
    if (stepNumber >= activeStep) return;

    if (onStepClick) {
      onStepClick(stepNumber, item);
      return;
    }

    if (item.path) {
      navigate(item.path);
    }
  };

  return (
    <nav className="step-progress" aria-label={t("steps.aria")}>
      {steps.map((item, index) => {
        const stepNumber = index + 1;
        const isCompleted = stepNumber < activeStep;
        const isCurrent = stepNumber === activeStep;
        const isReached = stepNumber <= activeStep;
        const isLineDone = stepNumber < activeStep;
        const label = item.labelKey ? t(item.labelKey) : item.label;

        return (
          <div className="step-item" key={item.path || label}>
            {index < steps.length - 1 && (
              <span
                className={`step-line ${isLineDone ? "done" : ""}`}
                aria-hidden="true"
              />
            )}

            <button
              type="button"
              className={`step-trigger ${isCompleted ? "is-clickable" : ""}`}
              disabled={!isCompleted}
              aria-current={isCurrent ? "step" : undefined}
              onClick={() => handleStepSelect(item, stepNumber)}
            >
              <span
                className={`step-number ${isReached ? "done" : ""} ${
                  isCurrent ? "current" : ""
                }`}
              >
                {stepNumber}
              </span>
              <span className={`step-label ${isCurrent ? "current" : ""}`}>
                {label}
              </span>
            </button>
          </div>
        );
      })}
    </nav>
  );
}
