import { useNavigate } from "react-router-dom";

const DEFAULT_STEPS = [
  { label: "Data", path: "/configure/data" },
  { label: "Community", path: "/configure/community" },
  { label: "Prosumers", path: "/configure/prosumers" },
  { label: "Alternatives", path: "/configure/alternatives" },
  { label: "Review", path: "/configure/review" },
];

export default function StepProgress({
  currentStep,
  current,
  step,
  steps = DEFAULT_STEPS,
  onStepClick,
}) {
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
    <nav className="step-progress" aria-label="Simulation configuration steps">
      {steps.map((item, index) => {
        const stepNumber = index + 1;
        const isCompleted = stepNumber < activeStep;
        const isCurrent = stepNumber === activeStep;
        const isReached = stepNumber <= activeStep;
        const isLineDone = stepNumber < activeStep;

        return (
          <div className="step-item" key={item.path || item.label}>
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
                {item.label}
              </span>
            </button>
          </div>
        );
      })}
    </nav>
  );
}