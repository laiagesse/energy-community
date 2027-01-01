// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import SimulationsResultsPage from "../pages/SimulationsResultsPage";
import { api } from "../api/api";

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    i18n: { language: "en" },
    t: (key) => key,
  }),
  Trans: ({ i18nKey }) => <span>{i18nKey}</span>,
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
    deleteSimulation: vi.fn(),
  },
}));

beforeEach(() => {
  vi.clearAllMocks();
  global.ResizeObserver = class {
    observe() {}
    disconnect() {}
  };
});

afterEach(cleanup);

describe("SimulationsResultsPage", () => {
  it("lists simulations, filters by search, switches to chart view, and deletes a simulation", async () => {
    api.getSimulations.mockResolvedValue({
      simulations: [
        { id: "sim-1", name: "Alpha Run", status: "completed", created_at: "2026-01-01T10:00:00Z" },
        { id: "sim-2", name: "Beta Run", status: "completed", created_at: "2026-01-02T10:00:00Z" },
      ],
    });
    api.getExperiments.mockResolvedValue({ experiments: [{ id: "e1", name: "market" }] });
    api.getCommunityKpis.mockResolvedValue({
      periods: [
        {
          id: "annual",
          kpis: { totalSaved: { value: 500 }, selfSufficiency: { value: 0.4 } },
        },
      ],
    });
    api.deleteSimulation.mockResolvedValue({});

    render(
      <MemoryRouter initialEntries={["/results"]}>
        <SimulationsResultsPage />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getAllByText("Alpha Run").length).toBeGreaterThan(0);
      expect(screen.getAllByText("Beta Run").length).toBeGreaterThan(0);
    });

    // Search filter
    const search = screen.getByRole("textbox", { name: "results.simulations.searchAria" });
    fireEvent.change(search, { target: { value: "Alpha" } });
    expect(screen.getAllByText("Alpha Run").length).toBeGreaterThan(0);
    expect(screen.queryByText("Beta Run")).toBeNull();
    fireEvent.change(search, { target: { value: "" } });

    // Switch to chart view
    fireEvent.click(screen.getByRole("button", { name: /results\.simulations\.chart/i }));
    await waitFor(() => {
      expect(screen.getByRole("img")).toBeTruthy();
    });

    // Delete confirmation flow
    fireEvent.click(screen.getByRole("button", { name: /results\.simulations\.deleteBtn/i }));
    expect(screen.getByRole("dialog")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "results.simulations.modalDeleteConfirm" }));

    await waitFor(() => {
      expect(api.deleteSimulation).toHaveBeenCalledTimes(1);
    });
  });
});