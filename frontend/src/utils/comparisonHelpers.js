import { formatByFormat } from "./formatKpi";
import { getSectionColor } from "./sectionTheme";

export const SCENARIO_MARKERS = ["●", "■", "◆", "▲", "★", "⬟", "✦", "✚"];
export const SCENARIO_COLORS = [
  "#2e7d4b",
  "#2264ad",
  "#c78500",
  "#c25949",
  "#7c5295",
  "#1f7a7a",
  "#8b744b",
  "#7c8541",
];

function toLetters(index) {
  let value = index + 1;
  let label = "";
  while (value > 0) {
    value--;
    label = String.fromCharCode(65 + (value % 26)) + label;
    value = Math.floor(value / 26);
  }
  return label;
}

export function getScenarioBadge(index, prefix = "") {
  const marker = SCENARIO_MARKERS[index % SCENARIO_MARKERS.length];
  const suffix =
    index >= SCENARIO_MARKERS.length
      ? String(Math.floor(index / SCENARIO_MARKERS.length) + 1)
      : "";
  return {
    marker: `${marker}${suffix}`,
    color: SCENARIO_COLORS[index % SCENARIO_COLORS.length],
    label: prefix ? `${prefix} ${toLetters(index)}` : "",
  };
}

export function formatComparisonValue(value, format, lang) {
  return formatByFormat(value, format, lang);
}

export function getComparisonIndicatorValue(indicator, kpiData, period) {
  if (!kpiData?.periods) return null;

  const selectedPeriod = kpiData.periods.find(
    (item) => item.id.toLowerCase() === period.toLowerCase()
  );
  if (!selectedPeriod?.kpis) return null;

  if (typeof indicator.getValue === "function") {
    return indicator.getValue(selectedPeriod.kpis, period);
  }

  const raw = selectedPeriod.kpis[indicator.id]?.value ?? null;
  if (raw === null || raw === undefined) return null;

  const number = Number(raw);
  if (!Number.isFinite(number)) return null;

  if (indicator.alwaysInMonths) return number / 12;
  if (indicator.monthsWhenSubAnnual && period.toLowerCase() !== "annual") {
    return number / 12;
  }

  return number;
}

export function getBestColumnIndex(indicator, values) {
  if (indicator.direction === "none") return -1;

  const valid = values
    .map((raw, index) => {
      if (raw === null || raw === undefined) return null;
      const value = Number(raw);
      return Number.isFinite(value) ? { value, index } : null;
    })
    .filter(Boolean);

  if (valid.length < 2) return -1;

  if (indicator.direction === "higher") {
    return valid.reduce((best, item) => (item.value > best.value ? item : best)).index;
  }
  if (indicator.direction === "lower") {
    return valid.reduce((best, item) => (item.value < best.value ? item : best)).index;
  }
  if (indicator.direction === "closestOne") {
    return valid.reduce((best, item) =>
      Math.abs(item.value - 1) < Math.abs(best.value - 1) ? item : best
    ).index;
  }

  return -1;
}

export function normalizeSectionsWithTheme(sections) {
  return sections.map((section) => {
    const color = getSectionColor(section.id);
    return {
      ...section,
      color,
      indicators: section.indicators.map((indicator) => ({
        ...indicator,
        category: section.title,
        sectionId: section.id,
        color,
      })),
    };
  });
}
