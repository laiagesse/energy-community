import { describe, expect, it } from "vitest";
import {
  communityKpiSections,
  defaultSelectedIndicators,
} from "../data/communityKpiConfig";

describe("communityKpiConfig", () => {
  const allIndicators = communityKpiSections.flatMap((section) => section.indicators);

  it("has unique indicator IDs", () => {
    const ids = allIndicators.map((item) => item.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("contains all defaultSelectedIndicators", () => {
    const idSet = new Set(allIndicators.map((item) => item.id));
    for (const defaultId of defaultSelectedIndicators) {
      expect(idSet.has(defaultId)).toBe(true);
    }
  });

  it("uses monthsWhenSubAnnual for payback and carbonPaybackTime", () => {
    const payback = allIndicators.find((item) => item.id === "payback");
    const carbonPayback = allIndicators.find((item) => item.id === "carbonPaybackTime");

    expect(payback.monthsWhenSubAnnual).toBe(true);
    expect(payback.alwaysInMonths).toBeUndefined();
    expect(carbonPayback.monthsWhenSubAnnual).toBe(true);
    expect(carbonPayback.alwaysInMonths).toBeUndefined();
  });

  it("computes p2pCoverage accurately and guards missing values", () => {
    const p2p = allIndicators.find((item) => item.id === "p2pCoverage");
    expect(
      p2p.getValue({
        selfSufficiency: { value: 0.4 },
        gridDependency: { value: 0.35 },
      })
    ).toBeCloseTo(0.25);
    expect(
      p2p.getValue({
        selfSufficiency: { value: 0.7 },
        gridDependency: { value: 0.5 },
      })
    ).toBe(0);
    expect(p2p.getValue({ selfSufficiency: { value: 0.4 } })).toBeNull();
  });
});