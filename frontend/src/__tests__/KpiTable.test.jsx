// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import KpiTable from "../components/KpiTable";

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    i18n: { language: "en" },
    t: (key) => key,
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

describe("KpiTable", () => {
  const columns = [
    { key: "prosumer", label: "Prosumer" },
    { key: "totalSaved", label: "Total saved", info: "Annual savings" },
  ];
  const rows = [
    { prosumer: "P-01", totalSaved: 150.4 },
    { prosumer: "P-02", totalSaved: 320.6 },
  ];

  it("renders formatted KPI values and handles sort, chart toggle, prosumer click, and tooltip", () => {
    const onSortChange = vi.fn();
    const onKpiToggle = vi.fn();
    const onProsumerClick = vi.fn();

    render(
      <KpiTable
        label="Prosumer KPIs"
        columns={columns}
        rows={rows}
        sort={{ key: "totalSaved", direction: "desc" }}
        onSortChange={onSortChange}
        selectedKpis={["totalSaved"]}
        onKpiToggle={onKpiToggle}
        onProsumerClick={onProsumerClick}
        period="annual"
      />
    );

    expect(screen.getByText("150 €")).toBeTruthy();
    expect(screen.getByText("321 €")).toBeTruthy();

    const headers = screen.getAllByRole("columnheader");
    expect(headers[1].getAttribute("aria-sort")).toBe("descending");

    fireEvent.mouseEnter(screen.getByText("Total saved"));
    expect(screen.getByRole("tooltip").textContent).toBe("Annual savings");

    fireEvent.click(screen.getAllByRole("button", { name: "results.prosumers.sortAsc" })[1]);
    expect(onSortChange).toHaveBeenCalledWith({ key: "totalSaved", direction: "asc" });

    const chartBtn = screen.getByRole("button", {
      name: /Total saved · results\.prosumers\.compareInChart/i,
    });
    expect(chartBtn.getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(chartBtn);
    expect(onKpiToggle).toHaveBeenCalledWith("totalSaved");

    fireEvent.click(screen.getByRole("button", { name: "P-01" }));
    expect(onProsumerClick).toHaveBeenCalledWith("P-01");
  });
});