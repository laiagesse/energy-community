// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import ProsumerDetailResultsPage from "../pages/ProsumerDetailResultsPage";
import { api } from "../api/api";

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    i18n: { language: "en" },
    t: (key, opts) => (opts?.name ? `${key}:${opts.name}` : key),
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

const mockProsumerData = {
  period_type: "month",
  periods: [
    {
      id: "annual",
      label: "Annual",
      prosumers: {
        "P-01": {
          selfSufficiency: { value: 0.5 },
          gridDependency: { value: 0.3 },
          totalLoad: { value: 2000 },
          saved: { value: 300 },
          finalBill: { value: 700 },
          investmentContribution: { value: 0.2 },
          savingsAppropriation: { value: 0.25 },
          avoidedEmissions: { value: 120 },
          p2pParticipation: { value: 400 },
          netP2p: { value: 100 },
        },
      },
    },
  ],
};

describe("ProsumerDetailResultsPage", () => {
  it("renders prosumer details for a valid prosumer", async () => {
    api.getExperiments.mockResolvedValue({
      simulation_name: "Demo",
      experiments: [{ id: "e1", name: "market" }],
    });
    api.getProsumerKpis.mockResolvedValue(mockProsumerData);

    render(
      <MemoryRouter initialEntries={["/results/prosumer-detail?simulation=sim-1&prosumer=P-01"]}>
        <ProsumerDetailResultsPage />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByRole("heading", { name: "P-01" })).toBeTruthy();
    });
    expect(screen.getByText("results.prosumerDetail.p2pSummaryTitle")).toBeTruthy();
  });

  it("shows not found error when prosumer does not exist", async () => {
    api.getExperiments.mockResolvedValue({
      simulation_name: "Demo",
      experiments: [{ id: "e1", name: "market" }],
    });
    api.getProsumerKpis.mockResolvedValue(mockProsumerData);

    render(
      <MemoryRouter initialEntries={["/results/prosumer-detail?simulation=sim-1&prosumer=P-99"]}>
        <ProsumerDetailResultsPage />
      </MemoryRouter>
    );

    expect(
      await screen.findByText("results.errors.prosumerNotFound:P-99")
    ).toBeTruthy();
  });
});