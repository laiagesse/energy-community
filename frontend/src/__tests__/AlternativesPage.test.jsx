// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { WizardProvider } from "../context/WizardContext";
import AlternativesPage from "../pages/AlternativesPage";

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key, opts) => (opts?.count !== undefined ? `${key}:${opts.count}` : key),
  }),
}));

afterEach(cleanup);

const renderPage = () =>
  render(
    <MemoryRouter initialEntries={["/configure/alternatives"]}>
      <WizardProvider>
        <Routes>
          <Route path="/configure/alternatives" element={<AlternativesPage />} />
          <Route path="/configure/review" element={<div>REVIEW_STEP</div>} />
        </Routes>
      </WizardProvider>
    </MemoryRouter>
  );

describe("AlternativesPage", () => {
  it("locks baseline rule and computes scenarios count and runtime", () => {
    renderPage();

    const marketBtn = screen.getByText("rules.market.label").closest("button");
    expect(marketBtn.disabled).toBe(true);
    expect(marketBtn.getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByText("wizard.alternatives.configured:12")).toBeTruthy();
    expect(screen.getByText("24 min")).toBeTruthy();

    fireEvent.click(screen.getByText("rules.social.label").closest("button"));
    expect(screen.getByText("wizard.alternatives.configured:24")).toBeTruthy();
    expect(screen.getByText("48 min")).toBeTruthy();
  });

  it("blocks next when all months are deselected and navigates after selectAll", async () => {
    renderPage();

    fireEvent.click(screen.getByRole("button", { name: "common.deselectAll" }));
    expect(screen.getByText("wizard.alternatives.configured:0")).toBeTruthy();

    const nextBtn = screen.getByRole("button", { name: /common\.next/i });
    fireEvent.click(nextBtn);
    expect(screen.getAllByText("wizard.alternatives.validationError").length).toBeGreaterThan(0);
    expect(screen.queryByText("REVIEW_STEP")).toBeNull();
    await waitFor(() => expect(nextBtn.disabled).toBe(false));

    fireEvent.click(screen.getByRole("button", { name: "common.selectAll" }));
    fireEvent.click(nextBtn);
    await waitFor(() => {
      expect(screen.getByText("REVIEW_STEP")).toBeTruthy();
    });
  });
});