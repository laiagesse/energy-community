export const PROSUMER_SECTIONS = [
  { id: "energy", titleKey: "sections.energy.title", color: "#2264ad" },
  { id: "economic", titleKey: "sections.economics.title", descriptionKey: "sections.economics.description", color: "#d99b00" },
  { id: "social", titleKey: "sections.social.title", descriptionKey: "sections.social.description", color: "#8f2436" },
  { id: "environmental", titleKey: "sections.environmental.title", color: "#267a47" },
];

export const PROSUMER_COLUMN_KEYS = {
  energy: [
    "prosumer",
    "selfConsumption",
    "selfSufficiency",
    "gridDependency",
    "p2pSurplus",
    "p2pParticipation",
    "netP2p",
    "sharedEnergy",
  ],
  economic: [
    "prosumer",
    "finalBill",
    "saved",
    "billReduction",
    "totalInvested",
    "annualProfit",
    "payback",
  ],
  social: [
    "prosumer",
    "investmentContribution",
    "savingsAppropriation",
  ],
  environmental: [
    "prosumer",
    "avoidedEmissions",
    "environmentalImpact",
    "carbonPayback",
    "carbonDebt",
  ],
};

// Backwards-compatible default English columns (translated dynamically via i18n keys in components)
export const PROSUMER_COLUMNS = {
  energy: [
    ["prosumer", "Prosumer"],
    ["selfConsumption", "Direct self-consumption"],
    ["selfSufficiency", "Self-sufficiency"],
    ["gridDependency", "Grid dependency"],
    ["p2pSurplus", "P2P surplus share"],
    ["p2pParticipation", "Total P2P exchanged"],
    ["netP2p", "Net P2P balance"],
    ["sharedEnergy", "Net grid balance"],
  ],
  economic: [
    ["prosumer", "Prosumer"],
    ["finalBill", "Final electricity bill"],
    ["saved", "Total saved"],
    ["billReduction", "Bill reduction"],
    ["totalInvested", "Total invested"],
    ["annualProfit", "Investment profit"],
    ["payback", "Payback time"],
  ],
  social: [
    ["prosumer", "Prosumer"],
    ["investmentContribution", "Investment contribution"],
    ["savingsAppropriation", "Savings share"],
  ],
  environmental: [
    ["prosumer", "Prosumer"],
    ["avoidedEmissions", "Avoided emissions"],
    ["environmentalImpact", "Environmental impact vs. grid"],
    ["carbonPayback", "Carbon payback time"],
    ["carbonDebt", "Upfront carbon debt"],
  ],
};

// Comparisons are allowed only when the unit and scale are known to match.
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
  avoidedEmissions: { unit: "kg", group: "avoided-emissions", scale: 1 },
  environmentalImpact: { unit: "%", group: "environmental-impact", scale: 100 },
  carbonDebt: { unit: "kg", group: "carbon-debt", scale: 1 },
  carbonPayback: { unit: "years", group: "carbon-payback", scale: 1 },
};

export function getKpiMeta(key) {
  return KPI_META[key] ?? { unit: "value", group: key, scale: 1 };
}
