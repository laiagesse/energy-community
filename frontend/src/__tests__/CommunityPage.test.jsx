// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { WizardProvider } from "../context/WizardContext";
import CommunityPage from "../pages/CommunityPage";

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key, opts) => (opts?.count !== undefined ? `${key}:${opts.count}` : key),
  }),
}));

afterEach(cleanup);

const renderPage = () =>
  render(
    <MemoryRouter initialEntries={["/configure/community"]}>
      <WizardProvider>
        <Routes>
          <Route path="/configure/community" element={<CommunityPage />} />
          <Route path="/configure/prosumers" element={<div>PROSUMERS_STEP</div>} />
        </Routes>
      </WizardProvider>
    </MemoryRouter>
  );

describe("CommunityPage", () => {
  it("shows required errors on empty submit and clears them with fillDefaults", async () => {
    renderPage();
    expect(screen.getByText("wizard.community.fieldsCompleted:0")).toBeTruthy();

    const nextBtn = screen.getByRole("button", { name: /common\.next/i });
    fireEvent.click(nextBtn);
    expect(screen.getAllByText("validation.required")).toHaveLength(10);
    expect(screen.queryByText("PROSUMERS_STEP")).toBeNull();
    await waitFor(() => expect(nextBtn.disabled).toBe(false));

    fireEvent.click(screen.getByRole("button", { name: "common.fillDefaults" }));
    expect(screen.queryAllByText("validation.required")).toHaveLength(0);
    expect(screen.getByText("wizard.community.fieldsCompleted:10")).toBeTruthy();

    fireEvent.click(nextBtn);
    await waitFor(() => {
      expect(screen.getByText("PROSUMERS_STEP")).toBeTruthy();
    });
  });

  it("validates integer positive lifespan and non-negative numeric inputs", () => {
    renderPage();
    fireEvent.click(screen.getByRole("button", { name: "common.fillDefaults" }));

    const pvLifeInput = screen.getAllByLabelText(/common\.solarPv/i)[2];
    fireEvent.change(pvLifeInput, { target: { value: "2.5" } });
    fireEvent.click(screen.getByRole("button", { name: /common\.next/i }));
    expect(screen.getByText("validation.wholePositive")).toBeTruthy();
    expect(pvLifeInput.getAttribute("aria-invalid")).toBe("true");

    const pvInput = screen.getAllByLabelText(/common\.solarPv/i)[0];
    fireEvent.change(pvInput, { target: { value: "-1" } });
    expect(screen.getByText("validation.nonNegative")).toBeTruthy();
  });
});