export const initialScenarios = [
  {
    id: "scenario-a",
    label: "Scenario 1",
    color: "#2e7d4b",
    marker: "●",
  },
  {
    id: "scenario-b",
    label: "Scenario 2",
    color: "#2264ad",
    marker: "■",
  },
  {
    id: "scenario-c",
    label: "Scenario 3",
    color: "#c78500",
    marker: "◆",
  },
];

export const defaultSelectedIndicators = [
  "selfSufficiency",
  "selfConsumption",
  "gridDependency",
  "totalSaved",
  "avoidedEmissions",
  "fairness",
];

export const dimensions = [
  {
    id: "economic",
    label: "Economics",
    color: "#d99b00",
    icon: "",
    indicators: [
      {
        id: "totalFinalBill",
        label: "Final electricity bill",
        direction: "lower",
        format: "currency",
      },
      {
        id: "totalSaved",
        label: "Total saved",
        direction: "higher",
        format: "currency",
      },
      {
        id: "baselinePovertyHelp",
        label: "Average households equivalent",
        direction: "higher",
        format: "households",
      },
    ],
  },
  {
    id: "energy",
    label: "Energy",
    color: "#2264ad",
    icon: "",
    indicators: [
      {
        id: "selfSufficiency",
        label: "Self-sufficiency",
        direction: "higher",
        format: "percentage",
      },
      {
        id: "selfConsumption",
        label: "Direct self-consumption",
        direction: "higher",
        format: "percentage",
      },
      {
        id: "gridDependency",
        label: "Grid dependency",
        direction: "lower",
        format: "percentage",
      },
      {
        id: "selfSufficiencyGap",
        label: "Self-sufficiency gap",
        direction: "lower",
        format: "pp",
      },
    ],
  },
  {
    id: "environmental",
    label: "Environmental",
    color: "#267a47",
    icon: "",
    indicators: [
      {
        id: "avoidedEmissions",
        label: "Avoided emissions",
        direction: "higher",
        format: "emissions",
      },
      {
        id: "environmentalImpact",
        label: "Environmental impact vs. grid",
        direction: "lower",
        format: "percentage",
      },
      {
        id: "carbonPaybackTime",
        label: "Carbon payback time",
        direction: "lower",
        format: "years",
      },
    ],
  },
  {
    id: "social",
    label: "Social",
    color: "#8f2436",
    icon: "",
    indicators: [
      {
        id: "fairness",
        label: "Fairness index",
        direction: "closestOne",
        format: "index",
      },
    ],
  },
];
