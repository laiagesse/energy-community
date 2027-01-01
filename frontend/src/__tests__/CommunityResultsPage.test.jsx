// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import CommunityResultsPage from "../pages/CommunityResultsPage";
import { api } from "../api/api";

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
      ({ "common.years": "years", "common.months": "months" }[key] ?? key),
  },
  getIntlLocale: () => "en-GB",
}));

vi.mock("../api/api", () => ({
  api: {
    getExperiments: vi.fn(),
    getCommunityKpis: vi.fn(),
    downloadSimulationExcel: vi.fn(),
  },
}));

beforeEach(() => vi.clearAllMocks());
afterEach(cleanup);

const renderPage = (url = "/results/community?simulation=sim-1") =>
  render(
    <MemoryRouter initialEntries={[url]}>
      <CommunityResultsPage />
    </MemoryRouter>
  );

describe("CommunityResultsPage", () => {
  it("shows error when no simulation query param is provided", async () => {
    renderPage("/results/community");
    expect(await screen.findByText("results.errors.noSimulation")).toBeTruthy();
  });

  it("loads experiments and KPIs, renders values, and sorts the bill table", async () => {
    api.getExperiments.mockResolvedValue({
      simulation_name: "Demo Sim",
      experiments: [{ id: "exp-1", name: "Scenario 1 — market" }],
    });
    api.getCommunityKpis.mockResolvedValue({
      period_type: "month",
      periods: [
        {
          id: "annual",
          label: "Annual",
          kpis: {
            selfSufficiency: { value: 0.45 },
            gridDependency: { value: 0.35 },
            totalSaved: { value: 1200 },
            totalFinalBill: { value: 2800 },
            fairness: { value: 0.912 },
            avoidedEmissions: { value: 500 },
            totalLoad: { value: 10000 },
          },
        },
        {
          id: "jan",
          label: "jan",
          kpis: { totalFinalBill: { value: 300 }, totalSaved: { value: 100 } },
        },
        {
          id: "feb",
          label: "feb",
          kpis: { totalFinalBill: { value: 200 }, totalSaved: { value: 250 } },
        },
      ],
    });

    renderPage();

    await waitFor(() => {
      expect(screen.getAllByText("0.912").length).toBeGreaterThan(0);
    });
    expect(screen.getAllByText("45.0%").length).toBeGreaterThan(0);

    const savedSortBtn = screen.getByRole("button", { name: /results\.community\.saved/i });
    fireEvent.click(savedSortBtn);
    expect(savedSortBtn.closest("th").getAttribute("aria-sort")).toBe("ascending");
    fireEvent.click(savedSortBtn);
    expect(savedSortBtn.closest("th").getAttribute("aria-sort")).toBe("descending");
  });
});