// Catàleg dels indicadors de comunitat disponibles a la comparació.
// Les metadades es defineixen al frontend; l'API només n'aporta els valors.
export const defaultSelectedIndicators = [
  "selfSufficiency",
  "selfConsumption",
  "gridDependency",
  "totalSaved",
  "avoidedEmissions",
  "fairness"
];

export const communityKpiSections = [
  {
    id: "economic",
    title: "Economics",
    color: "#b89b62",
    indicators: [
      {
        id: "totalFinalBill",
        label: "Community final electricity bill (€)",
        direction: "lower",
        format: "currency"
      },
      {
        id: "totalSaved",
        label: "Total saved (€)",
        direction: "higher",
        format: "currency"
      },
      {
        id: "baselinePovertyHelp",
        label: "Baseline poverty help (avg. households)",
        direction: "higher",
        format: "households"
      },
      {
        id: "totalInvested",
        label: "Total invested (€)",
        direction: "none",
        format: "currency"
      },
      {
        id: "profit",
        label: "Community profit (%)",
        direction: "higher",
        format: "percentage"
      },
      {
        id: "payback",
        label: "Community payback time (years)",
        direction: "lower",
        format: "years",
        monthsWhenSubAnnual: true
      }
    ]
  },
  {
    id: "energy",
    title: "Energy",
    color: "#3e7b48",
    indicators: [
      {
        id: "totalLoad",
        label: "Community electricity consumption (kWh)",
        direction: "none",
        format: "energy"
      },
      {
        id: "selfSufficiency",
        label: "Self-sufficiency (%)",
        direction: "higher",
        format: "percentage"
      },
      {
        id: "gridDependency",
        label: "Grid dependency (%)",
        direction: "lower",
        format: "percentage"
      },
      {
        id: "p2pCoverage",
        label: "P2P consumption coverage (%)",
        direction: "higher",
        format: "percentage",
        getValue: kpis => {
          const selfSufficiency = kpis.selfSufficiency?.value;
          const gridDependency = kpis.gridDependency?.value;
          if (selfSufficiency == null || gridDependency == null) return null;
          return Math.max(0, 1 - selfSufficiency - gridDependency);
        }
      },
      {
        id: "selfConsumption",
        label: "Direct self-consumption (%)",
        direction: "higher",
        format: "percentage"
      },
      {
        id: "energySurplus",
        label: "Total energy surplus (kWh)",
        direction: "none",
        format: "energy"
      },
      {
        id: "p2pSurplus",
        label: "P2P surplus exchange (%)",
        direction: "higher",
        format: "percentage"
      }
    ]
  },
  {
    id: "social",
    title: "Social",
    color: "#8a7799",
    indicators: [
      {
        id: "fairness",
        label: "Fairness index",
        direction: "closestOne",
        format: "index"
      },
      {
        id: "selfSufficiencyGap",
        label: "Self-sufficiency gap (pp)",
        direction: "lower",
        format: "pp"
      }
    ]
  },
  {
    id: "environmental",
    title: "Environmental",
    color: "#3d5e80",
    indicators: [
      {
        id: "avoidedEmissions",
        label: "Avoided emissions (kg CO₂ eq)",
        direction: "higher",
        format: "emissions"
      },
      {
        id: "environmentalImpact",
        label: "Environmental impact vs. grid (%)",
        direction: "lower",
        format: "percentage"
      },
      {
        id: "carbonPaybackTime",
        label: "Carbon payback time (years)",
        direction: "lower",
        format: "years",
        alwaysInMonths: true
      }
    ]
  }
];