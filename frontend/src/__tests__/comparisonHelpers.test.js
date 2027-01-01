import { describe, expect, it, vi } from "vitest";

vi.mock("../i18n", () => ({
  default: { language: "en", getFixedT: () => (k) => k },
  getIntlLocale: () => "en-GB",
}));

import {
  getBestColumnIndex,
  getComparisonIndicatorValue,
  getScenarioBadge,
} from "../utils/comparisonHelpers";

describe("comparisonHelpers", () => {
  it("generates scenario badges with Excel-style letters", () => {
    const first = getScenarioBadge(0, "Scenario");
    const second = getScenarioBadge(1, "Scenario");
    expect(first.label).toBe("Scenario A");
    expect(second.label).toBe("Scenario B");
    expect(first.marker).toBeTruthy();
    expect(first.color).toMatch(/^#/);
  });

  it("converts monthsWhenSubAnnual only when period is not annual", () => {
    const kpiData = {
      periods: [
        { id: "annual", kpis: { carbonPaybackTime: { value: 3.6 } } },
        { id: "january", kpis: { carbonPaybackTime: { value: 43.2 } } },
      ],
    };
    const indicator = { id: "carbonPaybackTime", monthsWhenSubAnnual: true };

    expect(getComparisonIndicatorValue(indicator, kpiData, "annual")).toBeCloseTo(3.6);
    expect(getComparisonIndicatorValue(indicator, kpiData, "january")).toBeCloseTo(3.6);
  });

  it("uses custom getValue when provided", () => {
    const kpiData = {
      periods: [
        {
          id: "annual",
          kpis: {
            selfSufficiency: { value: 0.3 },
            gridDependency: { value: 0.5 },
          },
        },
      ],
    };
    const indicator = {
      id: "p2pCoverage",
      getValue: (kpis) => Math.max(0, 1 - kpis.selfSufficiency.value - kpis.gridDependency.value),
    };

    expect(getComparisonIndicatorValue(indicator, kpiData, "annual")).toBeCloseTo(0.2);
  });

  it("selects the best column index according to direction", () => {
    expect(getBestColumnIndex({ direction: "higher" }, [10, 25, 18])).toBe(1);
    expect(getBestColumnIndex({ direction: "lower" }, [10, 25, 18])).toBe(0);
    expect(getBestColumnIndex({ direction: "closestOne" }, [0.7, 1.05, 1.3])).toBe(1);
    expect(getBestColumnIndex({ direction: "none" }, [10, 25])).toBe(-1);
    expect(getBestColumnIndex({ direction: "higher" }, [10, null])).toBe(-1);
  });
});