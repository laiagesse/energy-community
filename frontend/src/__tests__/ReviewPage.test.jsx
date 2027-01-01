// @vitest-environment jsdom
import { useEffect } from "react";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { api } from "../api/api";
import { useWizard, WizardProvider } from "../context/WizardContext";
import ReviewPage from "../pages/ReviewPage";

vi.mock("../api/api", () => ({
  api: { startSimulation: vi.fn() },
}));

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key, opts) => (opts?.count !== undefined ? `${key}:${opts.count}` : key),
  }),
}));

function SeedProsumers() {
  const { setProsumers } = useWizard();
  useEffect(() => {
    setProsumers([
      {
        uid: "u1",
        id: "P-01",
        alpha: "1",
        pv: "2",
        wind: "0",
        battery: "0",
        consumption: { source: "profile", profileId: "working_couple_2", file: null },
        tariff: { type: "fixed" },
      },
    ]);
  }, [setProsumers]);
  return null;
}

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

const renderReview = (seed = false) =>
  render(
    <MemoryRouter initialEntries={["/configure/review"]}>
      <WizardProvider>
        {seed && <SeedProsumers />}
        <Routes>
          <Route path="/configure/review" element={<ReviewPage />} />
          <Route path="/results" element={<div>RESULTS</div>} />
        </Routes>
      </WizardProvider>
    </MemoryRouter>
  );

describe("ReviewPage", () => {
  it("disables run button when there are no prosumers", () => {
    renderReview(false);
    expect(screen.getByText("wizard.review.incompleteStatus")).toBeTruthy();
    expect(screen.getByRole("button", { name: /wizard\.review\.runButton/i }).disabled).toBe(true);
  });

  it("calls api.startSimulation and navigates to results on success", async () => {
    api.startSimulation.mockResolvedValue({ simulation_id: "sim 123" });
    renderReview(true);

    const runBtn = await screen.findByRole("button", { name: /wizard\.review\.runButton/i });
    expect(runBtn.disabled).toBe(false);

    fireEvent.click(runBtn);

    await waitFor(() => {
      expect(api.startSimulation).toHaveBeenCalledTimes(1);
      expect(screen.getByText("RESULTS")).toBeTruthy();
    });
  });

  it("displays submit error when startSimulation rejects", async () => {
    api.startSimulation.mockRejectedValue(new Error("Backend unavailable"));
    renderReview(true);

    fireEvent.click(await screen.findByRole("button", { name: /wizard\.review\.runButton/i }));

    expect((await screen.findByRole("alert")).textContent).toBe("Backend unavailable");
  });
});