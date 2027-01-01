// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import CompareSimulationsPage from "../pages/CompareSimulationsPage";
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
    getSimulations: vi.fn(),
    getExperiments: vi.fn(),
    getCommunityKpis: vi.fn(),
  },
}));

beforeEach(() => vi.clearAllMocks());
afterEach(cleanup);

describe("CompareSimulationsPage", () => {
  it("loads simulations, auto-selects first two, and compares their KPIs", async () => {
    api.getSimulations.mockResolvedValue({
      simulations: [
        { id: "s1", name: "Sim Alpha" },
        { id: "s2", name: "Sim Beta" },
      ],
    });
    api.getExperiments.mockResolvedValue({
      experiments: [
        { id: "e1", name: "market", is_baseline: true, available_periods: [{ id: "annual", label: "Annual" }] },
      ],
    });
    api.getCommunityKpis.mockImplementation((simId) =>
      Promise.resolve({
        periods: [
          {
            id: "annual",
            kpis: {
              totalSaved: { value: simId === "s2" ? 1500 : 800 },
              selfSufficiency: { value: simId === "s2" ? 0.7 : 0.5 },
            },
          },
        ],
      })
    );

    const { container } = render(
      <MemoryRouter initialEntries={["/results/compare-simulations"]}>
        <CompareSimulationsPage />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getAllByText("Sim Alpha").length).toBeGreaterThan(0);
      expect(screen.getAllByText("Sim Beta").length).toBeGreaterThan(0);
    });

    await waitFor(() => {
      expect(container.querySelectorAll(".best-value").length).toBeGreaterThan(0);
    });

    const catalogBtn = screen.getByRole("button", { name: /results\.compare\.catalogTitle/i });
    fireEvent.click(catalogBtn);
    fireEvent.click(screen.getByRole("button", { name: "common.deselectAll" }));
    fireEvent.click(screen.getByRole("button", { name: /common\.applyFilters/i }));
    expect(screen.getByText("results.compare.emptyTable")).toBeTruthy();
  });
});