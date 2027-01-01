// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import ProsumerResultsPage from "../pages/ProsumerResultsPage";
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
    getExperiments: vi.fn(),
    getProsumerKpis: vi.fn(),
    downloadSimulationExcel: vi.fn(),
  },
}));

beforeEach(() => vi.clearAllMocks());
afterEach(cleanup);

describe("ProsumerResultsPage", () => {
  it("shows error when no simulation param is provided", async () => {
    render(
      <MemoryRouter initialEntries={["/results/prosumers"]}>
        <ProsumerResultsPage />
      </MemoryRouter>
    );

    expect(await screen.findByText("results.errors.noSimulation")).toBeTruthy();
  });

  it("filters prosumers by search and handles deselecting all", async () => {
    api.getExperiments.mockResolvedValue({
      simulation_name: "Demo",
      experiments: [{ id: "e1", name: "market" }],
    });
    api.getProsumerKpis.mockResolvedValue({
      periods: [
        {
          id: "annual",
          label: "Annual",
          prosumers: {
            "P-01": { totalLoad: { value: 1000 } },
            "P-02": { totalLoad: { value: 2000 } },
          },
        },
      ],
    });

    render(
      <MemoryRouter initialEntries={["/results/prosumers?simulation=sim-1"]}>
        <ProsumerResultsPage />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getAllByText("P-01").length).toBeGreaterThan(0);
    });

    const search = screen.getByRole("textbox", { name: "results.prosumers.searchAria" });
    fireEvent.change(search, { target: { value: "02" } });
    expect(screen.getAllByText("P-02").length).toBeGreaterThan(0);

    fireEvent.click(screen.getByRole("button", { name: "common.deselectAll" }));
    expect(screen.getByText("results.prosumers.noneSelected")).toBeTruthy();

    fireEvent.click(
      screen.getByRole("button", { name: "results.prosumers.selectAllProsumers" })
    );
    expect(screen.queryByText("results.prosumers.noneSelected")).toBeNull();
  });
});