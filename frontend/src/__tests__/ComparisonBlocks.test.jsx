// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  ComparisonMatrixTable,
  IndicatorCatalogPicker,
} from "../components/ComparisonBlocks";

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    i18n: { language: "en" },
    t: (key, opts) =>
      opts?.count !== undefined && opts?.total !== undefined
        ? `${key}:${opts.count}/${opts.total}`
        : key,
  }),
}));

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
  getIntlLocale: () => "en-GB",
}));

afterEach(cleanup);

const mockSections = [
  {
    id: "economic",
    title: "Economic",
    color: "#2563eb",
    indicators: [
      {
        id: "totalSaved",
        label: "Total saved",
        infoKey: "kpiInfo.totalSaved",
        format: "currency",
        direction: "higher",
      },
      {
        id: "billReduction",
        label: "Bill reduction",
        format: "percentageDirect",
        direction: "higher",
      },
    ],
  },
];

describe("IndicatorCatalogPicker", () => {
  it("opens, toggles a section, selects/deselects all, and applies filters", () => {
    const onChangeSelected = vi.fn();
    const onApply = vi.fn();

    render(
      <IndicatorCatalogPicker
        sections={mockSections}
        selectedIds={["totalSaved"]}
        onChangeSelected={onChangeSelected}
        onApply={onApply}
      />
    );

    const toggleBtn = screen.getByRole("button", { name: /results\.compare\.catalogTitle/i });
    expect(toggleBtn.getAttribute("aria-expanded")).toBe("false");

    fireEvent.click(toggleBtn);
    expect(toggleBtn.getAttribute("aria-expanded")).toBe("true");

    fireEvent.click(screen.getByRole("button", { name: /Economic/i }));
    expect(onChangeSelected).toHaveBeenCalledWith(["totalSaved", "billReduction"]);

    fireEvent.click(screen.getByRole("button", { name: "common.deselectAll" }));
    expect(onChangeSelected).toHaveBeenCalledWith([]);

    fireEvent.click(screen.getByRole("button", { name: "common.selectAll" }));
    expect(onChangeSelected).toHaveBeenCalledWith(["totalSaved", "billReduction"]);

    fireEvent.click(screen.getByRole("button", { name: /common\.applyFilters/i }));
    expect(onApply).toHaveBeenCalledWith(["totalSaved"]);
    expect(toggleBtn.getAttribute("aria-expanded")).toBe("false");
  });
});

describe("ComparisonMatrixTable", () => {
  const columns = [
    { id: "s1", label: "Scenario A", marker: "●", color: "#111" },
    { id: "s2", label: "Scenario B", marker: "■", color: "#222" },
  ];
  const dataByCol = {
    s1: { periods: [{ id: "annual", kpis: { totalSaved: { value: 120 } } }] },
    s2: { periods: [{ id: "annual", kpis: { totalSaved: { value: 250 } } }] },
  };

  it("renders values, marks the best column, and opens KPI tooltip on hover", () => {
    render(
      <ComparisonMatrixTable
        sections={mockSections}
        appliedIds={["totalSaved"]}
        columns={columns}
        getColumnKpiData={(col) => dataByCol[col.id]}
        period="annual"
      />
    );

    expect(screen.getByText("120 €")).toBeTruthy();
    expect(screen.getByText("250 €")).toBeTruthy();
    expect(screen.getByText("common.best")).toBeTruthy();

    fireEvent.mouseEnter(screen.getByText("Total saved"));
    expect(screen.getByRole("tooltip").textContent).toBe("kpiInfo.totalSaved");
  });

  it("shows empty table message when no indicators are applied", () => {
    render(
      <ComparisonMatrixTable
        sections={mockSections}
        appliedIds={[]}
        columns={columns}
        getColumnKpiData={(col) => dataByCol[col.id]}
        period="annual"
      />
    );

    expect(screen.getByText("results.compare.emptyTable")).toBeTruthy();
  });
});