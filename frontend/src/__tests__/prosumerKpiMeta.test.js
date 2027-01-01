import { describe, expect, it } from "vitest";
import {
  getKpiMeta,
  KPI_META,
  PROSUMER_COLUMN_KEYS,
  PROSUMER_COLUMNS,
  PROSUMER_SECTIONS,
} from "../utils/prosumerKpiMeta";

describe("prosumerKpiMeta", () => {
  it("defines column keys and legacy columns for every section", () => {
    for (const section of PROSUMER_SECTIONS) {
      expect(PROSUMER_COLUMN_KEYS[section.id]).toBeDefined();
      expect(PROSUMER_COLUMNS[section.id]).toBeDefined();
      expect(PROSUMER_COLUMN_KEYS[section.id][0]).toBe("prosumer");
      expect(PROSUMER_COLUMNS[section.id].map(([key]) => key)).toEqual(
        PROSUMER_COLUMN_KEYS[section.id]
      );
    }
  });

  it("provides KPI_META entries for every non-prosumer column key", () => {
    const keys = Object.values(PROSUMER_COLUMN_KEYS)
      .flat()
      .filter((key) => key !== "prosumer");

    for (const key of keys) {
      expect(KPI_META[key]).toBeDefined();
    }
  });

  it("uses scale 1 for billReduction and scale 100 for ratio percentages", () => {
    expect(getKpiMeta("billReduction").scale).toBe(1);
    expect(getKpiMeta("selfSufficiency").scale).toBe(100);
    expect(getKpiMeta("annualProfit").scale).toBe(100);
    expect(getKpiMeta("carbonPayback").unit).toBe("years");
  });

  it("returns fallback metadata for unknown KPI keys", () => {
    expect(getKpiMeta("unknownKpi")).toEqual({
      unit: "value",
      group: "unknownKpi",
      scale: 1,
    });
  });
});