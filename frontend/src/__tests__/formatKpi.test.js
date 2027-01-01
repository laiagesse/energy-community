import { describe, expect, it, vi } from "vitest";

vi.mock("../i18n", () => ({
  default: {
    language: "en",
    getFixedT: () => (key) =>
      ({
        "common.years": "years",
        "common.months": "months",
        "common.households": "households",
      }[key] ?? key),
  },
  getIntlLocale: (lang) => (lang === "ca" ? "ca-ES" : "en-GB"),
}));

import {
  formatByFormat,
  formatCurrency,
  formatEmissions,
  formatEnergy,
  formatKpiValue,
  formatNumber,
  formatPercent,
  formatRatioPercent,
  getKpiDecimals,
} from "../utils/formatKpi";

describe("formatKpi", () => {
  it("returns em dash for empty or non-finite values", () => {
    expect(formatNumber(null)).toBe("—");
    expect(formatNumber(undefined)).toBe("—");
    expect(formatNumber("")).toBe("—");
    expect(formatNumber(NaN)).toBe("—");
    expect(formatCurrency(Infinity, "en")).toBe("—");
  });

  it("applies expected decimal precision by KPI key", () => {
    expect(getKpiDecimals("totalSaved")).toBe(0);
    expect(getKpiDecimals("avoidedEmissions")).toBe(0);
    expect(getKpiDecimals("fairness")).toBe(3);
    expect(getKpiDecimals("selfSufficiency")).toBe(1);
  });

  it("formats basic units properly", () => {
    expect(formatCurrency(1234.6, "en")).toBe("1,235 €");
    expect(formatEnergy(42.34, "en")).toBe("42.3 kWh");
    expect(formatEmissions(980.2, "en")).toBe("980 kg");
    expect(formatPercent(42.34, "en")).toBe("42.3%");
    expect(formatRatioPercent(0.4234, "en")).toBe("42.3%");
  });

  it("does not double-scale billReduction", () => {
    expect(formatKpiValue(25.4, "billReduction", "annual", "en")).toBe("25.4%");
    expect(formatKpiValue(0.254, "selfSufficiency", "annual", "en")).toBe("25.4%");
  });

  it("converts financial and carbon payback from months to years only for sub-annual periods", () => {
    expect(formatKpiValue(24, "payback", "january", "en")).toBe("2.0 years");
    expect(formatKpiValue(2.0, "payback", "annual", "en")).toBe("2.0 years");

    expect(formatKpiValue(43.2, "carbonPayback", "january", "en")).toBe("3.6 years");
    expect(formatKpiValue(3.6, "carbonPayback", "annual", "en")).toBe("3.6 years");
    expect(formatKpiValue(43.2, "carbonPaybackTime", "january", "en")).toBe("3.6 years");
    expect(formatKpiValue(3.6, "carbonPaybackTime", "annual", "en")).toBe("3.6 years");
  });

  it("formats values via formatByFormat", () => {
    expect(formatByFormat(0.5, "percentage", "en")).toBe("50.0%");
    expect(formatByFormat(0.123, "pp", "en")).toBe("12.3 pp");
    expect(formatByFormat(0.91234, "index", "en")).toBe("0.912");
    expect(formatByFormat(1.5, "years", "en")).toBe("1.5 years");
  });
});