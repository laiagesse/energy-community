// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import CompareResultsPage from "../pages/CompareResultsPage";
import { api } from "../api/api";

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    i18n: { language: "en" },
    t: (key, opts) => (opts?.letter ? `${key}:${opts.letter}` : key),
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

const renderPage = (url = "/results/compare?simulation=sim-1") =>
  render(
    <MemoryRouter initialEntries={[url]}>
      <CompareResultsPage />
    </MemoryRouter>
  );

describe("CompareResultsPage", () => {
  it("shows error when no simulation param is provided", async () => {
    renderPage("/results/compare");
    expect(await screen.findByText("results.errors.noSimulation")).toBeTruthy();
  });

  it("loads scenarios, highlights best values, and toggles indicator catalog", async () => {
    api.getExperiments.mockResolvedValue({
      simulation_name: "Demo Sim",
      experiments: [
        { id: "r1", name: "market", is_baseline: true, available_periods: [{ id: "annual", label: "Annual" }] },
        { id: "r2", name: "social", available_periods: [{ id: "annual", label: "Annual" }] },
      ],
    });
    api.getCommunityKpis.mockImplementation((_, ruleId) =>
      Promise.resolve({
        periods: [
          {
            id: "annual",
            kpis: {
              totalSaved: { value: ruleId === "r2" ? 900 : 400 },
              selfSufficiency: { value: ruleId === "r2" ? 0.6 : 0.4 },
            },
          },
        ],
      })
    );

    const { container } = renderPage();

    await waitFor(() => {
      expect(screen.getAllByText("results.compare.scenarioLabel:A").length).toBeGreaterThan(0);
      expect(screen.getAllByText("results.compare.scenarioLabel:B").length).toBeGreaterThan(0);
    });

    await waitFor(() => {
      expect(container.querySelectorAll(".best-value").length).toBeGreaterThan(0);
    });

    const catalogBtn = screen.getByRole("button", { name: /results\.compare\.catalogTitle/i });
    fireEvent.click(catalogBtn);
    expect(catalogBtn.getAttribute("aria-expanded")).toBe("true");
    fireEvent.click(screen.getByRole("button", { name: /common\.applyFilters/i }));
    expect(catalogBtn.getAttribute("aria-expanded")).toBe("false");
  });
});