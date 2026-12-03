
const INTEGER_KPIS = new Set([
  "totalFinalBill",
  "totalSaved",
  "finalBill",
  "saved",
  "avoidedEmissions",
  "carbonDebt",
]);

const PERCENTAGE_KPIS = new Set([
  "selfConsumption",
  "selfSufficiency",
  "gridDependency",
  "p2pDeficit",
  "p2pSurplus",
  "annualProfit",
  "profitPv",
  "profitWt",
  "profitBattery",
  "billReduction",
  "gainAppropriation",
  "savingsAppropriation",
  "investmentContribution",
  "environmentalImpact",
]);

const ALREADY_SCALED_PERCENTAGE_KPIS = new Set(["billReduction"]);

const CARBON_PAYBACK_KPIS = new Set([
  "carbonPayback",
  "pvPayback",
  "wtPayback",
  "batteryPayback",
]);

const UNITS = {
  netP2p: " kWh",
  p2pParticipation: " kWh",
  sharedEnergy: " kWh",
  totalLoad: " kWh",
  energySurplus: " kWh",
  finalBill: " €/month",
  saved: " €/month",
  totalInvested: " €",
  payback: " years",
  avoidedEmissions: " kg CO₂ eq",
  carbonDebt: " kg CO₂ eq",
  carbonPayback: " years",
  paybackPv: " years",
  paybackWt: " years",
  paybackBattery: " years",
  pvPayback: " years",
  wtPayback: " years",
  batteryPayback: " years",
};

const FINANCIAL_PAYBACK_KPIS = new Set([
  "payback",
  "paybackPv",
  "paybackWt",
  "paybackBattery",
]);

export function formatKpiValue(value, key, period) {
  if (value === null || value === undefined || value === "") return "—";
  if (typeof value !== "number") return value;

  const decimals = INTEGER_KPIS.has(key)
    ? 0
    : key === "fairness"
      ? 3
      : 1;

  const isFractionalPercentage = PERCENTAGE_KPIS.has(key)
    && !ALREADY_SCALED_PERCENTAGE_KPIS.has(key);
  const shouldConvertPaybackToYears = CARBON_PAYBACK_KPIS.has(key)
    || (FINANCIAL_PAYBACK_KPIS.has(key) && period !== "annual");
  const displayValue = isFractionalPercentage
    ? value * 100
    : shouldConvertPaybackToYears
      ? value / 12
      : value;

  const formatted = new Intl.NumberFormat("en-GB", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(displayValue);

  if (PERCENTAGE_KPIS.has(key)) return `${formatted} %`;
  if (FINANCIAL_PAYBACK_KPIS.has(key) || CARBON_PAYBACK_KPIS.has(key)) {
    return `${formatted} years`;
  }

  if ((key === "finalBill" || key === "saved") && period === "annual") {
    return `${formatted} €`;
  }

  return `${formatted}${UNITS[key] ?? ""}`;
}
