import i18n, { getIntlLocale } from "../i18n";

/**
 * Single source of truth for decimal precision and unit formatting across the UI.
 * (Excel exports in the backend are intentionally untouched.)
 *
 * Precision rules by unit type:
 * - Currency (€):           0 decimals
 * - Emissions (kg):         0 decimals
 * - Energy (kWh):           1 decimal
 * - Percentages (%):        1 decimal
 * - Percentage points (pp): 1 decimal
 * - Time / payback (years): 1 decimal
 * - Households equivalent:  1 decimal
 * - Fairness index:         3 decimals
 */
export const UNIT_DECIMALS = {
  currency: 0,
  emissions: 0,
  energy: 1,
  percentage: 1,
  pp: 1,
  years: 1,
  months: 1,
  households: 1,
  index: 3,
  number: 1,
};

const INTEGER_KPIS = new Set([
  "totalFinalBill",
  "totalSaved",
  "totalInvested",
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
  "p2pCoverage",
  "annualProfit",
  "profit",
  "billReduction",
  "gainAppropriation",
  "savingsAppropriation",
  "investmentContribution",
  "environmentalImpact",
]);

const ALREADY_SCALED_PERCENTAGE_KPIS = new Set(["billReduction"]);

const CARBON_PAYBACK_KPIS = new Set([
  "carbonPayback",
  "carbonPaybackTime",
]);

const FINANCIAL_PAYBACK_KPIS = new Set([
  "payback",
]);

const UNITS = {
  netP2p: " kWh",
  p2pParticipation: " kWh",
  sharedEnergy: " kWh",
  totalLoad: " kWh",
  energySurplus: " kWh",
  finalBill: " €",
  saved: " €",
  totalFinalBill: " €",
  totalSaved: " €",
  totalInvested: " €",
  selfSufficiencyGap: " pp",
  avoidedEmissions: " kg",
  carbonDebt: " kg",
};

export function getKpiDecimals(key) {
  if (INTEGER_KPIS.has(key)) return 0;
  if (key === "fairness") return UNIT_DECIMALS.index;
  return 1;
}

export function formatNumber(value, decimals = 1, lang) {
  if (value === null || value === undefined || value === "") return "—";
  const num = Number(value);
  if (!Number.isFinite(num)) return "—";
  return new Intl.NumberFormat(getIntlLocale(lang), {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(num);
}

export function formatCurrency(value, lang) {
  if (value === null || value === undefined || value === "") return "—";
  const num = Number(value);
  if (!Number.isFinite(num)) return "—";
  return `${formatNumber(num, UNIT_DECIMALS.currency, lang)} €`;
}

export function formatEnergy(value, lang) {
  if (value === null || value === undefined || value === "") return "—";
  const num = Number(value);
  if (!Number.isFinite(num)) return "—";
  return `${formatNumber(num, UNIT_DECIMALS.energy, lang)} kWh`;
}

export function formatEmissions(value, lang) {
  if (value === null || value === undefined || value === "") return "—";
  const num = Number(value);
  if (!Number.isFinite(num)) return "—";
  return `${formatNumber(num, UNIT_DECIMALS.emissions, lang)} kg`;
}

/** Formats an already-percentage value (e.g. 42.3 -> "42.3%"). */
export function formatPercent(value, lang) {
  if (value === null || value === undefined || value === "") return "—";
  const num = Number(value);
  if (!Number.isFinite(num)) return "—";
  return `${formatNumber(num, UNIT_DECIMALS.percentage, lang)}%`;
}

/** Formats a ratio value (e.g. 0.423 -> "42.3%"). */
export function formatRatioPercent(value, lang) {
  if (value === null || value === undefined || value === "") return "—";
  const num = Number(value);
  if (!Number.isFinite(num)) return "—";
  return formatPercent(num * 100, lang);
}

export function formatYears(value, lang) {
  if (value === null || value === undefined || value === "") return "—";
  const num = Number(value);
  if (!Number.isFinite(num)) return "—";
  const t = i18n.getFixedT(lang || i18n.language);
  return `${formatNumber(num, UNIT_DECIMALS.years, lang)} ${t("common.years")}`;
}

export function formatByFormat(value, format, lang) {
  if (value === null || value === undefined || value === "") return "—";
  const num = Number(value);
  if (!Number.isFinite(num)) return "—";
  const t = i18n.getFixedT(lang || i18n.language);

  switch (format) {
    case "percentage":
      return `${formatNumber(num * 100, UNIT_DECIMALS.percentage, lang)}%`;
    case "pp":
      return `${formatNumber(num * 100, UNIT_DECIMALS.pp, lang)} pp`;
    case "currency":
      return `${formatNumber(num, UNIT_DECIMALS.currency, lang)} €`;
    case "energy":
      return `${formatNumber(num, UNIT_DECIMALS.energy, lang)} kWh`;
    case "emissions":
      return `${formatNumber(num, UNIT_DECIMALS.emissions, lang)} kg`;
    case "years":
      return `${formatNumber(num, UNIT_DECIMALS.years, lang)} ${t("common.years")}`;
    case "months":
      return `${formatNumber(num, UNIT_DECIMALS.months, lang)} ${t("common.months")}`;
    case "households":
      return `${formatNumber(num, UNIT_DECIMALS.households, lang)} ${t("common.households")}`;
    case "index":
      return formatNumber(num, UNIT_DECIMALS.index, lang);
    default:
      return formatNumber(num, UNIT_DECIMALS.number, lang);
  }
}

export function formatKpiValue(value, key, period, lang) {
  if (value === null || value === undefined || value === "") return "—";
  const num = Number(value);
  if (!Number.isFinite(num)) return typeof value === "string" ? value : "—";

  const decimals = getKpiDecimals(key);
  const isFractionalPercentage =
    PERCENTAGE_KPIS.has(key) && !ALREADY_SCALED_PERCENTAGE_KPIS.has(key);
  const shouldConvertPaybackToYears =
    CARBON_PAYBACK_KPIS.has(key) ||
    (FINANCIAL_PAYBACK_KPIS.has(key) && period !== "annual");

  const displayValue =
    isFractionalPercentage || key === "selfSufficiencyGap"
      ? num * 100
      : shouldConvertPaybackToYears
        ? num / 12
        : num;

  const formatted = formatNumber(displayValue, decimals, lang);

  if (PERCENTAGE_KPIS.has(key)) return `${formatted}%`;
  if (FINANCIAL_PAYBACK_KPIS.has(key) || CARBON_PAYBACK_KPIS.has(key)) {
    const t = i18n.getFixedT(lang || i18n.language);
    return `${formatted} ${t("common.years")}`;
  }

  return `${formatted}${UNITS[key] ?? ""}`;
}
