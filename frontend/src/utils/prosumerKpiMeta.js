export const PROSUMER_SECTIONS = [
  { id: "energy", title: "Energy", color: "#3e7b48" },
  { id: "economic", title: "Economics", description: "Values and returns for the selected period", color: "#b89b62" },
  { id: "social", title: "Social", description: "Distribution of benefits, savings and investment", color: "#8a7799" },
  { id: "environmental", title: "Environmental", color: "#3d5e80" }
];

export const PROSUMER_COLUMNS = {
  energy: [
    ["prosumer", "Prosumer"],
    ["selfConsumption", "Self-consumption"],
    ["selfSufficiency", "Self-sufficiency"],
    ["gridDependency", "Grid dependency"],
    ["p2pSurplus", "P2P surplus traded"],
    ["p2pParticipation", "Total P2P exchanged"],
    ["netP2p", "Net P2P balance"],
    ["sharedEnergy", "Net grid balance"]
  ],
  economic: [
    ["prosumer", "Prosumer"],
    ["finalBill", "Final electricity bill"],
    ["saved", "Total saved"],
    ["billReduction", "Bill reduction"],
    ["totalInvested", "Total invested"],
    ["annualProfit", "Prosumer profit"],
    ["payback", "Payback time"]
  ],
  social: [
    ["prosumer", "Prosumer"],
    ["investmentContribution", "Investment contribution"],
    ["savingsAppropriation", "Community savings share"]
  ],
  environmental: [
    ["prosumer", "Prosumer"],
    ["avoidedEmissions", "Avoided emissions"],
    ["environmentalImpact", "Environmental impact"],
    ["carbonPayback", "Carbon payback time"],
    ["carbonDebt", "Upfront carbon debt"]
  ]
};

// Comparisons are allowed only when the unit and scale are known to match.
// Less clearly defined indicators are intentionally restricted to one KPI at a time.
export const KPI_META = {
  selfConsumption: { unit: "%", group: "energy-ratios", scale: 100 },
  selfSufficiency: { unit: "%", group: "energy-ratios", scale: 100 },
  gridDependency: { unit: "%", group: "energy-ratios", scale: 100 },
  p2pSurplus: { unit: "%", group: "p2p-surplus", scale: 100 },
  p2pParticipation: { unit: "kWh", group: "energy-volume", scale: 1 },
  netP2p: { unit: "kWh", group: "energy-volume", scale: 1 },
  sharedEnergy: { unit: "kWh", group: "energy-volume", scale: 1 },
  finalBill: { unit: "€", group: "period-euros", scale: 1 },
  saved: { unit: "€", group: "period-euros", scale: 1 },
  billReduction: { unit: "%", group: "bill-reduction", scale: 1 },
  totalInvested: { unit: "€", group: "investment-euros", scale: 1 },
  annualProfit: { unit: "%", group: "period-profit", scale: 100 },
  payback: { unit: "years", group: "economic-payback", scale: 1 },
  savingsAppropriation: { unit: "%", group: "savings-appropriation", scale: 100 },
  investmentContribution: { unit: "%", group: "investment-contribution", scale: 100 },
  avoidedEmissions: { unit: "kg CO₂ eq", group: "avoided-emissions", scale: 1 },
  environmentalImpact: { unit: "%", group: "environmental-impact", scale: 100 },
  carbonDebt: { unit: "kg CO₂ eq", group: "carbon-debt", scale: 1 },
  carbonPayback: { unit: "years", group: "carbon-payback", scale: 1 }
};

export function getKpiMeta(key) {
  return KPI_META[key] ?? { unit: "value", group: key, scale: 1 };
}